"""Domain services for AuditLog, BlockedIdentifier, Reports, and Moderator Actions."""

from __future__ import annotations

import hashlib
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.common.adapters import get_admin_alert_adapter
from apps.common.exceptions import ConflictError, ForbiddenError, NotFoundError, RateLimitedError, ValidationDomainError
from apps.common.security import SlidingWindowRateLimiter
from apps.common.value_objects import KhmerPhoneE164, TelegramHandle, normalize_email

from .models import AuditLog, BlockedIdentifier, Report


def _hash_identifier(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _normalize_identifier(identifier_type: str, raw_value: str) -> str:
    if identifier_type == BlockedIdentifier.IdentifierType.PHONE_E164:
        return KhmerPhoneE164.parse(raw_value).value
    if identifier_type == BlockedIdentifier.IdentifierType.TELEGRAM_USERNAME:
        return TelegramHandle.parse(raw_value).username.lower()
    if identifier_type == BlockedIdentifier.IdentifierType.EMAIL_DOMAIN:
        val = raw_value.strip().lower().lstrip("@")
        if not val or "." not in val or " " in val:
            raise ValidationDomainError("Invalid email domain.", code="INVALID_DOMAIN")
        return val
    raise ValidationDomainError("Unsupported identifier_type.", code="INVALID_IDENTIFIER_TYPE")


class AuditLogService:
    """Centralized append-only audit log writer."""

    @staticmethod
    def record(
        *,
        actor=None,
        action: str,
        target_type: str,
        target_id: str,
        reason: str = "",
        metadata: dict | None = None,
        ip_hash: str = "",
    ) -> AuditLog:
        return AuditLog.objects.create(
            actor=actor,
            action=action,
            target_type=target_type,
            target_id=str(target_id),
            reason=reason,
            metadata=metadata or {},
            ip_hash=ip_hash,
        )


class BlocklistService:
    """Enforce and manage blocked scammer identifiers (A-03)."""

    @staticmethod
    def is_blocked(identifier_type: str, normalized_value: str) -> bool:
        value_hash = _hash_identifier(normalized_value)
        now = timezone.now()
        return BlockedIdentifier.objects.filter(
            identifier_type=identifier_type,
            value_hash=value_hash,
        ).filter(Q(expires_at__isnull=True) | Q(expires_at__gt=now)).exists()

    @classmethod
    def assert_not_blocked(
        cls,
        *,
        email: str | None = None,
        phone_e164: str | None = None,
        telegram_username: str | None = None,
    ) -> None:
        if email:
            domain = normalize_email(email).split("@", 1)[1]
            if cls.is_blocked(BlockedIdentifier.IdentifierType.EMAIL_DOMAIN, domain):
                raise ForbiddenError("This email domain is blocked.", code="IDENTIFIER_BLOCKED")
        if phone_e164:
            norm_phone = KhmerPhoneE164.parse(phone_e164).value
            if cls.is_blocked(BlockedIdentifier.IdentifierType.PHONE_E164, norm_phone):
                raise ForbiddenError("This phone number is blocked.", code="IDENTIFIER_BLOCKED")
        if telegram_username:
            norm_tg = TelegramHandle.parse(telegram_username).username.lower()
            if cls.is_blocked(BlockedIdentifier.IdentifierType.TELEGRAM_USERNAME, norm_tg):
                raise ForbiddenError("This Telegram handle is blocked.", code="IDENTIFIER_BLOCKED")

    @classmethod
    @transaction.atomic
    def add_block(
        cls,
        *,
        actor,
        identifier_type: str,
        value: str,
        reason: str = "",
        expires_in_days: int | None = None,
        ip_hash: str = "",
    ) -> BlockedIdentifier:
        norm = _normalize_identifier(identifier_type, value)
        value_hash = _hash_identifier(norm)
        expires_at = timezone.now() + timedelta(days=expires_in_days) if expires_in_days else None
        obj, created = BlockedIdentifier.objects.update_or_create(
            identifier_type=identifier_type,
            value_hash=value_hash,
            defaults={
                "value_normalized": norm,
                "reason": reason,
                "blocked_by": actor,
                "expires_at": expires_at,
            },
        )
        AuditLogService.record(
            actor=actor,
            action="blocklist.added" if created else "blocklist.updated",
            target_type="blocked_identifier",
            target_id=str(obj.id),
            reason=reason,
            metadata={"identifier_type": identifier_type, "value_hash": value_hash},
            ip_hash=ip_hash,
        )
        return obj

    @classmethod
    @transaction.atomic
    def remove_block(cls, *, actor, block_id, ip_hash: str = "") -> None:
        obj = BlockedIdentifier.objects.filter(id=block_id).first()
        if not obj:
            raise NotFoundError("Blocked identifier not found.")
        AuditLogService.record(
            actor=actor,
            action="blocklist.removed",
            target_type="blocked_identifier",
            target_id=str(obj.id),
            metadata={"identifier_type": obj.identifier_type, "value_hash": obj.value_hash},
            ip_hash=ip_hash,
        )
        obj.delete()


class ModerationService:
    """Handle user reports, auto-hide threshold, and moderator actions."""

    @staticmethod
    @transaction.atomic
    def submit_report(
        *,
        reporter,
        listing_id,
        reason: str,
        details: str = "",
        ip_hash: str = "",
    ) -> tuple[Report, bool]:
        from apps.listings.models import Listing
        from apps.listings.services import ListingLifecycleService

        allowed_u, retry_u = SlidingWindowRateLimiter.allow(f"report:user:{reporter.id}", limit=10, window_seconds=3600)
        if not allowed_u:
            raise RateLimitedError(
                "Too many reports submitted. Please try again later.",
                code="REPORT_RATE_LIMITED",
                details={"retry_after": retry_u},
            )
        if ip_hash:
            allowed_ip, retry_ip = SlidingWindowRateLimiter.allow(f"report:ip:{ip_hash}", limit=15, window_seconds=3600)
            if not allowed_ip:
                raise RateLimitedError(
                    "Too many reports from this network. Please try again later.",
                    code="REPORT_RATE_LIMITED",
                    details={"retry_after": retry_ip},
                )

        listing = Listing.objects.select_for_update().filter(id=listing_id).first()
        if not listing:
            raise NotFoundError("Listing not found.")
        if listing.seller_id == reporter.id:
            raise ValidationDomainError("You cannot report your own listing.", code="SELF_REPORT")
        if reason not in Report.Reason.values:
            raise ValidationDomainError("Invalid report reason.", code="INVALID_REPORT_REASON")
        if Report.objects.filter(listing=listing, reporter=reporter).exists():
            raise ConflictError("You have already reported this listing.", code="ALREADY_REPORTED")

        report = Report.objects.create(
            listing=listing,
            reporter=reporter,
            reason=reason,
            details=details.strip()[:1000],
        )
        AuditLogService.record(
            actor=reporter,
            action="report.submitted",
            target_type="listing",
            target_id=str(listing.id),
            reason=reason,
            metadata={"report_id": str(report.id)},
            ip_hash=ip_hash,
        )

        open_reporter_count = (
            Report.objects.filter(listing=listing, status=Report.Status.OPEN)
            .values("reporter_id")
            .distinct()
            .count()
        )
        threshold = int(getattr(settings, "REPORT_AUTO_HIDE_THRESHOLD", 5))
        auto_hidden = False
        if open_reporter_count >= threshold and listing.status == Listing.Status.ACTIVE:
            ListingLifecycleService.hide_by_system(
                listing=listing,
                reason=f"Auto-hidden after {open_reporter_count} unique reports.",
            )
            from apps.promotions.services import BoostService

            BoostService.revoke_active_boosts_for_listing(
                listing_id=listing.id,
                reason=f"Auto-revoked after {open_reporter_count} unique reports.",
                ip_hash=ip_hash,
            )
            auto_hidden = True
            get_admin_alert_adapter().notify(
                "Listing Auto-Hidden",
                f"Listing {listing.short_code} auto-hidden after {open_reporter_count} unique reports.",
                metadata={"listing_id": str(listing.id), "reason": reason},
            )
        return report, auto_hidden

    @staticmethod
    @transaction.atomic
    def perform_listing_action(
        *,
        actor,
        listing_id,
        action: str,
        reason: str = "",
        block_seller_contacts: bool = False,
        ip_hash: str = "",
    ) -> dict:
        from apps.accounts.services import AuthService
        from apps.listings.models import Listing
        from apps.listings.services import ListingLifecycleService

        listing = Listing.all_objects.select_for_update().select_related("seller").filter(id=listing_id).first()
        if not listing:
            raise NotFoundError("Listing not found.")

        now = timezone.now()
        if action == "dismiss_reports":
            updated = Report.objects.filter(listing=listing, status=Report.Status.OPEN).update(
                status=Report.Status.DISMISSED, reviewed_by=actor, reviewed_at=now
            )
            AuditLogService.record(
                actor=actor,
                action="moderation.dismiss_reports",
                target_type="listing",
                target_id=str(listing.id),
                reason=reason,
                metadata={"dismissed_count": updated},
                ip_hash=ip_hash,
            )
        elif action == "restore":
            ListingLifecycleService.restore_by_moderator(listing=listing, actor=actor, reason=reason, ip_hash=ip_hash)
            Report.objects.filter(listing=listing, status=Report.Status.OPEN).update(
                status=Report.Status.REVIEWED, reviewed_by=actor, reviewed_at=now
            )
        elif action == "hide":
            from apps.promotions.services import BoostService

            ListingLifecycleService.hide_by_moderator(listing=listing, actor=actor, reason=reason, ip_hash=ip_hash)
            BoostService.revoke_active_boosts_for_listing(
                listing_id=listing.id, actor=actor, reason=reason or "Hidden by moderator", ip_hash=ip_hash
            )
            Report.objects.filter(listing=listing, status=Report.Status.OPEN).update(
                status=Report.Status.REVIEWED, reviewed_by=actor, reviewed_at=now
            )
        elif action == "remove":
            from apps.promotions.services import BoostService

            ListingLifecycleService.remove_by_moderator(listing=listing, actor=actor, reason=reason, ip_hash=ip_hash)
            BoostService.revoke_active_boosts_for_listing(
                listing_id=listing.id, actor=actor, reason=reason or "Removed by moderator", ip_hash=ip_hash
            )
            Report.objects.filter(listing=listing, status=Report.Status.OPEN).update(
                status=Report.Status.REVIEWED, reviewed_by=actor, reviewed_at=now
            )
        elif action == "suspend_seller":
            from apps.promotions.services import BoostService

            seller = listing.seller
            AuthService.suspend_user(actor=actor, target_user=seller, reason=reason, ip_hash=ip_hash)
            ListingLifecycleService.remove_by_moderator(listing=listing, actor=actor, reason=reason, ip_hash=ip_hash)
            BoostService.revoke_active_boosts_for_listing(
                listing_id=listing.id, actor=actor, reason=reason or "Seller suspended", ip_hash=ip_hash
            )
            if block_seller_contacts:
                if seller.phone_e164:
                    BlocklistService.add_block(
                        actor=actor,
                        identifier_type=BlockedIdentifier.IdentifierType.PHONE_E164,
                        value=seller.phone_e164,
                        reason=reason or "Suspended seller phone",
                        ip_hash=ip_hash,
                    )
                if seller.telegram_username:
                    BlocklistService.add_block(
                        actor=actor,
                        identifier_type=BlockedIdentifier.IdentifierType.TELEGRAM_USERNAME,
                        value=seller.telegram_username,
                        reason=reason or "Suspended seller Telegram",
                        ip_hash=ip_hash,
                    )
            Report.objects.filter(listing=listing, status=Report.Status.OPEN).update(
                status=Report.Status.REVIEWED, reviewed_by=actor, reviewed_at=now
            )
        else:
            raise ValidationDomainError("Unsupported moderation action.", code="INVALID_ACTION")

        listing.refresh_from_db()
        return {"listing_id": str(listing.id), "status": listing.status, "action": action}
