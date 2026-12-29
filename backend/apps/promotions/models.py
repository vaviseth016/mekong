"""Promotions & BoostOrder models for KHQR manual slip approval (Wave 2A)."""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.models import UUIDv7TimestampedModel


class BoostOrder(UUIDv7TimestampedModel):
    """Seller boost / featured ad order verified via KHQR payment slip."""

    class PackageType(models.TextChoices):
        TOP_BUMP = "top_bump", "Top Bump ($0.50)"
        CATEGORY_FEATURED = "category_featured", "Category Featured ($2.00 / 7d)"
        HOME_FEATURED = "home_featured", "Home + Category Featured ($5.00 / 7d)"

    class Status(models.TextChoices):
        PENDING = "pending", "Pending Review"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"
        EXPIRED = "expired", "Expired"
        REVOKED = "revoked", "Revoked (Moderation)"

    listing = models.ForeignKey(
        "listings.Listing",
        on_delete=models.CASCADE,
        related_name="boost_orders",
    )
    seller = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="boost_orders",
    )
    package_type = models.CharField(max_length=32, choices=PackageType.choices)
    amount_usd = models.DecimalField(max_digits=8, decimal_places=2)
    reference_code = models.CharField(max_length=16, unique=True)
    slip_storage_key = models.CharField(max_length=255)
    slip_sha256 = models.CharField(max_length=64, db_index=True)

    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    starts_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True, db_index=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="reviewed_boost_orders",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True, default="")

    class Meta:
        db_table = "boost_orders"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status", "-created_at"], name="idx_boost_status_created"),
            models.Index(fields=["seller", "-created_at"], name="idx_boost_seller_created"),
        ]

    def __str__(self) -> str:
        return f"{self.reference_code} ({self.package_type} - {self.status})"
