"""Mekong Trust System domain service: 4-tier seller badge, follows, chat speed, and chat-gated reviews."""

from __future__ import annotations

import statistics
from uuid import UUID

from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, Q
from django.utils import timezone

from apps.common.exceptions import (
    ConflictError,
    NotFoundError,
    RateLimitedError,
    ValidationDomainError,
)
from apps.common.security import SlidingWindowRateLimiter
from apps.common.text import normalize_khmer_text
from apps.moderation.keyword_trie import scan_prohibited_keywords
from apps.moderation.services import AuditLogService

from .models import SellerFollow, SellerReview, User

TRUST_CACHE_TTL = 60
ALLOWED_REVIEW_TAGS: tuple[str, ...] = (
    "item_as_described",
    "fast_reply",
    "punctual_meetup",
    "fair_price",
    "friendly_seller",
)


def trust_cache_key(seller_id) -> str:
    return f"seller:trust:{seller_id}"


def invalidate_seller_trust_cache(seller_id) -> None:
    cache.delete(trust_cache_key(seller_id))


def serialize_review(review: SellerReview) -> dict:
    return {
        "id": str(review.id),
        "seller_id": str(review.seller_id),
        "reviewer": {
            "id": str(review.reviewer_id),
            "username": review.reviewer.username,
            "display_name": review.reviewer.display_name,
            "avatar_url": review.reviewer.avatar_url,
        },
        "listing_id": str(review.listing_id) if review.listing_id else None,
        "listing_title": review.listing_title_snapshot,
        "rating": int(review.rating),
        "tags": list(review.tags or []),
        "comment": review.comment,
        "created_at": review.created_at.isoformat(),
    }


