"""Account & authentication domain service (Argon2id, revocable JWT, Telegram HMAC, PII deletion)."""

from __future__ import annotations

import hashlib
import hmac
import re
import secrets
import time
from datetime import datetime, timedelta, timezone as dt_timezone
from uuid import UUID

import jwt
from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

from apps.common.adapters import get_admin_alert_adapter, get_captcha_adapter, get_email_adapter
from apps.common.exceptions import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    RateLimitedError,
    UnauthorizedError,
    ValidationDomainError,
)
from apps.common.security import SlidingWindowRateLimiter, hash_token
from apps.common.text import normalize_khmer_text
from apps.common.value_objects import KhmerPhoneE164, TelegramHandle, normalize_email
from apps.moderation.keyword_trie import scan_prohibited_keywords
from apps.moderation.services import AuditLogService, BlocklistService

_USERNAME_RE = re.compile(r"^[a-z0-9](?:[a-z0-9._-]{1,28}[a-z0-9])$")
_RESERVED_USERNAMES = frozenset(
    {
        "admin",
        "api",
        "auth",
        "login",
        "register",
        "logout",
        "me",
        "sell",
        "search",
        "messages",
        "settings",
        "profile",
        "support",
        "help",
        "terms",
        "privacy",
        "safety",
        "official",
        "mekong",
        "moderator",
        "staff",
        "root",
        "system",
        "null",
        "undefined",
    }
)


def _normalize_and_validate_username(raw: str) -> str | None:
    cleaned = raw.strip().lstrip("@").lower()
    if not cleaned:
        return None
    if (
        not _USERNAME_RE.match(cleaned)
        or ".." in cleaned
        or "--" in cleaned
        or "__" in cleaned
        or cleaned in _RESERVED_USERNAMES
    ):
        raise ValidationDomainError(
            "Shop handle must be 3-30 lowercase letters, numbers, dots, underscores, or hyphens and cannot be reserved.",
            code="INVALID_USERNAME",
        )
    try:
        UUID(cleaned)
        raise ValidationDomainError(
            "Shop handle cannot be a UUID.",
            code="INVALID_USERNAME",
        )
    except ValueError:
        pass
    if scan_prohibited_keywords(cleaned):
        raise ValidationDomainError(
            "Shop handle contains prohibited content.",
            code="INVALID_USERNAME",
        )
    return cleaned

from .auth import set_cached_user_state
from .models import RefreshToken, User, VerificationToken


