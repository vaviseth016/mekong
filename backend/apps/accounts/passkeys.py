"""W3C WebAuthn / Passkey (FIDO2) service for passwordless login & device management."""

from __future__ import annotations

import json
import secrets
from uuid import UUID

from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone
from webauthn import (
    base64url_to_bytes,
    generate_authentication_options,
    generate_registration_options,
    options_to_json,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers import bytes_to_base64url
from webauthn.helpers.exceptions import (
    InvalidAuthenticationResponse,
    InvalidRegistrationResponse,
    WebAuthnException,
)
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    AuthenticatorTransport,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from apps.common.exceptions import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    RateLimitedError,
    UnauthorizedError,
    ValidationDomainError,
)
from apps.common.security import SlidingWindowRateLimiter, hash_ip
from apps.common.text import normalize_khmer_text
from apps.common.value_objects import normalize_email
from apps.moderation.services import AuditLogService, BlocklistService

from .models import PasskeyCredential, User
from .services import AuthService

_REG_CACHE_PREFIX = "webauthn:reg:"
_AUTH_CACHE_PREFIX = "webauthn:auth:"


def _parse_transports(raw: object) -> list[AuthenticatorTransport]:
    if not isinstance(raw, list):
        return []
    out: list[AuthenticatorTransport] = []
    for item in raw:
        try:
            out.append(AuthenticatorTransport(str(item)))
        except ValueError:
            continue
    return out


