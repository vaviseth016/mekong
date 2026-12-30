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
    def register_webhook(cls, webhook_url: str) -> dict:
        """Register this backend's webhook URL with Telegram Bot API."""
        token = getattr(settings, "TELEGRAM_BOT_TOKEN", "")
        if not token:
            raise ValidationDomainError(
                "TELEGRAM_BOT_TOKEN is not configured.",
                code="TELEGRAM_DISABLED",
            )
        payload: dict = {
            "url": webhook_url,
            "allowed_updates": ["message"],
            "drop_pending_updates": False,
        }
        secret = getattr(settings, "TELEGRAM_WEBHOOK_SECRET", "")
        if secret:
            payload["secret_token"] = secret
        url = f"https://api.telegram.org/bot{token}/setWebhook"
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                result = json.loads(resp.read().decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
            raise ValidationDomainError(
                f"Failed to register Telegram webhook: {type(exc).__name__}",
                code="TELEGRAM_WEBHOOK_FAILED",
            ) from exc
        if not isinstance(result, dict) or not result.get("ok"):
            desc = result.get("description", "Unknown Telegram API error.") if isinstance(result, dict) else "Invalid response"
            raise ValidationDomainError(str(desc), code="TELEGRAM_WEBHOOK_FAILED")
        return result

    @classmethod
    def get_integration_status(cls, backend_base_url: str) -> dict:
        """Return non-secret readiness status for Email, Telegram Bot, and Admin Alerts."""
        email_backend = str(getattr(settings, "EMAIL_ADAPTER_BACKEND", "console")).lower()
        if email_backend == "resend":
            email_configured = bool(getattr(settings, "RESEND_API_KEY", ""))
        elif email_backend in {"smtp", "transactional"}:
            email_configured = bool(getattr(settings, "EMAIL_HOST", ""))
        else:
            email_configured = False
        return {
            "email_backend": email_backend,
            "email_configured": email_configured,
            "default_from_email": getattr(settings, "DEFAULT_FROM_EMAIL", ""),
            "telegram_bot_username": getattr(settings, "TELEGRAM_BOT_USERNAME", "").lstrip("@"),
            "telegram_bot_configured": bool(getattr(settings, "TELEGRAM_BOT_TOKEN", "")),
            "telegram_webhook_secret_set": bool(getattr(settings, "TELEGRAM_WEBHOOK_SECRET", "")),
            "admin_alert_backend": str(getattr(settings, "ADMIN_ALERT_BACKEND", "console")).lower(),
            "admin_telegram_chat_id_set": bool(getattr(settings, "ADMIN_TELEGRAM_CHAT_ID", "")),
            "expected_webhook_url": f"{backend_base_url.rstrip('/')}/api/v1/telegram/webhook",
        }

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

        text = str(message.get("text") or "").strip()
        cmd = text.split(" ", 1)[0].split("@", 1)[0].lower() if text.startswith("/") else ""

        # 1) /start <token> deep-link binding
        if text.startswith("/start "):
            raw_token = text.split(" ", 1)[1].strip()
            return cls._bind_start_token(
                raw_token=raw_token,
                telegram_id=int(from_id),
                telegram_username=str(from_user.get("username") or "").strip(),
                chat_id=chat_id,
                ip_hash=ip_hash,
            )

        # 2) Plain /start welcome message
        if cmd == "/start":
            profile_url = f"{settings.FRONTEND_BASE_URL}/me/profile"
            TelegramBotNotifier.send_message(
                chat_id,
                (
                    "សួស្តី! ស្វាគមន៍មកកាន់ Mekong (មេគង្គ) Bot។\n"
                    f"• ដើម្បីភ្ជាប់គណនី និងផ្ទៀងផ្ទាត់លេខទូរស័ព្ទ ($0) សូមចូលទៅ {profile_url} ហើយចុច «ភ្ជាប់ Telegram Bot»។\n"
                    "• ផ្ញើ /myid ដើម្បីមើល Telegram Chat ID របស់អ្នកសម្រាប់ Admin Alerts។"
                ),
            )
            return {"ok": True, "handled": "welcome"}

        # 3) /myid or /id helper for finding ADMIN_TELEGRAM_CHAT_ID
        if cmd in ("/myid", "/id"):
            TelegramBotNotifier.send_message(
                chat_id,
                f"Telegram Chat ID របស់អ្នកគឺ៖ {chat_id}",
            )
            return {"ok": True, "handled": "myid", "chat_id": chat_id}

        # 4) Shared phone contact verification ($0 alternative to SMS OTP)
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