class SellerTrustService:
    """Computes tamper-resistant trust metrics, manages follows, and enforces chat-gated reviews."""

    FOLLOW_RATE_LIMIT = 30
    FOLLOW_RATE_WINDOW = 60
    REVIEW_RATE_LIMIT = 5
    REVIEW_RATE_WINDOW = 86400

    @staticmethod
    def resolve_active_seller(seller_ref) -> User:
        ref_str = str(seller_ref).strip()
        user = None
        try:
            parsed_uuid = UUID(ref_str)
            user = User.objects.filter(id=parsed_uuid, status=User.Status.ACTIVE).first()
        except ValueError:
            handle = ref_str.lstrip("@").lower()
            if handle:
                user = User.objects.filter(username=handle, status=User.Status.ACTIVE).first()
        if not user:
            raise NotFoundError("Seller not found.")
        return user

    @staticmethod
    def compute_chat_response_metrics(seller: User) -> tuple[int | None, int | None]:
        """Compute (response_rate_pct, median_response_minutes) from recent seller conversations."""
        from apps.chat.models import ChatMessage, Conversation

        convs = list(
            Conversation.objects.filter(seller=seller)
            .order_by("-id")
            .only("id", "buyer_id", "seller_id")[:25]
        )
        if not convs:
            return None, None

        conv_map = {c.id: c for c in convs}
        messages = list(
            ChatMessage.objects.filter(conversation_id__in=list(conv_map.keys()))
            .only("conversation_id", "sender_id", "created_at")
            .order_by("id")[:250]
        )
        if not messages:
            return None, None

        first_buyer_at: dict[UUID, object] = {}
        first_seller_reply_at: dict[UUID, object] = {}

        for msg in messages:
            conv = conv_map.get(msg.conversation_id)
            if not conv:
                continue
            if msg.sender_id == conv.buyer_id:
                if conv.id not in first_buyer_at:
                    first_buyer_at[conv.id] = msg.created_at
            elif msg.sender_id == conv.seller_id:
                if conv.id in first_buyer_at and conv.id not in first_seller_reply_at:
                    first_seller_reply_at[conv.id] = msg.created_at

        total_buyer_convs = len(first_buyer_at)
        if total_buyer_convs == 0:
            return None, None

        replied_count = len(first_seller_reply_at)
        response_rate_pct = int(round((replied_count / total_buyer_convs) * 100))

        deltas_min: list[float] = []
        for cid, reply_dt in first_seller_reply_at.items():
            buyer_dt = first_buyer_at[cid]
            diff_sec = (reply_dt - buyer_dt).total_seconds()
            if diff_sec >= 0:
                deltas_min.append(max(1.0, diff_sec / 60.0))

        median_min = int(round(statistics.median(deltas_min))) if deltas_min else None
        return response_rate_pct, median_min

    @classmethod
    def get_public_trust_metrics(cls, seller: User) -> dict:
        key = trust_cache_key(seller.id)
        cached = cache.get(key)
        if cached is not None:
            return cached

        from apps.listings.models import Listing
        from apps.moderation.models import Report

        followers_count = SellerFollow.objects.filter(seller=seller).count()
        review_agg = SellerReview.objects.filter(seller=seller, is_hidden=False).aggregate(
            cnt=Count("id"),
            avg=Avg("rating"),
        )
        reviews_count = int(review_agg["cnt"] or 0)
        avg_rating = round(float(review_agg["avg"]), 2) if review_agg["avg"] is not None else None
        sold_count = Listing.objects.filter(seller=seller, status=Listing.Status.SOLD).count()
        confirmed_scam_reports = Report.objects.filter(
            listing__seller=seller,
            status=Report.Status.REVIEWED,
            reason=Report.Reason.SCAM,
        ).count()
        response_rate_pct, avg_response_minutes = cls.compute_chat_response_metrics(seller)

        age_days = max(0, (timezone.now() - seller.created_at).days)

        if seller.is_official_shop or (
            age_days >= 90
            and sold_count >= 20
            and reviews_count >= 10
            and (avg_rating or 0.0) >= 4.8
            and confirmed_scam_reports == 0
        ):
            tier = "top_seller"
        elif (
            age_days >= 30
            and sold_count >= 5
            and reviews_count >= 3
            and (avg_rating or 0.0) >= 4.5
            and confirmed_scam_reports == 0
            and (response_rate_pct is None or response_rate_pct >= 70)
        ):
            tier = "trusted"
        elif (
            (seller.is_phone_verified or bool(seller.telegram_id) or seller.is_verified_contact)
            and confirmed_scam_reports == 0
        ):
            tier = "verified"
        else:
            tier = "new"

        result = {
            "trust_tier": tier,
            "is_official_shop": bool(seller.is_official_shop),
            "followers_count": int(followers_count),
            "reviews_count": reviews_count,
            "avg_rating": avg_rating,
            "response_rate_pct": response_rate_pct,
            "avg_response_minutes": avg_response_minutes,
        }
        cache.set(key, result, timeout=TRUST_CACHE_TTL)
        return result

    @staticmethod
    def get_eligible_conversations(seller: User, viewer: User) -> list[dict]:
        """Return buyer's conversations with this seller that have real two-way chat & no review yet."""
        if viewer.id == seller.id:
            return []

        from apps.chat.models import ChatMessage, Conversation

        convs = list(
            Conversation.objects.filter(seller=seller, buyer=viewer)
            .order_by("-last_message_at", "-id")[:20]
        )
        if not convs:
            return []

        existing_reviews = SellerReview.objects.filter(seller=seller, reviewer=viewer).values_list(
            "conversation_id", "listing_id"
        )
        reviewed_conv_ids = {r[0] for r in existing_reviews if r[0] is not None}
        reviewed_listing_ids = {r[1] for r in existing_reviews if r[1] is not None}

        candidate_convs = [
            c
            for c in convs
            if c.id not in reviewed_conv_ids
            and (c.listing_id is None or c.listing_id not in reviewed_listing_ids)
        ]
        if not candidate_convs:
            return []

        cand_ids = [c.id for c in candidate_convs]
        msg_stats = (
            ChatMessage.objects.filter(conversation_id__in=cand_ids)
            .values("conversation_id")
            .annotate(
                buyer_msgs=Count("id", filter=Q(sender_id=viewer.id)),
                seller_msgs=Count("id", filter=Q(sender_id=seller.id)),
            )
        )
        two_way_ids = {
            row["conversation_id"]
            for row in msg_stats
            if row["buyer_msgs"] >= 1 and row["seller_msgs"] >= 1
        }

        return [
            {
                "conversation_id": str(c.id),
                "listing_id": str(c.listing_id) if c.listing_id else None,
                "listing_title": c.listing_title_snapshot,
            }
            for c in candidate_convs
            if c.id in two_way_ids
        ]

    @classmethod
    def set_follow(cls, *, follower: User, seller_ref, follow: bool, ip_hash: str = "") -> dict:
        seller = cls.resolve_active_seller(seller_ref)
        if follower.id == seller.id:
            raise ValidationDomainError(
                "You cannot follow yourself.",
                code="CANNOT_FOLLOW_SELF",
            )
        allowed, _ = SlidingWindowRateLimiter.allow(
            f"seller_follow:{follower.id}",
            limit=cls.FOLLOW_RATE_LIMIT,
            window_seconds=cls.FOLLOW_RATE_WINDOW,
        )
        if not allowed:
            raise RateLimitedError("Too many requests. Please wait a moment.")

        if follow:
            SellerFollow.objects.get_or_create(follower=follower, seller=seller)
        else:
            SellerFollow.objects.filter(follower=follower, seller=seller).delete()

        invalidate_seller_trust_cache(seller.id)
        followers_count = SellerFollow.objects.filter(seller=seller).count()
        return {"following": bool(follow), "followers_count": int(followers_count)}

    @classmethod
    def list_following(cls, *, user: User, limit: int = 30) -> list[dict]:
        clamped = max(1, min(int(limit or 30), 50))
        follows = list(
            SellerFollow.objects.select_related("seller")
            .filter(follower=user, seller__status=User.Status.ACTIVE)
            .order_by("-created_at")[:clamped]
        )
        items: list[dict] = []
        for f in follows:
            s = f.seller
            metrics = cls.get_public_trust_metrics(s)
            items.append(
                {
                    "id": str(s.id),
                    "username": s.username,
                    "display_name": s.display_name,
                    "avatar_url": s.avatar_url,
                    "is_verified_contact": s.is_verified_contact,
                    "followed_at": f.created_at.isoformat(),
                    **metrics,
                }
            )
        return items

    @classmethod
    def list_reviews(cls, *, seller_ref, limit: int = 20) -> dict:
        seller = cls.resolve_active_seller(seller_ref)
        clamped = max(1, min(int(limit or 20), 50))
        qs = (
            SellerReview.objects.filter(seller=seller, is_hidden=False)
            .select_related("reviewer")
            .order_by("-created_at")
        )
        agg = qs.aggregate(cnt=Count("id"), avg=Avg("rating"))
        reviews_count = int(agg["cnt"] or 0)
        avg_rating = round(float(agg["avg"]), 2) if agg["avg"] is not None else None

        tag_counts: dict[str, int] = {}
        for row_tags in qs.values_list("tags", flat=True)[:200]:
            if isinstance(row_tags, list):
                for tag in row_tags:
                    if isinstance(tag, str) and tag in ALLOWED_REVIEW_TAGS:
                        tag_counts[tag] = tag_counts.get(tag, 0) + 1

        items = [serialize_review(r) for r in qs[:clamped]]
        return {
            "items": items,
            "summary": {
                "reviews_count": reviews_count,
                "avg_rating": avg_rating,
                "tag_counts": tag_counts,
            },
        }

    @classmethod
    def submit_review(
        cls,
        *,
        reviewer: User,
        seller_ref,
        conversation_id: UUID,
        rating: int,
        tags: list[str] | None = None,
        comment: str = "",
        ip_hash: str = "",
    ) -> dict:
        from apps.chat.models import ChatMessage, Conversation

        seller = cls.resolve_active_seller(seller_ref)
        if reviewer.id == seller.id:
            raise ValidationDomainError(
                "You cannot review yourself.",
                code="CANNOT_REVIEW_SELF",
            )

        allowed, _ = SlidingWindowRateLimiter.allow(
            f"seller_review:{reviewer.id}",
            limit=cls.REVIEW_RATE_LIMIT,
            window_seconds=cls.REVIEW_RATE_WINDOW,
        )
        if not allowed:
            raise RateLimitedError(
                "You have submitted too many reviews today.",
                code="REVIEW_RATE_LIMITED",
            )

        try:
            rating_int = int(rating)
        except (TypeError, ValueError) as exc:
            raise ValidationDomainError("Rating must be between 1 and 5.", code="INVALID_RATING") from exc
        if rating_int < 1 or rating_int > 5:
            raise ValidationDomainError("Rating must be between 1 and 5.", code="INVALID_RATING")

        cleaned_tags: list[str] = []
        if isinstance(tags, list):
            seen: set[str] = set()
            for raw_tag in tags:
                if isinstance(raw_tag, str) and raw_tag in ALLOWED_REVIEW_TAGS and raw_tag not in seen:
                    seen.add(raw_tag)
                    cleaned_tags.append(raw_tag)
                if len(cleaned_tags) >= 4:
                    break

        norm_comment = normalize_khmer_text(comment or "")[:500]
        if norm_comment:
            matched = scan_prohibited_keywords(norm_comment)
            if matched:
                AuditLogService.record(
                    actor=reviewer,
                    action="seller.review_keyword_blocked",
                    target_type="user",
                    target_id=str(seller.id),
                    reason=f"Matched prohibited keyword: {matched}",
                    ip_hash=ip_hash,
                )
                raise ValidationDomainError(
                    "Review comment contains prohibited content.",
                    code="PROHIBITED_CONTENT",
                )

        conv = Conversation.objects.filter(
            id=conversation_id,
            buyer=reviewer,
            seller=seller,
        ).first()
        if not conv:
            raise ValidationDomainError(
                "You are not eligible to review this conversation.",
                code="REVIEW_NOT_ELIGIBLE",
            )

        buyer_replied = ChatMessage.objects.filter(conversation=conv, sender=reviewer).exists()
        seller_replied = ChatMessage.objects.filter(conversation=conv, sender=seller).exists()
        if not (buyer_replied and seller_replied):
            raise ValidationDomainError(
                "You must exchange messages with this seller before leaving a review.",
                code="CHAT_REQUIRED_FOR_REVIEW",
            )

        with transaction.atomic():
            dup_qs = SellerReview.objects.filter(seller=seller, reviewer=reviewer)
            if dup_qs.filter(conversation=conv).exists():
                raise ConflictError(
                    "You have already reviewed this conversation.",
                    code="REVIEW_ALREADY_EXISTS",
                )
            if conv.listing_id and dup_qs.filter(listing_id=conv.listing_id).exists():
                raise ConflictError(
                    "You have already reviewed this listing.",
                    code="REVIEW_ALREADY_EXISTS",
                )
            try:
                review = SellerReview.objects.create(
                    seller=seller,
                    reviewer=reviewer,
                    conversation=conv,
                    listing_id=conv.listing_id,
                    listing_title_snapshot=conv.listing_title_snapshot[:160],
                    rating=rating_int,
                    tags=cleaned_tags,
                    comment=norm_comment,
                )
            except IntegrityError as exc:
                raise ConflictError(
                    "You have already reviewed this conversation.",
                    code="REVIEW_ALREADY_EXISTS",
                ) from exc

            AuditLogService.record(
                actor=reviewer,
                action="seller.review_created",
                target_type="user",
                target_id=str(seller.id),
                metadata={
                    "review_id": str(review.id),
                    "conversation_id": str(conv.id),
                    "rating": rating_int,
                },
                ip_hash=ip_hash,
            )

        invalidate_seller_trust_cache(seller.id)
        review.reviewer = reviewer
        return {
            "review": serialize_review(review),
            "trust": cls.get_public_trust_metrics(seller),
        }

    @classmethod
    @transaction.atomic
    def admin_set_official_shop(
        cls,
        *,
        actor: User,
        target_user_id,
        is_official_shop: bool,
        ip_hash: str = "",
    ) -> User:
        target = User.objects.select_for_update().filter(id=target_user_id).first()
        if not target:
            raise NotFoundError("User not found.")
        target.is_official_shop = bool(is_official_shop)
        target.save(update_fields=["is_official_shop", "updated_at"])
        invalidate_seller_trust_cache(target.id)
        AuditLogService.record(
            actor=actor,
            action="admin.official_shop_updated",
            target_type="user",
            target_id=str(target.id),
            metadata={"is_official_shop": target.is_official_shop},
            ip_hash=ip_hash,
        )
        return target