class PasskeyService:
    """Self-hosted WebAuthn/FIDO2 Passkey registration, listing, deletion, and login."""

    @staticmethod
    def serialize(cred: PasskeyCredential) -> dict:
        return {
            "id": str(cred.id),
            "device_name": cred.device_name,
            "backed_up": cred.backed_up,
            "transports": list(cred.transports or []),
            "created_at": cred.created_at.isoformat(),
            "last_used_at": cred.last_used_at.isoformat() if cred.last_used_at else None,
        }

    @classmethod
    def list_passkeys(cls, user: User) -> list[dict]:
        qs = PasskeyCredential.objects.filter(user=user).order_by("-created_at")
        return [cls.serialize(cred) for cred in qs]

    @staticmethod
    def _rp_config() -> tuple[str, str, list[str], int]:
        rp_id = getattr(settings, "WEBAUTHN_RP_ID", "localhost")
        rp_name = getattr(settings, "WEBAUTHN_RP_NAME", "Mekong (មេគង្គ)")
        expected_origins = list(
            getattr(settings, "WEBAUTHN_EXPECTED_ORIGINS", ["http://localhost:3000"])
        )
        ttl = int(getattr(settings, "WEBAUTHN_CHALLENGE_TTL_SECONDS", 300))
        return rp_id, rp_name, expected_origins, ttl

    @classmethod
    def begin_registration(cls, user: User) -> dict:
        rp_id, rp_name, _, ttl = cls._rp_config()
        existing = list(PasskeyCredential.objects.filter(user=user))
        exclude_creds = [
            PublicKeyCredentialDescriptor(
                id=base64url_to_bytes(c.credential_id),
                transports=_parse_transports(c.transports) or None,
            )
            for c in existing
        ]
        user_name = user.email or user.telegram_username or str(user.id)
        options = generate_registration_options(
            rp_id=rp_id,
            rp_name=rp_name,
            user_id=user.id.bytes,
            user_name=user_name,
            user_display_name=user.display_name or user_name,
            exclude_credentials=exclude_creds,
            authenticator_selection=AuthenticatorSelectionCriteria(
                resident_key=ResidentKeyRequirement.REQUIRED,
                user_verification=UserVerificationRequirement.PREFERRED,
            ),
        )
        challenge_id = secrets.token_urlsafe(24)
        cache.set(
            f"{_REG_CACHE_PREFIX}{challenge_id}",
            {
                "challenge": bytes_to_base64url(options.challenge),
                "user_id": str(user.id),
            },
            timeout=ttl,
        )
        return {
            "challenge_id": challenge_id,
            "options": json.loads(options_to_json(options)),
        }

    @classmethod
    @transaction.atomic
    def complete_registration(
        cls,
        *,
        user: User,
        challenge_id: str,
        credential: dict,
        device_name: str = "",
        ip_hash: str = "",
    ) -> PasskeyCredential:
        cache_key = f"{_REG_CACHE_PREFIX}{challenge_id}"
        cached = cache.get(cache_key)
        cache.delete(cache_key)
        if not cached or str(cached.get("user_id")) != str(user.id):
            raise ValidationDomainError(
                "Invalid or expired passkey registration challenge.",
                code="INVALID_CHALLENGE",
            )

        rp_id, _, expected_origins, _ = cls._rp_config()
        try:
            verified = verify_registration_response(
                credential=credential,
                expected_challenge=base64url_to_bytes(str(cached["challenge"])),
                expected_rp_id=rp_id,
                expected_origin=expected_origins,
                require_user_verification=False,
            )
        except (InvalidRegistrationResponse, WebAuthnException, ValueError, TypeError) as exc:
            raise ValidationDomainError(
                f"Passkey registration verification failed: {exc}",
                code="INVALID_PASSKEY",
            ) from exc

        cred_id_b64 = bytes_to_base64url(verified.credential_id)
        if PasskeyCredential.objects.filter(credential_id=cred_id_b64).exists():
            raise ConflictError(
                "This passkey is already registered.",
                code="PASSKEY_EXISTS",
            )

        resp_obj = credential.get("response") if isinstance(credential, dict) else {}
        transports = resp_obj.get("transports") if isinstance(resp_obj, dict) else []
        if not isinstance(transports, list):
            transports = []
        clean_name = normalize_khmer_text(device_name)[:80] or "Passkey"

        obj = PasskeyCredential.objects.create(
            user=user,
            credential_id=cred_id_b64,
            public_key=verified.credential_public_key,
            sign_count=int(verified.sign_count or 0),
            transports=[str(t) for t in transports[:10]],
            aaguid=str(verified.aaguid or "")[:64],
            device_name=clean_name,
            backed_up=bool(verified.credential_backed_up),
        )
        AuditLogService.record(
            actor=user,
            action="auth.passkey_registered",
            target_type="passkey",
            target_id=str(obj.id),
            metadata={"device_name": obj.device_name, "backed_up": obj.backed_up},
            ip_hash=ip_hash,
        )
        return obj

    @classmethod
    @transaction.atomic
    def delete_passkey(cls, *, user: User, passkey_id: UUID, ip_hash: str = "") -> None:
        cred = PasskeyCredential.objects.select_for_update().filter(id=passkey_id, user=user).first()
        if not cred:
            raise NotFoundError("Passkey not found.")
        if not user.has_usable_password() and not user.telegram_id and user.passkeys.count() <= 1:
            raise ValidationDomainError(
                "Cannot delete your only sign-in method.",
                code="LAST_AUTH_METHOD",
            )
        cred_id_str = str(cred.id)
        cred_name = cred.device_name
        cred.delete()
        AuditLogService.record(
            actor=user,
            action="auth.passkey_deleted",
            target_type="passkey",
            target_id=cred_id_str,
            metadata={"device_name": cred_name},
            ip_hash=ip_hash,
        )

    @classmethod
    def begin_authentication(cls, *, email: str | None = None, client_ip: str = "127.0.0.1") -> dict:
        ip_key = f"passkey_opts:{hash_ip(client_ip)}"
        allowed, _ = SlidingWindowRateLimiter.allow(ip_key, limit=20, window_seconds=300)
        if not allowed:
            raise RateLimitedError("Too many passkey requests. Please wait.", code="PASSKEY_RATE_LIMITED")

        rp_id, _, _, ttl = cls._rp_config()
        allow_creds: list[PublicKeyCredentialDescriptor] = []
        if email and email.strip():
            try:
                norm_email = normalize_email(email)
            except ValidationDomainError:
                norm_email = ""
            if norm_email:
                user = User.objects.filter(email=norm_email, status=User.Status.ACTIVE).first()
                if user:
                    allow_creds = [
                        PublicKeyCredentialDescriptor(
                            id=base64url_to_bytes(c.credential_id),
                            transports=_parse_transports(c.transports) or None,
                        )
                        for c in PasskeyCredential.objects.filter(user=user)
                    ]

        options = generate_authentication_options(
            rp_id=rp_id,
            allow_credentials=allow_creds or None,
            user_verification=UserVerificationRequirement.PREFERRED,
        )
        challenge_id = secrets.token_urlsafe(24)
        cache.set(
            f"{_AUTH_CACHE_PREFIX}{challenge_id}",
            {"challenge": bytes_to_base64url(options.challenge)},
            timeout=ttl,
        )
        return {
            "challenge_id": challenge_id,
            "options": json.loads(options_to_json(options)),
        }

    @classmethod
    @transaction.atomic
    def complete_authentication(
        cls,
        *,
        challenge_id: str,
        credential: dict,
        client_ip: str = "127.0.0.1",
        ip_hash: str = "",
    ) -> dict:
        ip_key = f"passkey_verify:{hash_ip(client_ip)}"
        allowed, _ = SlidingWindowRateLimiter.allow(ip_key, limit=20, window_seconds=300)
        if not allowed:
            raise RateLimitedError("Too many passkey login attempts. Please wait.", code="PASSKEY_RATE_LIMITED")

        cache_key = f"{_AUTH_CACHE_PREFIX}{challenge_id}"
        cached = cache.get(cache_key)
        cache.delete(cache_key)
        if not cached or not cached.get("challenge"):
            raise UnauthorizedError(
                "Invalid or expired passkey challenge.",
                code="INVALID_CHALLENGE",
            )

        cred_id = ""
        if isinstance(credential, dict):
            cred_id = str(credential.get("id") or credential.get("rawId") or "")
        if not cred_id:
            raise UnauthorizedError("Missing passkey credential ID.", code="INVALID_PASSKEY_ASSERTION")

        cred = (
            PasskeyCredential.objects.select_for_update()
            .select_related("user")
            .filter(credential_id=cred_id)
            .first()
        )
        if not cred:
            raise UnauthorizedError("Passkey not recognized.", code="PASSKEY_NOT_FOUND")

        user = cred.user
        if user.status != User.Status.ACTIVE or not user.is_active:
            raise ForbiddenError("Account is suspended or inactive.", code="ACCOUNT_SUSPENDED")

        BlocklistService.assert_not_blocked(
            email=user.email,
            phone_e164=user.phone_e164,
            telegram_username=user.telegram_username,
        )

        rp_id, _, expected_origins, _ = cls._rp_config()
        try:
            verified = verify_authentication_response(
                credential=credential,
                expected_challenge=base64url_to_bytes(str(cached["challenge"])),
                expected_rp_id=rp_id,
                expected_origin=expected_origins,
                credential_public_key=bytes(cred.public_key),
                credential_current_sign_count=int(cred.sign_count or 0),
                require_user_verification=False,
            )
        except (InvalidAuthenticationResponse, WebAuthnException, ValueError, TypeError) as exc:
            raise UnauthorizedError(
                f"Passkey verification failed: {exc}",
                code="INVALID_PASSKEY_ASSERTION",
            ) from exc

        cred.sign_count = int(verified.new_sign_count or 0)
        cred.last_used_at = timezone.now()
        cred.save(update_fields=["sign_count", "last_used_at", "updated_at"])

        AuditLogService.record(
            actor=user,
            action="auth.passkey_login",
            target_type="user",
            target_id=str(user.id),
            metadata={"passkey_id": str(cred.id), "device_name": cred.device_name},
            ip_hash=ip_hash,
        )
        return AuthService.issue_session(user)