class AuthService:
    """Encapsulates registration, login, Telegram Login, token rotation, reset, suspend, and deletion."""

    @staticmethod
    def _issue_access_token(user: User) -> tuple[str, int]:
        ttl = int(settings.JWT_ACCESS_TTL_SECONDS)
        now = datetime.now(dt_timezone.utc)
        payload = {
            "sub": str(user.id),
            "role": user.role,
            "tv": user.token_version,
            "typ": "access",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(seconds=ttl)).timestamp()),
        }
        encoded = jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
        return encoded, ttl

    @staticmethod
    def _create_refresh_token(user: User, family_id=None) -> tuple[RefreshToken, str]:
        raw = secrets.token_urlsafe(48)
        expires_at = timezone.now() + timedelta(days=int(settings.JWT_REFRESH_TTL_DAYS))
        kwargs: dict = {
            "user": user,
            "token_hash": hash_token(raw),
            "expires_at": expires_at,
        }
        if family_id is not None:
            kwargs["family_id"] = family_id
        rt = RefreshToken.objects.create(**kwargs)
        return rt, raw

    @classmethod
    def issue_session(cls, user: User, *, family_id=None) -> dict:
        access_token, expires_in = cls._issue_access_token(user)
        rt, raw_refresh = cls._create_refresh_token(user, family_id=family_id)
        set_cached_user_state(user)
        return {
            "access_token": access_token,
            "refresh_token": raw_refresh,
            "refresh_id": str(rt.id),
            "expires_in": expires_in,
            "token_type": "Bearer",
            "user": user,
        }

    @classmethod
    def _issue_verification_token(cls, user: User, purpose: str, ttl: timedelta) -> str:
        raw = secrets.token_urlsafe(32)
        VerificationToken.objects.create(
            user=user,
            purpose=purpose,
            token_hash=hash_token(raw),
            expires_at=timezone.now() + ttl,
        )
        return raw

    @classmethod
    @transaction.atomic
    def register(
        cls,
        *,
        email: str,
        password: str,
        display_name: str,
        accept_tos: bool,
        phone: str | None = None,
        telegram: str | None = None,
        captcha_token: str | None = None,
        client_ip: str = "127.0.0.1",
        ip_hash: str = "",
    ) -> tuple[User, str]:
        if not accept_tos:
            raise ValidationDomainError(
                "You must accept the Terms of Service and Prohibited Items Policy.",
                code="TOS_REQUIRED",
            )
        allowed, retry = SlidingWindowRateLimiter.allow(f"register:{client_ip}", limit=10, window_seconds=3600)
        if not allowed:
            raise RateLimitedError(
                "Too many registration attempts from this IP. Please try again later.",
                code="REGISTER_RATE_LIMITED",
                details={"retry_after": retry},
            )
        if not get_captcha_adapter().verify(captcha_token, client_ip):
            raise ForbiddenError("Captcha verification failed.", code="CAPTCHA_FAILED")

        norm_email = normalize_email(email)
        norm_name = normalize_khmer_text(display_name)[:120]
        if not norm_name:
            raise ValidationDomainError("Display name is required.", code="INVALID_DISPLAY_NAME")

        norm_phone = KhmerPhoneE164.parse(phone).value if phone and phone.strip() else None
        norm_tg = TelegramHandle.parse(telegram).username if telegram and telegram.strip() else None

        BlocklistService.assert_not_blocked(
            email=norm_email,
            phone_e164=norm_phone,
            telegram_username=norm_tg,
        )

        if User.objects.filter(email=norm_email).exists():
            raise ConflictError("An account with this email already exists.", code="EMAIL_TAKEN")

        candidate = User(email=norm_email, display_name=norm_name)
        validate_password(password, user=candidate)

        user = User.objects.create_user(
            email=norm_email,
            password=password,
            display_name=norm_name,
            phone_e164=norm_phone,
            telegram_username=norm_tg,
            tos_accepted_at=timezone.now(),
        )
        raw_verify = cls._issue_verification_token(
            user, VerificationToken.Purpose.VERIFY_EMAIL, timedelta(hours=24)
        )
        verify_url = f"{settings.FRONTEND_BASE_URL}/verify-email?token={raw_verify}"
        get_email_adapter().send(
            norm_email,
            "Verify your Mekong (មេគង្គ) account",
            f"Welcome {norm_name}! Verify your account here:\n{verify_url}",
        )
        AuditLogService.record(
            actor=user,
            action="auth.registered",
            target_type="user",
            target_id=str(user.id),
            ip_hash=ip_hash,
        )
        return user, raw_verify

    @classmethod
    @transaction.atomic
    def verify_email(cls, raw_token: str, *, ip_hash: str = "") -> User:
        vt = (
            VerificationToken.objects.select_for_update()
            .select_related("user")
            .filter(
                token_hash=hash_token(raw_token),
                purpose=VerificationToken.Purpose.VERIFY_EMAIL,
                used_at__isnull=True,
                expires_at__gt=timezone.now(),
            )
            .first()
        )
        if not vt:
            raise ValidationDomainError("Invalid or expired verification token.", code="INVALID_VERIFY_TOKEN")
        now = timezone.now()
        vt.used_at = now
        vt.save(update_fields=["used_at"])
        user = vt.user
        user.email_verified_at = now
        user.is_verified_contact = True
        user.save(update_fields=["email_verified_at", "is_verified_contact", "updated_at"])
        AuditLogService.record(
            actor=user,
            action="auth.email_verified",
            target_type="user",
            target_id=str(user.id),
            ip_hash=ip_hash,
        )
        return user

    @classmethod
    def resend_verification(cls, email: str, *, client_ip: str = "127.0.0.1") -> None:
        allowed, _ = SlidingWindowRateLimiter.allow(f"resend_verify:{client_ip}", limit=5, window_seconds=300)
        if not allowed:
            raise RateLimitedError("Too many verification requests. Try again later.")
        norm_email = normalize_email(email)
        user = User.objects.filter(email=norm_email, status=User.Status.ACTIVE, email_verified_at__isnull=True).first()
        if user:
            raw_verify = cls._issue_verification_token(
                user, VerificationToken.Purpose.VERIFY_EMAIL, timedelta(hours=24)
            )
            verify_url = f"{settings.FRONTEND_BASE_URL}/verify-email?token={raw_verify}"
            get_email_adapter().send(
                norm_email,
                "Verify your Mekong (មេគង្គ) account",
                f"Verify your account here:\n{verify_url}",
            )

    @classmethod
    def forgot_password(cls, email: str, *, client_ip: str = "127.0.0.1") -> str | None:
        allowed, _ = SlidingWindowRateLimiter.allow(f"forgot_pw:{client_ip}", limit=5, window_seconds=300)
        if not allowed:
            raise RateLimitedError("Too many password reset requests. Try again later.")
        norm_email = normalize_email(email)
        user = User.objects.filter(email=norm_email, status=User.Status.ACTIVE).first()
        if not user:
            return None
        raw_reset = cls._issue_verification_token(
            user, VerificationToken.Purpose.RESET_PASSWORD, timedelta(minutes=30)
        )
        reset_url = f"{settings.FRONTEND_BASE_URL}/reset-password?token={raw_reset}"
        get_email_adapter().send(
            norm_email,
            "Reset your Mekong (មេគង្គ) password",
            f"Reset your password within 30 minutes:\n{reset_url}",
        )
        return raw_reset

    @classmethod
    @transaction.atomic
    def reset_password(cls, raw_token: str, new_password: str, *, ip_hash: str = "") -> User:
        vt = (
            VerificationToken.objects.select_for_update()
            .select_related("user")
            .filter(
                token_hash=hash_token(raw_token),
                purpose=VerificationToken.Purpose.RESET_PASSWORD,
                used_at__isnull=True,
                expires_at__gt=timezone.now(),
            )
            .first()
        )
        if not vt:
            raise ValidationDomainError("Invalid or expired reset token.", code="INVALID_RESET_TOKEN")
        user = vt.user
        validate_password(new_password, user=user)
        vt.used_at = timezone.now()
        vt.save(update_fields=["used_at"])

        user.set_password(new_password)
        user.token_version += 1
        user.save(update_fields=["password", "token_version", "updated_at"])
        cls._revoke_all_refresh_tokens(user)
        set_cached_user_state(user)
        AuditLogService.record(
            actor=user,
            action="auth.password_reset",
            target_type="user",
            target_id=str(user.id),
            ip_hash=ip_hash,
        )
        return user

    @classmethod
    def login(
        cls,
        *,
        email: str,
        password: str,
        client_ip: str = "127.0.0.1",
        ip_hash: str = "",
    ) -> dict:
        norm_email = normalize_email(email)
        fail_key = f"login_fail:{ip_hash}:{hashlib.sha256(norm_email.encode()).hexdigest()[:16]}"
        blocked, retry = SlidingWindowRateLimiter.peek_blocked(fail_key, limit=5, window_seconds=300)
        if blocked:
            raise RateLimitedError(
                f"Too many failed login attempts. Try again in {retry}s.",
                code="LOGIN_RATE_LIMITED",
                details={"retry_after": retry},
            )

        user = User.objects.filter(email=norm_email).first()
        if not user or not user.check_password(password):
            SlidingWindowRateLimiter.allow(fail_key, limit=5, window_seconds=300)
            raise UnauthorizedError("Invalid email or password.", code="INVALID_CREDENTIALS")
        if user.status != User.Status.ACTIVE or not user.is_active:
            raise ForbiddenError("Account is suspended or inactive.", code="ACCOUNT_SUSPENDED")

        SlidingWindowRateLimiter.reset(fail_key, window_seconds=300)
        AuditLogService.record(
            actor=user,
            action="auth.login",
            target_type="user",
            target_id=str(user.id),
            ip_hash=ip_hash,
        )
        return cls.issue_session(user)

    @classmethod
    @transaction.atomic
    def telegram_login(
        cls,
        *,
        payload: dict,
        accept_tos: bool = True,
        ip_hash: str = "",
    ) -> dict:
        """Verify Telegram Login Widget HMAC-SHA256 payload (auth_date <= 300s, G-05)."""
        bot_token = getattr(settings, "TELEGRAM_BOT_TOKEN", "")
        if not bot_token:
            raise ForbiddenError("Telegram login is not configured.", code="TELEGRAM_DISABLED")

        received_hash = str(payload.get("hash") or "")
        auth_date_raw = payload.get("auth_date")
        tg_id_raw = payload.get("id")
        if not received_hash or auth_date_raw is None or tg_id_raw is None:
            raise UnauthorizedError("Incomplete Telegram login payload.", code="INVALID_TELEGRAM_AUTH")

        try:
            auth_date = int(auth_date_raw)
            tg_id = int(tg_id_raw)
        except (TypeError, ValueError) as exc:
            raise UnauthorizedError("Malformed Telegram login payload.", code="INVALID_TELEGRAM_AUTH") from exc

        max_age = int(getattr(settings, "TELEGRAM_AUTH_MAX_AGE_SECONDS", 300))
        if abs(int(time.time()) - auth_date) > max_age:
            raise UnauthorizedError("Telegram login payload expired.", code="TELEGRAM_AUTH_EXPIRED")

        check_lines = [
            f"{k}={v}"
            for k, v in sorted(payload.items())
            if k != "hash" and v is not None and v != ""
        ]
        data_check_string = "\n".join(check_lines)
        secret_key = hashlib.sha256(bot_token.encode("utf-8")).digest()
        expected_hash = hmac.new(
            secret_key,
            data_check_string.encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        if not hmac.compare_digest(expected_hash, received_hash):
            raise UnauthorizedError("Invalid Telegram login signature.", code="INVALID_TELEGRAM_SIGNATURE")

        username_raw = payload.get("username")
        norm_tg = None
        if username_raw:
            norm_tg = TelegramHandle.parse(str(username_raw)).username
            BlocklistService.assert_not_blocked(telegram_username=norm_tg)

        user = User.objects.filter(telegram_id=tg_id).first()
        if user:
            if user.status != User.Status.ACTIVE:
                raise ForbiddenError("Account is suspended or inactive.", code="ACCOUNT_SUSPENDED")
            if norm_tg and user.telegram_username != norm_tg:
                user.telegram_username = norm_tg
                user.save(update_fields=["telegram_username", "updated_at"])
        else:
            if not accept_tos:
                raise ValidationDomainError("Terms of Service must be accepted.", code="TOS_REQUIRED")
            first_name = normalize_khmer_text(str(payload.get("first_name") or ""))
            last_name = normalize_khmer_text(str(payload.get("last_name") or ""))
            display_name = f"{first_name} {last_name}".strip() or (norm_tg or f"User {tg_id}")
            user = User.objects.create_user(
                email=None,
                password=None,
                telegram_id=tg_id,
                telegram_username=norm_tg,
                display_name=display_name[:120],
                avatar_url=str(payload.get("photo_url") or "")[:500],
                is_verified_contact=True,
                tos_accepted_at=timezone.now(),
            )
            AuditLogService.record(
                actor=user,
                action="auth.telegram_registered",
                target_type="user",
                target_id=str(user.id),
                ip_hash=ip_hash,
            )

        return cls.issue_session(user)

    @classmethod
    def refresh(cls, raw_refresh_token: str, *, ip_hash: str = "") -> dict:
        """Rotate refresh token with 10s grace window; reuse outside window revokes family_id (A-01)."""
        result = cls._refresh_tx(raw_refresh_token, ip_hash=ip_hash)
        if result.get("_reuse_detected"):
            raise UnauthorizedError(
                "Refresh token reuse detected. Please log in again.",
                code="TOKEN_REUSE_DETECTED",
            )
        return result

    @classmethod
    @transaction.atomic
    def _refresh_tx(cls, raw_refresh_token: str, *, ip_hash: str = "") -> dict:
        if not raw_refresh_token:
            raise UnauthorizedError("Refresh token required.", code="REFRESH_REQUIRED")
        token_hash = hash_token(raw_refresh_token)
        rt = (
            RefreshToken.objects.select_for_update()
            .select_related("user")
            .filter(token_hash=token_hash)
            .first()
        )
        if not rt:
            raise UnauthorizedError("Invalid refresh token.", code="INVALID_REFRESH")

        user = rt.user
        now = timezone.now()
        if user.status != User.Status.ACTIVE or not user.is_active:
            raise ForbiddenError("Account is suspended or inactive.", code="ACCOUNT_SUSPENDED")
        if rt.expires_at <= now:
            raise UnauthorizedError("Refresh token expired.", code="REFRESH_EXPIRED")

        grace_seconds = int(getattr(settings, "REFRESH_ROTATION_GRACE_SECONDS", 10))
        if rt.revoked_at is not None:
            elapsed = (now - rt.revoked_at).total_seconds()
            cached_raw = cache.get(f"rt_grace:{rt.id}")
            if elapsed <= grace_seconds and cached_raw and rt.replaced_by_id:
                child = RefreshToken.objects.filter(id=rt.replaced_by_id, revoked_at__isnull=True).first()
                if child:
                    access_token, expires_in = cls._issue_access_token(user)
                    return {
                        "access_token": access_token,
                        "refresh_token": cached_raw,
                        "refresh_id": str(child.id),
                        "expires_in": expires_in,
                        "token_type": "Bearer",
                        "user": user,
                    }
            # Reuse outside grace window -> revoke entire family & bump token_version
            # Note: raise AFTER exiting transaction so revocation & audit log commit instead of rolling back!
            RefreshToken.objects.filter(family_id=rt.family_id, revoked_at__isnull=True).update(revoked_at=now)
            user.token_version += 1
            user.save(update_fields=["token_version", "updated_at"])
            set_cached_user_state(user)
            AuditLogService.record(
                actor=user,
                action="auth.refresh_reuse_detected",
                target_type="user",
                target_id=str(user.id),
                metadata={"family_id": str(rt.family_id)},
                ip_hash=ip_hash,
            )
            get_admin_alert_adapter().notify(
                "Refresh Token Reuse Detected",
                f"Revoked token family {rt.family_id} for user {user.id}.",
            )
            return {"_reuse_detected": True}

        # Normal rotation
        new_rt, new_raw = cls._create_refresh_token(user, family_id=rt.family_id)
        rt.revoked_at = now
        rt.replaced_by = new_rt
        rt.save(update_fields=["revoked_at", "replaced_by"])
        cache.set(f"rt_grace:{rt.id}", new_raw, timeout=max(grace_seconds + 2, 12))

        access_token, expires_in = cls._issue_access_token(user)
        return {
            "access_token": access_token,
            "refresh_token": new_raw,
            "refresh_id": str(new_rt.id),
            "expires_in": expires_in,
            "token_type": "Bearer",
            "user": user,
        }

    @staticmethod
    def _revoke_all_refresh_tokens(user: User) -> None:
        RefreshToken.objects.filter(user=user, revoked_at__isnull=True).update(revoked_at=timezone.now())

    @classmethod
    @transaction.atomic
    def logout(cls, user: User, raw_refresh_token: str | None = None, *, ip_hash: str = "") -> None:
        user.token_version += 1
        user.save(update_fields=["token_version", "updated_at"])
        cls._revoke_all_refresh_tokens(user)
        set_cached_user_state(user)
        AuditLogService.record(
            actor=user,
            action="auth.logout",
            target_type="user",
            target_id=str(user.id),
            ip_hash=ip_hash,
        )

    @classmethod
    @transaction.atomic
    def suspend_user(cls, *, actor: User, target_user: User, reason: str = "", ip_hash: str = "") -> User:
        target_user.status = User.Status.SUSPENDED
        target_user.is_active = False
        target_user.token_version += 1
        target_user.save(update_fields=["status", "is_active", "token_version", "updated_at"])
        cls._revoke_all_refresh_tokens(target_user)
        set_cached_user_state(target_user)
        AuditLogService.record(
            actor=actor,
            action="user.suspended",
            target_type="user",
            target_id=str(target_user.id),
            reason=reason,
            ip_hash=ip_hash,
        )
        return target_user

    @classmethod
    @transaction.atomic
    def update_profile(
        cls,
        *,
        user: User,
        display_name: str | None = None,
        username: str | None = None,
        phone: str | None = None,
        telegram: str | None = None,
        default_province_id=None,
        ip_hash: str = "",
    ) -> User:
        updates: list[str] = ["updated_at"]
        if display_name is not None:
            norm_name = normalize_khmer_text(display_name)[:120]
            if not norm_name:
                raise ValidationDomainError("Display name cannot be empty.", code="INVALID_DISPLAY_NAME")
            user.display_name = norm_name
            updates.append("display_name")
        if username is not None:
            clean_username = _normalize_and_validate_username(username)
            if clean_username and User.objects.filter(username=clean_username).exclude(id=user.id).exists():
                raise ConflictError("This shop handle is already taken.", code="USERNAME_TAKEN")
            user.username = clean_username
            updates.append("username")
        if phone is not None:
            norm_phone = KhmerPhoneE164.parse(phone).value if phone.strip() else None
            if norm_phone:
                BlocklistService.assert_not_blocked(phone_e164=norm_phone)
            user.phone_e164 = norm_phone
            updates.append("phone_e164")
        if telegram is not None:
            norm_tg = TelegramHandle.parse(telegram).username if telegram.strip() else None
            if norm_tg:
                BlocklistService.assert_not_blocked(telegram_username=norm_tg)
            user.telegram_username = norm_tg
            updates.append("telegram_username")
        if default_province_id is not None:
            user.default_province_id = default_province_id
            updates.append("default_province_id")
        user.save(update_fields=list(dict.fromkeys(updates)))
        return user

    @classmethod
    @transaction.atomic
    def delete_own_account(cls, *, user: User, confirmation: str, ip_hash: str = "") -> None:
        """Self-service account deletion with PII anonymization (G-08)."""
        if confirmation.strip().upper() != "DELETE":
            raise ValidationDomainError(
                'Confirmation must be "DELETE".',
                code="CONFIRMATION_REQUIRED",
            )
        from apps.listings.services import ListingLifecycleService

        from .models import PasskeyCredential

        ListingLifecycleService.remove_all_for_user(user=user)
        PasskeyCredential.objects.filter(user=user).delete()
        user.token_version += 1
        user.email = None
        user.username = None
        user.telegram_id = None
        user.phone_e164 = None
        user.telegram_username = None
        user.display_name = "Deleted User"
        user.avatar_url = ""
        user.default_province_id = None
        user.is_verified_contact = False
        user.status = User.Status.DELETED
        user.is_active = False
        user.set_unusable_password()
        user.save()
        cls._revoke_all_refresh_tokens(user)
        set_cached_user_state(user)
        AuditLogService.record(
            actor=None,
            action="user.self_deleted",
            target_type="user",
            target_id=str(user.id),
            ip_hash=ip_hash,
        )

    @staticmethod
    def get_public_seller_profile(seller_ref, *, viewer: User | None = None) -> dict:
        from apps.listings.models import Listing, Location

        from .models import SellerFollow
        from .trust import SellerTrustService

        user = SellerTrustService.resolve_active_seller(seller_ref)
        active_count = Listing.objects.filter(seller=user, status=Listing.Status.ACTIVE).count()
        sold_count = Listing.objects.filter(seller=user, status=Listing.Status.SOLD).count()
        province_km = ""
        province_en = ""
        if user.default_province_id:
            loc = Location.objects.filter(id=user.default_province_id).first()
            if loc:
                province_km = loc.name_km
                province_en = loc.name_en

        trust = SellerTrustService.get_public_trust_metrics(user)
        is_following = False
        eligible_conversations: list[dict] = []
        if viewer is not None and viewer.id != user.id:
            is_following = SellerFollow.objects.filter(follower=viewer, seller=user).exists()
            eligible_conversations = SellerTrustService.get_eligible_conversations(user, viewer)

        return {
            "id": str(user.id),
            "username": user.username,
            "display_name": user.display_name,
            "avatar_url": user.avatar_url,
            "default_province_id": str(user.default_province_id) if user.default_province_id else None,
            "default_province_km": province_km,
            "default_province_en": province_en,
            "is_verified_contact": user.is_verified_contact,
            "is_phone_verified": user.is_phone_verified,
            "joined_at": user.created_at.isoformat(),
            "active_listings_count": active_count,
            "sold_listings_count": sold_count,
            "is_following": is_following,
            "eligible_conversations": eligible_conversations,
            **trust,
        }

    @classmethod
    @transaction.atomic
    def change_password(
        cls,
        *,
        user: User,
        current_password: str,
        new_password: str,
        ip_hash: str = "",
    ) -> User:
        if not user.has_usable_password() or not user.check_password(current_password):
            raise ValidationDomainError(
                "Current password is incorrect.",
                code="INVALID_CURRENT_PASSWORD",
            )
        validate_password(new_password, user=user)
        user.set_password(new_password)
        user.token_version += 1
        user.save(update_fields=["password", "token_version", "updated_at"])
        cls._revoke_all_refresh_tokens(user)
        set_cached_user_state(user)
        AuditLogService.record(
            actor=user,
            action="auth.password_changed",
            target_type="user",
            target_id=str(user.id),
            ip_hash=ip_hash,
        )
        return user

    @staticmethod
    def get_account_summary(user: User) -> dict:
        from django.db.models import Count, Q, Sum

        from apps.chat.services import ChatService
        from apps.listings.models import Favorite, Listing

        now = timezone.now()
        age_days = (now - user.created_at).days
        new_days = int(getattr(settings, "NEW_USER_QUOTA_DAYS", 7))
        if getattr(user, "is_phone_verified", False):
            quota_limit = int(getattr(settings, "VERIFIED_PHONE_DAILY_QUOTA", 25))
        elif age_days < new_days:
            quota_limit = int(getattr(settings, "NEW_USER_DAILY_QUOTA", 3))
        else:
            quota_limit = int(getattr(settings, "REGULAR_USER_DAILY_QUOTA", 10))

        day_start = now - timedelta(hours=24)
        stats = Listing.objects.filter(seller=user).aggregate(
            active=Count("id", filter=Q(status=Listing.Status.ACTIVE)),
            sold=Count("id", filter=Q(status=Listing.Status.SOLD)),
            expired=Count("id", filter=Q(status=Listing.Status.EXPIRED)),
            hidden=Count("id", filter=Q(status=Listing.Status.HIDDEN)),
            draft=Count("id", filter=Q(status=Listing.Status.DRAFT)),
            total_views=Sum("view_count"),
        )
        quota_used = Listing.all_objects.filter(seller=user, published_at__gte=day_start).count()
        fav_count = Favorite.objects.filter(user=user, listing__deleted_at__isnull=True).count()
        unread_messages = ChatService.get_unread_count(user=user)
        return {
            "active_listings": int(stats["active"] or 0),
            "sold_listings": int(stats["sold"] or 0),
            "expired_listings": int(stats["expired"] or 0),
            "hidden_listings": int(stats["hidden"] or 0),
            "draft_listings": int(stats["draft"] or 0),
            "total_views": int(stats["total_views"] or 0),
            "favorites_count": int(fav_count),
            "unread_messages": int(unread_messages),
            "daily_quota_limit": quota_limit,
            "daily_quota_used": int(quota_used),
        }

    @staticmethod
    def admin_list_users(*, q: str = "", role: str = "", status: str = "", limit: int = 50) -> list[dict]:
        from django.db.models import Count, Q

        from apps.listings.models import Listing

        qs = User.objects.annotate(
            active_listings_count=Count(
                "listings",
                filter=Q(listings__status=Listing.Status.ACTIVE, listings__deleted_at__isnull=True),
            )
        ).order_by("-created_at")

        norm_q = normalize_khmer_text(q or "")[:100]
        if norm_q:
            qs = qs.filter(
                Q(display_name__icontains=norm_q)
                | Q(email__icontains=norm_q)
                | Q(phone_e164__icontains=norm_q)
                | Q(telegram_username__icontains=norm_q)
            )
        if role and role != "all":
            qs = qs.filter(role=role)
        if status and status != "all":
            qs = qs.filter(status=status)

        clamped = max(1, min(int(limit or 50), 100))
        return [
            {
                "id": str(u.id),
                "email": u.email,
                "display_name": u.display_name,
                "avatar_url": u.avatar_url,
                "phone_e164": u.phone_e164,
                "telegram_username": u.telegram_username,
                "role": u.role,
                "status": u.status,
                "is_identity_verified": u.is_identity_verified,
                "is_phone_verified": u.is_phone_verified,
                "is_official_shop": bool(u.is_official_shop),
                "email_verified_at": u.email_verified_at.isoformat() if u.email_verified_at else None,
                "active_listings_count": int(getattr(u, "active_listings_count", 0)),
                "created_at": u.created_at.isoformat(),
            }
            for u in qs[:clamped]
        ]

    @classmethod
    @transaction.atomic
    def admin_verify_user_email(cls, *, actor: User, target_user_id, ip_hash: str = "") -> User:
        target = User.objects.select_for_update().filter(id=target_user_id).first()
        if not target:
            raise NotFoundError("User not found.")
        if not target.email:
            raise ValidationDomainError("User does not have an email address.", code="EMAIL_REQUIRED")
        if not target.email_verified_at:
            target.email_verified_at = timezone.now()
        target.is_verified_contact = True
        target.save(update_fields=["email_verified_at", "is_verified_contact", "updated_at"])
        AuditLogService.record(
            actor=actor,
            action="admin.user_email_verified",
            target_type="user",
            target_id=str(target.id),
            ip_hash=ip_hash,
        )
        return target

    @classmethod
    @transaction.atomic
    def admin_set_user_status(
        cls,
        *,
        actor: User,
        target_user_id,
        action: str,
        reason: str = "",
        ip_hash: str = "",
    ) -> User:
        target = User.objects.select_for_update().filter(id=target_user_id).first()
        if not target:
            raise NotFoundError("User not found.")
        if action == "suspend":
            if target.id == actor.id:
                raise ValidationDomainError("You cannot suspend your own account.", code="CANNOT_SUSPEND_SELF")
            return cls.suspend_user(actor=actor, target_user=target, reason=reason, ip_hash=ip_hash)
        if action == "unsuspend":
            target.status = User.Status.ACTIVE
            target.is_active = True
            target.save(update_fields=["status", "is_active", "updated_at"])
            set_cached_user_state(target)
            AuditLogService.record(
                actor=actor,
                action="user.unsuspended",
                target_type="user",
                target_id=str(target.id),
                reason=reason,
                ip_hash=ip_hash,
            )
            return target
        raise ValidationDomainError("Unsupported status action.", code="INVALID_ACTION")

    @classmethod
    @transaction.atomic
    def admin_set_user_role(
        cls,
        *,
        actor: User,
        target_user_id,
        role: str,
        ip_hash: str = "",
    ) -> User:
        if role not in (User.Role.MEMBER, User.Role.MODERATOR, User.Role.ADMIN):
            raise ValidationDomainError("Invalid role.", code="INVALID_ROLE")
        target = User.objects.select_for_update().filter(id=target_user_id).first()
        if not target:
            raise NotFoundError("User not found.")
        if target.id == actor.id and role != User.Role.ADMIN:
            raise ValidationDomainError("You cannot remove your own admin role.", code="CANNOT_DEMOTE_SELF")
        old_role = target.role
        target.role = role
        target.is_staff = role in (User.Role.MODERATOR, User.Role.ADMIN)
        target.save(update_fields=["role", "is_staff", "updated_at"])
        AuditLogService.record(
            actor=actor,
            action="admin.user_role_changed",
            target_type="user",
            target_id=str(target.id),
            metadata={"old_role": old_role, "new_role": role},
            ip_hash=ip_hash,
        )
        return target
