"""Boost & KHQR slip verification service with sha256 anti-fraud dedupe."""

from __future__ import annotations

import hashlib
import io
import secrets
from datetime import timedelta
from decimal import Decimal
from uuid import UUID, uuid4

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from PIL import Image, ImageOps, UnidentifiedImageError

from apps.accounts.telegram_bot import TelegramBotNotifier
from apps.common.adapters import get_admin_alert_adapter
from apps.common.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationDomainError
from apps.listings.models import Listing
from apps.media.storage import LocalDiskStorageAdapter, get_storage_adapter
from apps.moderation.services import AuditLogService

from .models import BoostOrder

BOOST_PACKAGES: dict[str, dict] = {
    BoostOrder.PackageType.TOP_BUMP: {
        "code": BoostOrder.PackageType.TOP_BUMP,
        "name_km": "រុញឡើងកំពូល Feed",
        "name_en": "Top Bump",
        "price_usd": Decimal("0.50"),
        "duration_days": 0,
        "description_km": "ជំរុញទំនិញឡើងកំពូលបញ្ជីថ្មីបំផុត 1 ដងភ្លាមៗ",
        "description_en": "One-time bump to the top of the newest listings feed.",
    },
    BoostOrder.PackageType.CATEGORY_FEATURED: {
        "code": BoostOrder.PackageType.CATEGORY_FEATURED,
        "name_km": "ពិសេសក្នុងប្រភេទ (7 ថ្ងៃ)",
        "name_en": "Category Featured (7 days)",
        "price_usd": Decimal("2.00"),
        "duration_days": 7,
        "description_km": "ដាក់ស្លាកពិសេស និងឈរនៅជួរលើក្នុងទំព័រប្រភេទរយៈពេល 7 ថ្ងៃ",
        "description_en": "Featured badge and top placement inside its category for 7 days.",
    },
    BoostOrder.PackageType.HOME_FEATURED: {
        "code": BoostOrder.PackageType.HOME_FEATURED,
        "name_km": "ពិសេសលើទំព័រដើម + ប្រភេទ (7 ថ្ងៃ)",
        "name_en": "Home + Category Featured (7 days)",
        "price_usd": Decimal("5.00"),
        "duration_days": 7,
        "description_km": "បង្ហាញជួរលើទាំងទំព័រដើម (កម្រិត <=20%) និងប្រភេទរយៈពេល 7 ថ្ងៃ",
        "description_en": "Top placement on Home (capped <=20%) and category feeds for 7 days.",
    },
}

_REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _generate_reference_code() -> str:
    for _ in range(10):
        code = "MK-" + "".join(secrets.choice(_REF_ALPHABET) for _ in range(6))
        if not BoostOrder.objects.filter(reference_code=code).exists():
            return code
    return "MK-" + uuid4().hex[:6].upper()


def _sanitize_slip_to_webp(raw_bytes: bytes) -> bytes:
    max_bytes = int(getattr(settings, "MAX_UPLOAD_BYTES", 5 * 1024 * 1024))
    if not raw_bytes or len(raw_bytes) > max_bytes:
        raise ValidationDomainError("Payment slip must be between 1 byte and 5 MB.", code="INVALID_SLIP_SIZE")
    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            if img.width > 4096 or img.height > 4096:
                raise ValidationDomainError("Slip image dimensions exceed 4096x4096.", code="SLIP_TOO_LARGE")
            oriented = ImageOps.exif_transpose(img).convert("RGB")
            oriented.thumbnail((1280, 1280), Image.Resampling.LANCZOS)
            buf = io.BytesIO()
            oriented.save(buf, format="WEBP", quality=85, method=4)
            return buf.getvalue()
    except (UnidentifiedImageError, OSError) as exc:
        raise ValidationDomainError("Uploaded payment slip is not a valid image.", code="INVALID_SLIP_IMAGE") from exc


def serialize_boost_order(order: BoostOrder, *, include_listing: bool = True) -> dict:
    data = {
        "id": str(order.id),
        "listing_id": str(order.listing_id),
        "seller_id": str(order.seller_id),
        "seller_name": order.seller.display_name,
        "package_type": order.package_type,
        "amount_usd": str(order.amount_usd),
        "reference_code": order.reference_code,
        "status": order.status,
        "starts_at": order.starts_at.isoformat() if order.starts_at else None,
        "expires_at": order.expires_at.isoformat() if order.expires_at else None,
        "reviewed_at": order.reviewed_at.isoformat() if order.reviewed_at else None,
        "rejection_reason": order.rejection_reason,
        "created_at": order.created_at.isoformat(),
    }
    if include_listing:
        data["listing_title"] = order.listing.title
        data["listing_canonical_path"] = order.listing.canonical_path
    return data


