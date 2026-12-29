"""Telegram Bot integration: deep-link binding, $0 phone verification, and notifications."""

from __future__ import annotations

import hmac
import json
import logging
import secrets
import urllib.error
import urllib.request
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.common.exceptions import ConflictError, ForbiddenError, ValidationDomainError
from apps.common.security import hash_token
from apps.common.value_objects import KhmerPhoneE164
from apps.moderation.services import AuditLogService, BlocklistService

from .models import TelegramLinkToken, User

logger = logging.getLogger(__name__)


class TelegramBotNotifier:
    """Best-effort non-blocking Telegram Bot message sender (logs to console in dev)."""

    @staticmethod
    def send_message(
        chat_id: int | str | None,
        text: str,
        *,
        reply_markup: dict | None = None,
    ) -> bool:
        if not chat_id:
            return False
        token = getattr(settings, "TELEGRAM_BOT_TOKEN", "")
        if not token:
            logger.info("[DEV TelegramBot -> %s] %s", chat_id, text)
            return True

        url = f"https://api.telegram.org/bot{token}/sendMessage"
        payload: dict = {
            "chat_id": chat_id,
            "text": text,
            "disable_web_page_preview": False,
        }
        if reply_markup:
            payload["reply_markup"] = reply_markup

        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=8) as resp:
                return 200 <= resp.status < 300
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            logger.warning("Telegram sendMessage failed for chat_id=%s: %s", chat_id, exc)
            return False


