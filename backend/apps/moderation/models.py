"""Moderation models: strictly append-only AuditLog, BlockedIdentifier, and Report."""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.models import UUIDv7TimestampedModel


class AppendOnlyQuerySet(models.QuerySet):
    def update(self, **kwargs):  # type: ignore[override]
        raise PermissionError("AuditLog is append-only and cannot be updated.")

    def delete(self):  # type: ignore[override]
        raise PermissionError("AuditLog is append-only and cannot be deleted.")


class AppendOnlyManager(models.Manager.from_queryset(AppendOnlyQuerySet)):  # type: ignore[misc]
    pass


class AuditLog(UUIDv7TimestampedModel):
    """Immutable append-only audit log for security, moderation, and lifecycle events."""

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="audit_logs",
    )
    action = models.CharField(max_length=100, db_index=True)
    target_type = models.CharField(max_length=64, db_index=True)
    target_id = models.CharField(max_length=64, db_index=True)
    reason = models.TextField(blank=True, default="")
    metadata = models.JSONField(default=dict, blank=True)
    ip_hash = models.CharField(max_length=64, blank=True, default="")

    objects = AppendOnlyManager()

    class Meta:
        db_table = "audit_logs"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["target_type", "target_id", "-created_at"]),
            models.Index(fields=["action", "-created_at"]),
        ]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise PermissionError("AuditLog entries are immutable and cannot be modified.")
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise PermissionError("AuditLog entries are immutable and cannot be deleted.")


class BlockedIdentifier(UUIDv7TimestampedModel):
    """Blocked phone numbers, Telegram handles, or email domains to stop scammer reuse (A-03)."""

    class IdentifierType(models.TextChoices):
        PHONE_E164 = "phone_e164", "Phone (E.164)"
        TELEGRAM_USERNAME = "telegram_username", "Telegram Username"
        EMAIL_DOMAIN = "email_domain", "Email Domain"

    identifier_type = models.CharField(max_length=32, choices=IdentifierType.choices)
    value_normalized = models.CharField(max_length=255)
    value_hash = models.CharField(max_length=64, db_index=True)
    reason = models.TextField(blank=True, default="")
    blocked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="created_blocks",
    )
    expires_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "blocked_identifiers"
        constraints = [
            models.UniqueConstraint(
                fields=["identifier_type", "value_hash"],
                name="uniq_blocked_identifier_type_hash",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.identifier_type}: {self.value_normalized}"


class Report(UUIDv7TimestampedModel):
    """User report flagging a listing for scam, spam, fake price, or prohibited content."""

    class Reason(models.TextChoices):
        SCAM = "scam", "Scam"
        FAKE_PRICE = "fake_price", "Fake Price"
        ALREADY_SOLD = "already_sold", "Already Sold"
        DUPLICATE_SPAM = "duplicate_spam", "Duplicate / Spam"
        PROHIBITED_ITEM = "prohibited_item", "Prohibited Item"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        REVIEWED = "reviewed", "Reviewed"
        DISMISSED = "dismissed", "Dismissed"

    listing = models.ForeignKey(
        "listings.Listing",
        on_delete=models.CASCADE,
        related_name="reports",
    )
    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="submitted_reports",
    )
    reason = models.CharField(max_length=32, choices=Reason.choices)
    details = models.TextField(blank=True, default="")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.OPEN, db_index=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="reviewed_reports",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "reports"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["listing", "reporter"], name="uniq_report_listing_reporter"),
        ]
