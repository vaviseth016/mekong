"""In-app chat domain service: Anti-IDOR, rate limiting, keyword trie, snapshots, and block/report."""

from __future__ import annotations

import uuid
from datetime import timezone as dt_timezone
from uuid import UUID

from django.db import IntegrityError, transaction
from django.db.models import F, Q, Sum
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from apps.accounts.models import User
from apps.common.adapters import get_admin_alert_adapter
from apps.common.exceptions import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    RateLimitedError,
    ValidationDomainError,
)
from apps.common.security import SlidingWindowRateLimiter
from apps.common.text import normalize_khmer_text
from apps.listings.models import Listing
from apps.media.services import MediaService
from apps.media.storage import get_storage_adapter
from apps.moderation.keyword_trie import scan_prohibited_keywords
from apps.moderation.services import AuditLogService, ModerationService

from .adapters import get_chat_realtime_adapter
from .models import ChatMessage, ChatMessageReaction, Conversation

MAX_VOICE_BYTES = 512 * 1024
MIN_VOICE_BYTES = 256
MAX_VOICE_DURATION_SEC = 30
MAX_VOICE_DURATION_GRACE_SEC = 35
ALLOWED_REACTION_EMOJIS: tuple[str, ...] = ("❤️", "👍", "😂", "😮", "🙏")
_REACTION_EMOJI_ORDER: dict[str, int] = {e: i for i, e in enumerate(ALLOWED_REACTION_EMOJIS)}


def _normalize_reaction_emoji(raw: str) -> str:
    cleaned = (raw or "").strip()
    if cleaned == "\u2764":
        cleaned = "\u2764\ufe0f"
    if cleaned not in _REACTION_EMOJI_ORDER:
        raise ValidationDomainError(
            "Unsupported reaction emoji.",
            code="INVALID_REACTION",
        )
    return cleaned


def serialize_reactions(
    reactions_iterable,
    viewer_id: UUID | None = None,
) -> list[dict]:
    counts: dict[str, int] = {}
    reacted_by_me: set[str] = set()
    for r in reactions_iterable:
        counts[r.emoji] = counts.get(r.emoji, 0) + 1
        if viewer_id is not None and r.user_id == viewer_id:
            reacted_by_me.add(r.emoji)
    ordered = sorted(counts.keys(), key=lambda e: _REACTION_EMOJI_ORDER.get(e, 99))
    return [
        {
            "emoji": emoji,
            "count": counts[emoji],
            "reacted_by_me": emoji in reacted_by_me,
        }
        for emoji in ordered
    ]


def _validate_voice_audio(raw_bytes: bytes) -> tuple[str, str]:
    """Sniff audio format strictly via magic bytes and enforce size cap."""
    size = len(raw_bytes)
    if size > MAX_VOICE_BYTES:
        raise ValidationDomainError(
            "Voice message exceeds maximum size of 512 KB.",
            code="AUDIO_TOO_LARGE",
        )
    if size < MIN_VOICE_BYTES:
        raise ValidationDomainError(
            "Audio clip is empty or invalid.",
            code="INVALID_AUDIO",
        )
    if raw_bytes.startswith(b"\x1a\x45\xdf\xa3"):
        return "audio/webm", "webm"
    if raw_bytes.startswith(b"OggS"):
        return "audio/ogg", "ogg"
    if len(raw_bytes) >= 12 and raw_bytes[4:8] == b"ftyp":
        return "audio/mp4", "m4a"
    if raw_bytes.startswith(b"ID3") or (raw_bytes[0] == 0xFF and (raw_bytes[1] & 0xE0) == 0xE0):
        return "audio/mpeg", "mp3"
    if len(raw_bytes) >= 12 and raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WAVE":
        return "audio/wav", "wav"
    raise ValidationDomainError("Unsupported audio format.", code="INVALID_AUDIO")


