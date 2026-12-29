"""Media domain service: staged uploads, ownership enforcement, reorder, delete, cleanup."""

from __future__ import annotations

import uuid
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.common.exceptions import ForbiddenError, NotFoundError, RateLimitedError, ValidationDomainError
from apps.common.security import SlidingWindowRateLimiter

from .models import ListingImage
from .pipeline import dhash_hamming_distance, process_uploaded_image
from .storage import get_storage_adapter


class MediaService:
    @staticmethod
    def serialize(image: ListingImage) -> dict:
        storage = get_storage_adapter()
        return {
            "id": str(image.id),
            "status": image.status,
            "display_url": storage.get_public_url(image.storage_key_display),
            "thumb_url": storage.get_public_url(image.storage_key_thumb),
            "width": image.width,
            "height": image.height,
            "size_bytes": image.size_bytes,
            "sort_order": image.sort_order,
        }

    @classmethod
    def upload_staged_image(cls, *, uploader, raw_bytes: bytes) -> ListingImage:
        allowed, _ = SlidingWindowRateLimiter.allow(f"media_upload:{uploader.id}", limit=20, window_seconds=60)
        if not allowed:
            raise RateLimitedError("Upload rate limit exceeded. Please wait a moment.")

        processed = process_uploaded_image(raw_bytes)
        storage = get_storage_adapter()
        file_uuid = uuid.uuid4().hex
        key_display = f"listings/display/{file_uuid}.webp"
        key_thumb = f"listings/thumb/{file_uuid}.webp"

        storage.put(key_display, processed.display_bytes, content_type="image/webp")
        storage.put(key_thumb, processed.thumb_bytes, content_type="image/webp")

        return ListingImage.objects.create(
            uploader=uploader,
            listing=None,
            status=ListingImage.Status.STAGED,
            storage_key_display=key_display,
            storage_key_thumb=key_thumb,
            sha256_hash=processed.sha256_hash,
            dhash=processed.dhash,
            width=processed.width,
            height=processed.height,
            size_bytes=len(processed.display_bytes),
            sort_order=0,
        )

    @classmethod
    @transaction.atomic
    def attach_staged_images(cls, *, owner, listing, image_ids: list) -> list[ListingImage]:
        max_images = int(getattr(settings, "MAX_IMAGES_PER_LISTING", 8))
        if len(image_ids) > max_images:
            raise ValidationDomainError(f"Maximum {max_images} images per listing.", code="TOO_MANY_IMAGES")
        if not image_ids:
            return []

        deduped_ids = list(dict.fromkeys(str(i) for i in image_ids))
        images = list(
            ListingImage.objects.select_for_update().filter(id__in=deduped_ids)
        )
        found_map = {str(img.id): img for img in images}
        if len(found_map) != len(deduped_ids):
            raise NotFoundError("One or more image_ids were not found.")

        ordered: list[ListingImage] = []
        for idx, img_id in enumerate(deduped_ids):
            img = found_map[img_id]
            if img.uploader_id != owner.id:
                raise ForbiddenError("You do not own one or more selected images.", code="IMAGE_OWNERSHIP_DENIED")
            if img.listing_id is not None and img.listing_id != listing.id:
                raise ValidationDomainError("Image is already attached to another listing.", code="IMAGE_ALREADY_ATTACHED")
            img.listing = listing
            img.status = ListingImage.Status.ATTACHED
            img.sort_order = idx
            img.save(update_fields=["listing", "status", "sort_order", "updated_at"])
            ordered.append(img)
        return ordered

    @classmethod
    def check_duplicate_dhash(cls, *, seller, candidate_images: list[ListingImage], exclude_listing_id=None, max_distance: int = 5) -> None:
        """Reject near-duplicate photos posted by the same seller within 7 days (A-07)."""
        if not candidate_images:
            return
        since = timezone.now() - timedelta(days=7)
        qs = ListingImage.objects.filter(
            uploader=seller,
            status=ListingImage.Status.ATTACHED,
            listing__isnull=False,
            listing__deleted_at__isnull=True,
            created_at__gte=since,
        )
        if exclude_listing_id is not None:
            qs = qs.exclude(listing_id=exclude_listing_id)
        existing_hashes = list(qs.values_list("sha256_hash", "dhash"))
        for cand in candidate_images:
            for ex_sha, ex_dhash in existing_hashes:
                if cand.sha256_hash == ex_sha or dhash_hamming_distance(cand.dhash, ex_dhash) <= max_distance:
                    raise ValidationDomainError(
                        "Duplicate or near-identical image detected on another recent listing.",
                        code="DUPLICATE_IMAGE",
                    )

    @classmethod
    @transaction.atomic
    def reorder_listing_images(cls, *, owner, listing_id, image_ids: list) -> list[ListingImage]:
        from apps.listings.models import Listing

        listing = Listing.objects.filter(id=listing_id).first()
        if not listing:
            raise NotFoundError("Listing not found.")
        if listing.seller_id != owner.id:
            raise ForbiddenError("Only the listing owner can reorder images.")
        existing = {str(img.id): img for img in ListingImage.objects.select_for_update().filter(listing=listing)}
        ordered_ids = [str(i) for i in image_ids]
        if set(ordered_ids) != set(existing.keys()):
            raise ValidationDomainError("image_ids must include all images attached to this listing.")
        result = []
        for idx, img_id in enumerate(ordered_ids):
            img = existing[img_id]
            img.sort_order = idx
            img.save(update_fields=["sort_order", "updated_at"])
            result.append(img)
        return result

    @classmethod
    @transaction.atomic
    def delete_image(cls, *, owner, image_id) -> None:
        img = ListingImage.objects.select_for_update().filter(id=image_id).first()
        if not img:
            raise NotFoundError("Image not found.")
        if img.uploader_id != owner.id and owner.role not in ("moderator", "admin") and not owner.is_superuser:
            raise ForbiddenError("You do not have permission to delete this image.")
        storage = get_storage_adapter()
        storage.delete(img.storage_key_display)
        storage.delete(img.storage_key_thumb)
        img.delete()

    @classmethod
    def cleanup_orphan_staged_images(cls, max_age_hours: int | None = None) -> int:
        hours = max_age_hours if max_age_hours is not None else int(getattr(settings, "ORPHAN_MEDIA_MAX_AGE_HOURS", 24))
        cutoff = timezone.now() - timedelta(hours=hours)
        orphans = list(
            ListingImage.objects.filter(
                status=ListingImage.Status.STAGED,
                listing__isnull=True,
                created_at__lt=cutoff,
            )
        )
        storage = get_storage_adapter()
        count = 0
        for img in orphans:
            storage.delete(img.storage_key_display)
            storage.delete(img.storage_key_thumb)
            img.delete()
            count += 1
        return count