class TelegramBotService:
    """Handles deep-link token generation and authenticated Telegram Bot webhooks."""

    TOKEN_TTL_SECONDS = 600  # 10 minutes

    @classmethod
    def create_link_token(cls, user: User) -> dict:
        raw = secrets.token_urlsafe(24)
        expires_at = timezone.now() + timedelta(seconds=cls.TOKEN_TTL_SECONDS)
        TelegramLinkToken.objects.create(
            user=user,
            token_hash=hash_token(raw),
            expires_at=expires_at,
        )
        bot_username = getattr(settings, "TELEGRAM_BOT_USERNAME", "").lstrip("@")
        deep_link = f"https://t.me/{bot_username}?start={raw}" if bot_username else ""
        return {
            "token": raw,
            "bot_username": bot_username,
            "deep_link_url": deep_link,
            "expires_in_seconds": cls.TOKEN_TTL_SECONDS,
        }

    @classmethod
    def _verify_webhook_secret(cls, secret_header: str | None) -> None:
        expected = getattr(settings, "TELEGRAM_WEBHOOK_SECRET", "")
        if not expected:
            return
        if not secret_header or not hmac.compare_digest(secret_header, expected):
            raise ForbiddenError("Invalid Telegram webhook secret.", code="INVALID_WEBHOOK_SECRET")

    @classmethod
    def handle_webhook(cls, update: dict, *, secret_header: str | None = None, ip_hash: str = "") -> dict:
        cls._verify_webhook_secret(secret_header)
        message = update.get("message") or {}
        if not isinstance(message, dict):
            return {"ok": True, "handled": "ignored"}

        from_user = message.get("from") or {}
        from_id = from_user.get("id")
        chat = message.get("chat") or {}
        chat_id = chat.get("id") or from_id
        if not from_id:
            return {"ok": True, "handled": "ignored"}

        # 1) /start <token> deep-link binding
        text = str(message.get("text") or "").strip()
        if text.startswith("/start "):
            raw_token = text.split(" ", 1)[1].strip()
            return cls._bind_start_token(
                raw_token=raw_token,
                telegram_id=int(from_id),
                telegram_username=str(from_user.get("username") or "").strip(),
                chat_id=chat_id,
                ip_hash=ip_hash,
            )

        # 2) Shared phone contact verification ($0 alternative to SMS OTP)
        contact = message.get("contact")
        if isinstance(contact, dict):
            return cls._verify_shared_contact(
                contact=contact,
                from_id=int(from_id),
                chat_id=chat_id,
                ip_hash=ip_hash,
            )

        return {"ok": True, "handled": "ignored"}

    @classmethod
    @transaction.atomic
    def _bind_start_token(
        cls,
        *,
        raw_token: str,
        telegram_id: int,
        telegram_username: str,
        chat_id,
        ip_hash: str = "",
    ) -> dict:
        now = timezone.now()
        lt = (
            TelegramLinkToken.objects.select_for_update()
            .select_related("user")
            .filter(
                token_hash=hash_token(raw_token),
                used_at__isnull=True,
                expires_at__gt=now,
            )
            .first()
        )
        if not lt:
            TelegramBotNotifier.send_message(
                chat_id,
                "Link នេះផុតកំណត់ ឬត្រូវបានប្រើរួចហើយ។ សូមបង្កើត Link ថ្មីពីទំព័រ Profile លើ Mekong។",
            )
            raise ValidationDomainError("Invalid or expired Telegram link token.", code="INVALID_TELEGRAM_LINK")

        user = lt.user
        conflict = User.objects.filter(telegram_id=telegram_id).exclude(id=user.id).exists()
        if conflict:
            raise ConflictError(
                "This Telegram account is already linked to another Mekong user.",
                code="TELEGRAM_ALREADY_LINKED",
            )

        BlocklistService.assert_not_blocked(telegram_username=telegram_username or None)

        lt.used_at = now
        lt.save(update_fields=["used_at"])

        user.telegram_id = telegram_id
        if telegram_username:
            user.telegram_username = telegram_username
        user.is_verified_contact = True
        user.save(update_fields=["telegram_id", "telegram_username", "is_verified_contact", "updated_at"])

        AuditLogService.record(
            actor=user,
            action="auth.telegram_linked",
            target_type="user",
            target_id=str(user.id),
            metadata={"telegram_id": telegram_id},
            ip_hash=ip_hash,
        )

        keyboard = {
            "keyboard": [[{"text": "ចែករំលែកលេខទូរស័ព្ទដើម្បីផ្ទៀងផ្ទាត់", "request_contact": True}]],
            "resize_keyboard": True,
            "one_time_keyboard": True,
        }
        TelegramBotNotifier.send_message(
            chat_id,
            "ភ្ជាប់គណនី Mekong បានជោគជ័យ! សូមចុចប៊ូតុងខាងក្រោមដើម្បីផ្ទៀងផ្ទាត់លេខទូរស័ព្ទ +855 ដោយឥតគិតថ្លៃ ($0) និងដំឡើងកូតាបង្ហោះទៅ 25 មុខ/ថ្ងៃ។",
            reply_markup=keyboard,
        )
        return {"ok": True, "handled": "telegram_linked", "user_id": str(user.id)}

    @classmethod
    @transaction.atomic
    def _verify_shared_contact(
        cls,
        *,
        contact: dict,
        from_id: int,
        chat_id,
        ip_hash: str = "",
    ) -> dict:
        contact_user_id = contact.get("user_id")
        if contact_user_id is None or int(contact_user_id) != int(from_id):
            raise ForbiddenError(
                "You can only verify your own Telegram phone number.",
                code="CONTACT_OWNER_MISMATCH",
            )

        user = User.objects.select_for_update().filter(telegram_id=from_id, status=User.Status.ACTIVE).first()
        if not user:
            raise ValidationDomainError(
                "No Mekong account is linked to this Telegram ID yet.",
                code="TELEGRAM_NOT_LINKED",
            )

        raw_phone = str(contact.get("phone_number") or "").strip()
        if raw_phone and not raw_phone.startswith("+"):
            raw_phone = f"+{raw_phone}"
        norm_phone = KhmerPhoneE164.parse(raw_phone).value
        BlocklistService.assert_not_blocked(phone_e164=norm_phone)

        now = timezone.now()
        user.phone_e164 = norm_phone
        user.phone_verified_at = now
        user.is_verified_contact = True
        user.save(update_fields=["phone_e164", "phone_verified_at", "is_verified_contact", "updated_at"])

        AuditLogService.record(
            actor=user,
            action="auth.phone_verified_telegram",
            target_type="user",
            target_id=str(user.id),
            metadata={"method": "telegram_contact"},
            ip_hash=ip_hash,
        )

        TelegramBotNotifier.send_message(
            chat_id,
            f"ផ្ទៀងផ្ទាត់លេខទូរស័ព្ទ {norm_phone} បានជោគជ័យ! គណនីរបស់អ្នកទទួលបានស្លាក Verified Phone និងកូតាបង្ហោះ 25 មុខ/ថ្ងៃ។",
            reply_markup={"remove_keyboard": True},
        )
        return {"ok": True, "handled": "phone_verified", "user_id": str(user.id), "phone_e164": norm_phone}