class BoostService:
    @staticmethod
    def list_packages() -> dict:
        items = [
            {
                **pkg,
                "price_usd": str(pkg["price_usd"]),
            }
            for pkg in BOOST_PACKAGES.values()
        ]
        return {
            "items": items,
            "khqr": {
                "merchant_name": getattr(settings, "KHQR_MERCHANT_NAME", "Mekong Marketplace"),
                "account_hint": getattr(settings, "KHQR_ACCOUNT_HINT", "ABA / Bakong KHQR"),
                "image_url": getattr(settings, "KHQR_IMAGE_URL", ""),
            },
        }

    @classmethod
    @transaction.atomic
    def create_order(
        cls,
        *,
        seller,
        listing_id: UUID,
        package_type: str,
        slip_bytes: bytes,
        ip_hash: str = "",
    ) -> BoostOrder:
        pkg = BOOST_PACKAGES.get(package_type)
        if not pkg:
            raise ValidationDomainError("Invalid boost package.", code="INVALID_PACKAGE")

        listing = Listing.objects.filter(id=listing_id).first()
        if not listing:
            raise NotFoundError("Listing not found.")
        if listing.seller_id != seller.id:
            raise ForbiddenError("You can only boost your own listing.")
        if listing.status != Listing.Status.ACTIVE:
            raise ValidationDomainError("Only active listings can be boosted.", code="LISTING_NOT_ACTIVE")

        slip_sha256 = hashlib.sha256(slip_bytes).hexdigest()
        duplicate = BoostOrder.objects.filter(
            slip_sha256=slip_sha256,
            status__in=[BoostOrder.Status.PENDING, BoostOrder.Status.APPROVED],
        ).exists()
        if duplicate:
            raise ConflictError(
                "This payment slip has already been submitted.",
                code="DUPLICATE_PAYMENT_SLIP",
            )

        webp_bytes = _sanitize_slip_to_webp(slip_bytes)
        storage_key = f"boost_slips/{uuid4().hex}.webp"
        get_storage_adapter().put(storage_key, webp_bytes, content_type="image/webp")

        order = BoostOrder.objects.create(
            listing=listing,
            seller=seller,
            package_type=package_type,
            amount_usd=pkg["price_usd"],
            reference_code=_generate_reference_code(),
            slip_storage_key=storage_key,
            slip_sha256=slip_sha256,
            status=BoostOrder.Status.PENDING,
        )
        AuditLogService.record(
            actor=seller,
            action="boost.order_created",
            target_type="boost_order",
            target_id=str(order.id),
            metadata={
                "listing_id": str(listing.id),
                "package_type": package_type,
                "reference_code": order.reference_code,
            },
            ip_hash=ip_hash,
        )
        get_admin_alert_adapter().notify(
            "New Boost KHQR Order",
            f"{order.reference_code}: {package_type} (${order.amount_usd}) for {listing.title}",
            metadata={"order_id": str(order.id), "listing_id": str(listing.id)},
        )
        return order

    @classmethod
    @transaction.atomic
    def review_order(
        cls,
        *,
        actor,
        order_id: UUID,
        action: str,
        reason: str = "",
        ip_hash: str = "",
    ) -> BoostOrder:
        order = (
            BoostOrder.objects.select_for_update()
            .select_related("listing", "seller")
            .filter(id=order_id)
            .first()
        )
        if not order:
            raise NotFoundError("Boost order not found.")
        if order.status != BoostOrder.Status.PENDING:
            raise ConflictError("Only pending orders can be reviewed.", code="ORDER_NOT_PENDING")

        now = timezone.now()
        if action == "approve":
            pkg = BOOST_PACKAGES[order.package_type]
            order.status = BoostOrder.Status.APPROVED
            order.starts_at = now
            order.reviewed_by = actor
            order.reviewed_at = now
            listing = Listing.objects.select_for_update().get(id=order.listing_id)

            if order.package_type == BoostOrder.PackageType.TOP_BUMP:
                order.expires_at = now
                listing.published_at = now
                listing.save(update_fields=["published_at", "updated_at"])
            else:
                duration = timedelta(days=int(pkg["duration_days"]))
                new_until = now + duration
                order.expires_at = new_until
                if order.package_type == BoostOrder.PackageType.HOME_FEATURED:
                    listing.featured_tier = "home"
                elif listing.featured_tier != "home" or not (listing.featured_until and listing.featured_until > now):
                    listing.featured_tier = "category"
                if listing.featured_until and listing.featured_until > new_until:
                    pass
                else:
                    listing.featured_until = new_until
                listing.save(update_fields=["featured_tier", "featured_until", "updated_at"])

            order.save()
            from apps.listings.cache import bump_listings_feed_cache

            bump_listings_feed_cache()
            AuditLogService.record(
                actor=actor,
                action="boost.approved",
                target_type="boost_order",
                target_id=str(order.id),
                reason=reason,
                metadata={"reference_code": order.reference_code, "package_type": order.package_type},
                ip_hash=ip_hash,
            )
            TelegramBotNotifier.send_message(
                order.seller.telegram_id,
                f"Boost {order.reference_code} ({pkg['name_en']}) សម្រាប់ \"{order.listing.title}\" ត្រូវបានអនុម័តហើយ!",
            )
        elif action == "reject":
            order.status = BoostOrder.Status.REJECTED
            order.reviewed_by = actor
            order.reviewed_at = now
            order.rejection_reason = reason.strip()[:500]
            order.save()
            AuditLogService.record(
                actor=actor,
                action="boost.rejected",
                target_type="boost_order",
                target_id=str(order.id),
                reason=order.rejection_reason,
                metadata={"reference_code": order.reference_code},
                ip_hash=ip_hash,
            )
            TelegramBotNotifier.send_message(
                order.seller.telegram_id,
                f"Boost {order.reference_code} ត្រូវបានបដិសេធ។ មូលហេតុ៖ {order.rejection_reason or 'Payment slip could not be verified.'}",
            )
        else:
            raise ValidationDomainError("Action must be 'approve' or 'reject'.", code="INVALID_ACTION")

        return order

    @staticmethod
    @transaction.atomic
    def revoke_active_boosts_for_listing(
        *,
        listing_id,
        actor=None,
        reason: str = "Listing hidden or removed by moderation",
        ip_hash: str = "",
    ) -> int:
        count = BoostOrder.objects.filter(
            listing_id=listing_id,
            status__in=[BoostOrder.Status.PENDING, BoostOrder.Status.APPROVED],
        ).update(status=BoostOrder.Status.REVOKED, rejection_reason=reason[:500])

        Listing.all_objects.filter(id=listing_id).update(featured_tier="", featured_until=None)
        from apps.listings.cache import bump_listings_feed_cache

        bump_listings_feed_cache()
        if count > 0:
            AuditLogService.record(
                actor=actor,
                action="boost.revoked_moderation",
                target_type="listing",
                target_id=str(listing_id),
                reason=reason,
                metadata={"revoked_count": count},
                ip_hash=ip_hash,
            )
        return count

    @staticmethod
    @transaction.atomic
    def expire_boosts() -> int:
        now = timezone.now()
        expired_count = BoostOrder.objects.filter(
            status=BoostOrder.Status.APPROVED,
            expires_at__isnull=False,
            expires_at__lte=now,
            package_type__in=[BoostOrder.PackageType.CATEGORY_FEATURED, BoostOrder.PackageType.HOME_FEATURED],
        ).update(status=BoostOrder.Status.EXPIRED)

        stale_listings = Listing.all_objects.filter(
            featured_until__isnull=False,
            featured_until__lte=now,
        )
        for listing in stale_listings:
            active_boost = (
                BoostOrder.objects.filter(
                    listing=listing,
                    status=BoostOrder.Status.APPROVED,
                    expires_at__gt=now,
                    package_type__in=[BoostOrder.PackageType.CATEGORY_FEATURED, BoostOrder.PackageType.HOME_FEATURED],
                )
                .order_by("-expires_at")
                .first()
            )
            if active_boost:
                listing.featured_tier = (
                    "home"
                    if active_boost.package_type == BoostOrder.PackageType.HOME_FEATURED
                    else "category"
                )
                listing.featured_until = active_boost.expires_at
            else:
                listing.featured_tier = ""
                listing.featured_until = None
            listing.save(update_fields=["featured_tier", "featured_until", "updated_at"])

        if expired_count > 0 or stale_listings:
            from apps.listings.cache import bump_listings_feed_cache

            bump_listings_feed_cache()
        return expired_count

    @staticmethod
    def get_slip_response(order_id: UUID):
        from django.http import FileResponse, HttpResponseRedirect

        order = BoostOrder.objects.filter(id=order_id).first()
        if not order:
            raise NotFoundError("Boost order not found.")
        storage = get_storage_adapter()
        if isinstance(storage, LocalDiskStorageAdapter):
            path = storage._safe_path(order.slip_storage_key)
            if not path.exists():
                raise NotFoundError("Payment slip file not found.")
            return FileResponse(open(path, "rb"), content_type="image/webp")
        # Production R2: return presigned URL redirect
        url = storage.client.generate_presigned_url(  # type: ignore[attr-defined]
            "get_object",
            Params={"Bucket": storage.bucket, "Key": order.slip_storage_key},  # type: ignore[attr-defined]
            ExpiresIn=300,
        )
        return HttpResponseRedirect(url)