def _format_price_snapshot(listing: Listing) -> str:
    if listing.price_type == Listing.PriceType.FREE:
        return "Free"
    amt = listing.price_amount
    if listing.currency == "KHR":
        return f"{int(amt):,} ៛"
    if amt == int(amt):
        return f"${int(amt):,}"
    return f"${amt:,.2f}"


def _extract_cover_thumb(listing: Listing) -> str:
    images = list(listing.images.all())
    if not images:
        return ""
    serialized = MediaService.serialize(images[0])
    return str(serialized.get("thumb_url") or serialized.get("display_url") or "")


def serialize_message(
    msg: ChatMessage,
    *,
    viewer: User | None = None,
    reactions_override: list[dict] | None = None,
) -> dict:
    media_url = get_storage_adapter().get_public_url(msg.media_key) if msg.media_key else None
    reactions = (
        reactions_override
        if reactions_override is not None
        else serialize_reactions(
            msg.reactions.all(),
            viewer_id=viewer.id if viewer else None,
        )
    )
    return {
        "id": str(msg.id),
        "conversation_id": str(msg.conversation_id),
        "sender_id": str(msg.sender_id),
        "sender_name": msg.sender.display_name,
        "message_type": msg.message_type,
        "body": msg.body,
        "media_url": media_url,
        "media_mime": msg.media_mime or None,
        "media_duration_sec": msg.media_duration_sec or None,
        "reactions": reactions,
        "created_at": msg.created_at.isoformat(),
    }


def serialize_conversation(conv: Conversation, viewer: User) -> dict:
    is_buyer = conv.buyer_id == viewer.id
    counterparty = conv.seller if is_buyer else conv.buyer
    unread_count = conv.buyer_unread_count if is_buyer else conv.seller_unread_count
    return {
        "id": str(conv.id),
        "listing": {
            "id": str(conv.listing_id) if conv.listing_id else None,
            "title": conv.listing_title_snapshot,
            "price": conv.listing_price_snapshot,
            "thumb_url": conv.listing_thumb_snapshot or None,
            "canonical_path": conv.listing_canonical_path or None,
            "is_available": bool(conv.listing_id and conv.listing and conv.listing.status == Listing.Status.ACTIVE),
        },
        "counterparty": {
            "id": str(counterparty.id),
            "username": counterparty.username,
            "display_name": counterparty.display_name,
            "avatar_url": counterparty.avatar_url,
            "is_verified_contact": counterparty.is_verified_contact,
            "is_phone_verified": counterparty.is_phone_verified,
            "is_active": counterparty.status == User.Status.ACTIVE,
        },
        "role": "buyer" if is_buyer else "seller",
        "status": conv.status,
        "blocked_by_me": bool(conv.blocked_by_id and conv.blocked_by_id == viewer.id),
        "unread_count": unread_count,
        "last_message_preview": conv.last_message_preview,
        "last_message_at": conv.last_message_at.isoformat() if conv.last_message_at else None,
        "created_at": conv.created_at.isoformat(),
    }


