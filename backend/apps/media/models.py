"""Media models: staged/attached ListingImage with SHA-256 and 64-bit perceptual dHash."""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.models import UUIDv7TimestampedModel


class ListingImage(UUIDv7TimestampedModel):
    """Sanitized WebP listing image supporting staged upload lifecycle (A-04, A-07)."""

    class Status(models.TextChoices):
        STAGED = "staged", "Staged"
        ATTACHED = "attached", "Attached"

    uploader = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="uploaded_images",
    )
    listing = models.ForeignKey(
        "listings.Listing",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="images",
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.STAGED, db_index=True)
    storage_key_display = models.CharField(max_length=255)
    storage_key_thumb = models.CharField(max_length=255)
    sha256_hash = models.CharField(max_length=64, db_index=True)
    dhash = models.CharField(max_length=16, db_index=True)
    width = models.PositiveIntegerField()
    height = models.PositiveIntegerField()
    size_bytes = models.PositiveIntegerField()
    sort_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        db_table = "listing_images"
        ordering = ["sort_order", "created_at"]
        indexes = [
            models.Index(fields=["status", "created_at"]),
            models.Index(fields=["listing", "sort_order"]),
        ]
