"""Abstract base models with native Python 3.14 UUIDv7 PKs and soft deletion."""

from __future__ import annotations

import os
import time
import uuid

from django.db import models
from django.utils import timezone


def generate_uuid7() -> uuid.UUID:
    """Return a time-ordered RFC 9562 UUIDv7 using Python 3.14 stdlib when available."""
    if hasattr(uuid, "uuid7"):
        return uuid.uuid7()  # type: ignore[attr-defined]
    # Pure-Python RFC 9562 fallback for older runtimes
    unix_ts_ms = int(time.time() * 1000) & ((1 << 48) - 1)
    rand_a = int.from_bytes(os.urandom(2), "big") & 0x0FFF
    rand_b = int.from_bytes(os.urandom(8), "big") & ((1 << 62) - 1)
    value = (unix_ts_ms << 80) | (0x7 << 76) | (rand_a << 64) | (0b10 << 62) | rand_b
    return uuid.UUID(int=value)


class UUIDv7TimestampedModel(models.Model):
    """Abstract model with sequential UUIDv7 primary key and UTC timestamps."""

    id = models.UUIDField(primary_key=True, default=generate_uuid7, editable=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class ActiveQuerySet(models.QuerySet):
    """QuerySet excluding soft-deleted rows by default."""

    def active(self):
        return self.filter(deleted_at__isnull=True)

    def soft_delete(self) -> int:
        return self.update(deleted_at=timezone.now())


class ActiveManager(models.Manager.from_queryset(ActiveQuerySet)):  # type: ignore[misc]
    """Default manager returning only rows where deleted_at IS NULL."""

    def get_queryset(self):
        return super().get_queryset().filter(deleted_at__isnull=True)


class SoftDeletableModel(models.Model):
    """Mixin adding soft deletion via deleted_at with default ActiveManager."""

    deleted_at = models.DateTimeField(null=True, blank=True, db_index=True)

    objects = ActiveManager()
    all_objects = models.Manager()

    class Meta:
        abstract = True

    def soft_delete(self) -> None:
        self.deleted_at = timezone.now()
        self.save(update_fields=["deleted_at"])