class ChatService:
    """Domain operations for Mekong C2C conversations and messages."""

    MAX_MESSAGE_LENGTH = 2000
    MSG_RATE_LIMIT = 20
    MSG_RATE_WINDOW = 60
    CONV_RATE_LIMIT = 10
    CONV_RATE_WINDOW = 3600

    @classmethod
    def get_conversation_for_user(cls, *, user: User, conversation_id: UUID) -> Conversation:
        conv = (
            Conversation.objects.select_related("buyer", "seller", "listing")
            .filter(id=conversation_id)
            .filter(Q(buyer=user) | Q(seller=user))
            .first()
        )
        if not conv:
            raise NotFoundError("Conversation not found.", code="CONVERSATION_NOT_FOUND")
        return conv

    @classmethod
    def get_or_create_conversation(
        cls,
        *,
        buyer: User,
        listing_id: UUID,
        initial_message: str | None = None,
        ip_hash: str = "",
    ) -> tuple[Conversation, bool]:
        listing = (
            Listing.objects.select_related("seller")
            .prefetch_related("images")
            .filter(id=listing_id)
            .first()
        )
        if not listing:
            raise NotFoundError("Listing not found.", code="LISTING_NOT_FOUND")
        if listing.seller_id == buyer.id:
            raise ValidationDomainError(
                "You cannot start a chat on your own listing.",
                code="CANNOT_CHAT_SELF",
            )
        if listing.seller.status != User.Status.ACTIVE:
            raise ForbiddenError(
                "The seller account is no longer active.",
                code="COUNTERPARTY_INACTIVE",
            )

        existing = (
            Conversation.objects.select_related("buyer", "seller", "listing")
            .filter(listing=listing, buyer=buyer)
            .first()
        )
        created = False
        if existing:
            conv = existing
        else:
            if listing.status != Listing.Status.ACTIVE:
                raise ValidationDomainError(
                    "This listing is no longer active for new chats.",
                    code="LISTING_NOT_ACTIVE",
                )
            allowed, _ = SlidingWindowRateLimiter.allow(
                f"chat_conv:{buyer.id}",
                limit=cls.CONV_RATE_LIMIT,
                window_seconds=cls.CONV_RATE_WINDOW,
            )
            if not allowed:
                raise RateLimitedError(
                    "Too many new conversations started. Please try again later.",
                    code="CHAT_RATE_LIMITED",
                )
            try:
                with transaction.atomic():
                    conv = Conversation.objects.create(
                        listing=listing,
                        listing_title_snapshot=listing.title[:160],
                        listing_price_snapshot=_format_price_snapshot(listing)[:64],
                        listing_thumb_snapshot=_extract_cover_thumb(listing)[:500],
                        listing_canonical_path=listing.canonical_path[:255],
                        buyer=buyer,
                        seller=listing.seller,
                    )
                    created = True
            except IntegrityError:
                conv = Conversation.objects.select_related("buyer", "seller", "listing").get(
                    listing=listing,
                    buyer=buyer,
                )
            if created:
                AuditLogService.record(
                    actor=buyer,
                    action="chat.conversation_started",
                    target_type="conversation",
                    target_id=str(conv.id),
                    metadata={"listing_id": str(listing.id)},
                    ip_hash=ip_hash,
                )
            conv = Conversation.objects.select_related("buyer", "seller", "listing").get(id=conv.id)

        if initial_message and initial_message.strip():
            cls.send_message(
                user=buyer,
                conversation_id=conv.id,
                body=initial_message,
                ip_hash=ip_hash,
            )
            conv = Conversation.objects.select_related("buyer", "seller", "listing").get(id=conv.id)

        return conv, created

    @classmethod
    def list_conversations(cls, *, user: User, limit: int = 30) -> list[Conversation]:
        clamped = max(1, min(int(limit or 30), 50))
        return list(
            Conversation.objects.select_related("buyer", "seller", "listing")
            .filter(Q(buyer=user) | Q(seller=user))
            .order_by(F("last_message_at").desc(nulls_last=True), "-id")[:clamped]
        )

    @classmethod
    def list_messages(
        cls,
        *,
        user: User,
        conversation_id: UUID,
        after_id: UUID | None = None,
        before_id: UUID | None = None,
        reactions_since: str | None = None,
        limit: int = 40,
    ) -> dict:
        conv = cls.get_conversation_for_user(user=user, conversation_id=conversation_id)
        clamped = max(1, min(int(limit or 40), 50))
        server_time = timezone.now().isoformat()
        base_qs = (
            ChatMessage.objects.filter(conversation=conv)
            .select_related("sender")
            .prefetch_related("reactions")
        )

        if after_id is not None:
            items = list(base_qs.filter(id__gt=after_id).order_by("id")[:clamped])
            reaction_updates: list[dict] = []
            if reactions_since:
                since_dt = parse_datetime(reactions_since)
                if since_dt is not None:
                    if timezone.is_naive(since_dt):
                        since_dt = timezone.make_aware(since_dt, dt_timezone.utc)
                    updated_msgs = list(
                        ChatMessage.objects.filter(
                            conversation=conv,
                            id__lte=after_id,
                            updated_at__gte=since_dt,
                        )
                        .prefetch_related("reactions")
                        .order_by("id")[:100]
                    )
                    reaction_updates = [
                        {
                            "message_id": str(m.id),
                            "reactions": serialize_reactions(
                                m.reactions.all(),
                                viewer_id=user.id,
                            ),
                        }
                        for m in updated_msgs
                    ]
            return {
                "conversation": serialize_conversation(conv, user),
                "items": [serialize_message(m, viewer=user) for m in items],
                "reaction_updates": reaction_updates,
                "server_time": server_time,
                "has_more": False,
            }

        qs = base_qs
        if before_id is not None:
            qs = qs.filter(id__lt=before_id)
        rows = list(qs.order_by("-id")[: clamped + 1])
        has_more = len(rows) > clamped
        page = rows[:clamped]
        page.reverse()
        return {
            "conversation": serialize_conversation(conv, user),
            "items": [serialize_message(m, viewer=user) for m in page],
            "reaction_updates": [],
            "server_time": server_time,
            "has_more": has_more,
        }

    @classmethod
    def send_message(
        cls,
        *,
        user: User,
        conversation_id: UUID,
        body: str,
        ip_hash: str = "",
    ) -> ChatMessage:
        allowed, _ = SlidingWindowRateLimiter.allow(
            f"chat_msg:{user.id}",
            limit=cls.MSG_RATE_LIMIT,
            window_seconds=cls.MSG_RATE_WINDOW,
        )
        if not allowed:
            raise RateLimitedError(
                "You are sending messages too quickly. Please wait a moment.",
                code="CHAT_RATE_LIMITED",
            )

        norm_body = normalize_khmer_text(body or "")
        if not norm_body:
            raise ValidationDomainError("Message cannot be empty.", code="EMPTY_MESSAGE")
        if len(norm_body) > cls.MAX_MESSAGE_LENGTH:
            raise ValidationDomainError(
                f"Message cannot exceed {cls.MAX_MESSAGE_LENGTH} characters.",
                code="MESSAGE_TOO_LONG",
            )

        matched = scan_prohibited_keywords(norm_body)
        if matched:
            AuditLogService.record(
                actor=user,
                action="chat.prohibited_keyword_blocked",
                target_type="conversation",
                target_id=str(conversation_id),
                reason=f"Matched prohibited keyword: {matched}",
                ip_hash=ip_hash,
            )
            get_admin_alert_adapter().notify(
                "Prohibited Keyword Blocked in Chat",
                f"User {user.id} attempted prohibited message in conversation {conversation_id}.",
                metadata={"matched_term": matched},
            )
            raise ValidationDomainError(
                "Message contains prohibited content and cannot be sent.",
                code="PROHIBITED_CONTENT",
            )

        now = timezone.now()
        with transaction.atomic():
            conv = (
                Conversation.objects.select_for_update()
                .select_related("buyer", "seller")
                .filter(id=conversation_id)
                .filter(Q(buyer=user) | Q(seller=user))
                .first()
            )
            if not conv:
                raise NotFoundError("Conversation not found.", code="CONVERSATION_NOT_FOUND")
            if conv.status == Conversation.Status.BLOCKED:
                raise ForbiddenError(
                    "This conversation is blocked.",
                    code="CONVERSATION_BLOCKED",
                )
            is_buyer = conv.buyer_id == user.id
            counterparty = conv.seller if is_buyer else conv.buyer
            if counterparty.status != User.Status.ACTIVE:
                raise ForbiddenError(
                    "This user account is no longer active.",
                    code="COUNTERPARTY_INACTIVE",
                )

            msg = ChatMessage.objects.create(
                conversation=conv,
                sender=user,
                message_type=ChatMessage.MessageType.TEXT,
                body=norm_body,
            )
            conv.last_message_at = now
            conv.last_message_preview = norm_body[:200]
            if is_buyer:
                conv.buyer_unread_count = 0
                conv.buyer_last_read_at = now
                conv.seller_unread_count += 1
                update_fields = [
                    "last_message_at",
                    "last_message_preview",
                    "buyer_unread_count",
                    "buyer_last_read_at",
                    "seller_unread_count",
                    "updated_at",
                ]
            else:
                conv.seller_unread_count = 0
                conv.seller_last_read_at = now
                conv.buyer_unread_count += 1
                update_fields = [
                    "last_message_at",
                    "last_message_preview",
                    "seller_unread_count",
                    "seller_last_read_at",
                    "buyer_unread_count",
                    "updated_at",
                ]
            conv.save(update_fields=update_fields)

        payload = serialize_message(msg, viewer=user, reactions_override=[])
        get_chat_realtime_adapter().publish_message(str(conv.id), payload)
        return msg

    @classmethod
    def toggle_reaction(
        cls,
        *,
        user: User,
        message_id: UUID,
        emoji: str,
    ) -> dict:
        allowed, _ = SlidingWindowRateLimiter.allow(
            f"chat_react:{user.id}",
            limit=30,
            window_seconds=60,
        )
        if not allowed:
            raise RateLimitedError(
                "You are reacting too quickly. Please wait a moment.",
                code="CHAT_RATE_LIMITED",
            )
        clean_emoji = _normalize_reaction_emoji(emoji)

        with transaction.atomic():
            msg = (
                ChatMessage.objects.select_for_update()
                .select_related("conversation", "conversation__buyer", "conversation__seller")
                .filter(id=message_id)
                .first()
            )
            if not msg or user.id not in (msg.conversation.buyer_id, msg.conversation.seller_id):
                raise NotFoundError("Message not found.", code="MESSAGE_NOT_FOUND")
            conv = msg.conversation
            if conv.status == Conversation.Status.BLOCKED:
                raise ForbiddenError(
                    "This conversation is blocked.",
                    code="CONVERSATION_BLOCKED",
                )
            counterparty = conv.seller if conv.buyer_id == user.id else conv.buyer
            if counterparty.status != User.Status.ACTIVE:
                raise ForbiddenError(
                    "This user account is no longer active.",
                    code="COUNTERPARTY_INACTIVE",
                )

            existing = ChatMessageReaction.objects.filter(message=msg, user=user).first()
            if existing and existing.emoji == clean_emoji:
                existing.delete()
            elif existing:
                existing.emoji = clean_emoji
                existing.save(update_fields=["emoji", "updated_at"])
            else:
                ChatMessageReaction.objects.create(
                    message=msg,
                    user=user,
                    emoji=clean_emoji,
                )

            msg.updated_at = timezone.now()
            msg.save(update_fields=["updated_at"])
            all_reactions = list(
                ChatMessageReaction.objects.filter(message=msg).order_by("created_at")
            )

        return {
            "message_id": str(msg.id),
            "reactions": serialize_reactions(all_reactions, viewer_id=user.id),
        }

    @classmethod
    def send_voice_message(
        cls,
        *,
        user: User,
        conversation_id: UUID,
        raw_bytes: bytes,
        duration_sec: int = 0,
        ip_hash: str = "",
    ) -> ChatMessage:
        allowed_audio, _ = SlidingWindowRateLimiter.allow(
            f"chat_audio:{user.id}",
            limit=10,
            window_seconds=60,
        )
        allowed_msg, _ = SlidingWindowRateLimiter.allow(
            f"chat_msg:{user.id}",
            limit=cls.MSG_RATE_LIMIT,
            window_seconds=cls.MSG_RATE_WINDOW,
        )
        if not allowed_audio or not allowed_msg:
            raise RateLimitedError(
                "You are sending messages too quickly. Please wait a moment.",
                code="CHAT_RATE_LIMITED",
            )

        raw_duration = int(duration_sec or 0)
        if raw_duration > MAX_VOICE_DURATION_GRACE_SEC:
            raise ValidationDomainError(
                "Voice message cannot exceed 30 seconds.",
                code="AUDIO_TOO_LONG",
            )
        clamped_duration = max(1, min(raw_duration, MAX_VOICE_DURATION_SEC)) if raw_duration > 0 else 0

        mime, ext = _validate_voice_audio(raw_bytes)

        # Pre-check conversation ownership/status before uploading so unauthorized callers create zero orphans.
        precheck_conv = cls.get_conversation_for_user(user=user, conversation_id=conversation_id)
        if precheck_conv.status == Conversation.Status.BLOCKED:
            raise ForbiddenError(
                "This conversation is blocked.",
                code="CONVERSATION_BLOCKED",
            )
        precheck_is_buyer = precheck_conv.buyer_id == user.id
        precheck_counterparty = precheck_conv.seller if precheck_is_buyer else precheck_conv.buyer
        if precheck_counterparty.status != User.Status.ACTIVE:
            raise ForbiddenError(
                "This user account is no longer active.",
                code="COUNTERPARTY_INACTIVE",
            )

        storage = get_storage_adapter()
        key = f"chat/audio/{uuid.uuid4().hex}.{ext}"
        storage.put(key, raw_bytes, content_type=mime)

        now = timezone.now()
        preview = f"__voice__:{clamped_duration}" if clamped_duration else "__voice__"
        try:
            with transaction.atomic():
                conv = (
                    Conversation.objects.select_for_update()
                    .select_related("buyer", "seller")
                    .filter(id=conversation_id)
                    .filter(Q(buyer=user) | Q(seller=user))
                    .first()
                )
                if not conv:
                    raise NotFoundError("Conversation not found.", code="CONVERSATION_NOT_FOUND")
                if conv.status == Conversation.Status.BLOCKED:
                    raise ForbiddenError(
                        "This conversation is blocked.",
                        code="CONVERSATION_BLOCKED",
                    )
                is_buyer = conv.buyer_id == user.id
                counterparty = conv.seller if is_buyer else conv.buyer
                if counterparty.status != User.Status.ACTIVE:
                    raise ForbiddenError(
                        "This user account is no longer active.",
                        code="COUNTERPARTY_INACTIVE",
                    )

                msg = ChatMessage.objects.create(
                    conversation=conv,
                    sender=user,
                    message_type=ChatMessage.MessageType.AUDIO,
                    body="",
                    media_key=key,
                    media_mime=mime,
                    media_duration_sec=clamped_duration,
                )
                conv.last_message_at = now
                conv.last_message_preview = preview
                if is_buyer:
                    conv.buyer_unread_count = 0
                    conv.buyer_last_read_at = now
                    conv.seller_unread_count += 1
                    update_fields = [
                        "last_message_at",
                        "last_message_preview",
                        "buyer_unread_count",
                        "buyer_last_read_at",
                        "seller_unread_count",
                        "updated_at",
                    ]
                else:
                    conv.seller_unread_count = 0
                    conv.seller_last_read_at = now
                    conv.buyer_unread_count += 1
                    update_fields = [
                        "last_message_at",
                        "last_message_preview",
                        "seller_unread_count",
                        "seller_last_read_at",
                        "buyer_unread_count",
                        "updated_at",
                    ]
                conv.save(update_fields=update_fields)
        except Exception:
            try:
                storage.delete(key)
            except Exception:
                pass
            raise

        payload = serialize_message(msg, viewer=user, reactions_override=[])
        get_chat_realtime_adapter().publish_message(str(conv.id), payload)
        return msg

    @classmethod
    @transaction.atomic
    def mark_read(cls, *, user: User, conversation_id: UUID) -> Conversation:
        conv = (
            Conversation.objects.select_for_update()
            .select_related("buyer", "seller", "listing")
            .filter(id=conversation_id)
            .filter(Q(buyer=user) | Q(seller=user))
            .first()
        )
        if not conv:
            raise NotFoundError("Conversation not found.", code="CONVERSATION_NOT_FOUND")
        now = timezone.now()
        if conv.buyer_id == user.id:
            if conv.buyer_unread_count != 0 or conv.buyer_last_read_at is None:
                conv.buyer_unread_count = 0
                conv.buyer_last_read_at = now
                conv.save(update_fields=["buyer_unread_count", "buyer_last_read_at", "updated_at"])
        else:
            if conv.seller_unread_count != 0 or conv.seller_last_read_at is None:
                conv.seller_unread_count = 0
                conv.seller_last_read_at = now
                conv.save(update_fields=["seller_unread_count", "seller_last_read_at", "updated_at"])
        return conv

    @staticmethod
    def get_unread_count(*, user: User) -> int:
        agg = Conversation.objects.filter(Q(buyer=user) | Q(seller=user)).aggregate(
            buyer_total=Sum("buyer_unread_count", filter=Q(buyer=user)),
            seller_total=Sum("seller_unread_count", filter=Q(seller=user)),
        )
        return int(agg["buyer_total"] or 0) + int(agg["seller_total"] or 0)

    @classmethod
    @transaction.atomic
    def set_block(
        cls,
        *,
        user: User,
        conversation_id: UUID,
        block: bool,
        ip_hash: str = "",
    ) -> Conversation:
        conv = (
            Conversation.objects.select_for_update()
            .select_related("buyer", "seller", "listing")
            .filter(id=conversation_id)
            .filter(Q(buyer=user) | Q(seller=user))
            .first()
        )
        if not conv:
            raise NotFoundError("Conversation not found.", code="CONVERSATION_NOT_FOUND")

        if block:
            conv.status = Conversation.Status.BLOCKED
            conv.blocked_by = user
            conv.save(update_fields=["status", "blocked_by", "updated_at"])
            AuditLogService.record(
                actor=user,
                action="chat.blocked",
                target_type="conversation",
                target_id=str(conv.id),
                ip_hash=ip_hash,
            )
        else:
            if conv.status == Conversation.Status.BLOCKED and conv.blocked_by_id != user.id:
                raise ForbiddenError(
                    "Only the user who blocked this conversation can unblock it.",
                    code="NOT_BLOCKER",
                )
            conv.status = Conversation.Status.ACTIVE
            conv.blocked_by = None
            conv.save(update_fields=["status", "blocked_by", "updated_at"])
            AuditLogService.record(
                actor=user,
                action="chat.unblocked",
                target_type="conversation",
                target_id=str(conv.id),
                ip_hash=ip_hash,
            )
        return conv

    @classmethod
    def report_conversation(
        cls,
        *,
        user: User,
        conversation_id: UUID,
        reason: str,
        details: str = "",
        ip_hash: str = "",
    ) -> dict:
        conv = cls.get_conversation_for_user(user=user, conversation_id=conversation_id)
        clean_reason = (reason or "scam").strip()[:32]
        clean_details = normalize_khmer_text(details or "")[:500]
        AuditLogService.record(
            actor=user,
            action="chat.reported",
            target_type="conversation",
            target_id=str(conv.id),
            reason=clean_reason,
            metadata={
                "details": clean_details,
                "listing_id": str(conv.listing_id) if conv.listing_id else None,
            },
            ip_hash=ip_hash,
        )
        get_admin_alert_adapter().notify(
            "Chat Reported",
            f"Conversation {conv.id} reported for {clean_reason}.",
            metadata={"reporter_id": str(user.id), "details": clean_details[:160]},
        )
        if conv.listing_id:
            try:
                ModerationService.submit_report(
                    reporter=user,
                    listing_id=conv.listing_id,
                    reason=clean_reason,
                    details=f"[Chat] {clean_details}".strip(),
                    ip_hash=ip_hash,
                )
            except ConflictError:
                # User already filed a report on this listing — keep chat audit log recorded.
                pass
        return {"reported": True}
