"""Core marketplace models: Category, Location, Listing (3NF + JSONB + UUIDv7), Favorite."""

from __future__ import annotations

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.common.models import SoftDeletableModel, UUIDv7TimestampedModel
from apps.common.text import generate_short_code


class Category(UUIDv7TimestampedModel):
    """Self-referencing category tree with JSONB attribute_schema."""

    parent = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="children",
    )
    slug = models.SlugField(max_length=80, unique=True)
    name_km = models.CharField(max_length=120)
    name_en = models.CharField(max_length=120)
    icon = models.CharField(max_length=64, blank=True, default="grid")
    sort_order = models.PositiveSmallIntegerField(default=0)
    attribute_schema = models.JSONField(default=dict, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = "categories"
        ordering = ["sort_order", "name_en"]
        verbose_name_plural = "categories"

    def __str__(self) -> str:
        return f"{self.name_en} ({self.name_km})"


class Location(UUIDv7TimestampedModel):
    """Cambodia 3-level location hierarchy (25 Provinces -> Districts/Khans -> Communes)."""

    class Level(models.TextChoices):
        PROVINCE = "province", "Province / Capital"
        DISTRICT = "district", "District / Khan"
        COMMUNE = "commune", "Commune / Sangkat"

    parent = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="children",
    )
    level = models.CharField(max_length=16, choices=Level.choices, db_index=True)
    slug = models.SlugField(max_length=100, unique=True)
    name_km = models.CharField(max_length=120)
    name_en = models.CharField(max_length=120)
    sort_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        db_table = "locations"
        ordering = ["sort_order", "name_en"]

    def __str__(self) -> str:
        return f"{self.name_en} ({self.name_km})"


class Listing(SoftDeletableModel, UUIDv7TimestampedModel):
    """C2C classified listing with server-computed price_normalized_usd and search_text."""

    class Currency(models.TextChoices):
        USD = "USD", "USD"
        KHR = "KHR", "KHR"

    class PriceType(models.TextChoices):
        FIXED = "fixed", "Fixed"
        NEGOTIABLE = "negotiable", "Negotiable"
        FREE = "free", "Free"

    class Condition(models.TextChoices):
        NEW = "new", "New"
        LIKE_NEW = "like_new", "Like New"
        USED = "used", "Used"
        REFURBISHED = "refurbished", "Refurbished"
        FOR_PARTS = "for_parts", "For Parts"

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        ACTIVE = "active", "Active"
        SOLD = "sold", "Sold"
        EXPIRED = "expired", "Expired"
        HIDDEN = "hidden", "Hidden"
        REMOVED = "removed", "Removed"

    short_code = models.CharField(max_length=16, unique=True, default=generate_short_code, editable=False)
    seller = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="listings")
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="listings")
    location = models.ForeignKey(Location, on_delete=models.PROTECT, related_name="listings")

    title = models.CharField(max_length=140)
    normalized_title = models.CharField(max_length=140, db_index=True)
    slug = models.CharField(max_length=120)
    description = models.TextField(max_length=4000)
    search_text = models.TextField(blank=True, default="")

    price_amount = models.DecimalField(max_digits=14, decimal_places=2)
    currency = models.CharField(max_length=3, choices=Currency.choices, default=Currency.USD)
    price_normalized_usd = models.DecimalField(max_digits=12, decimal_places=2, db_index=True)
    original_price_amount = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    discount_percent = models.PositiveSmallIntegerField(default=0, db_index=True)
    price_dropped_at = models.DateTimeField(null=True, blank=True)
    price_type = models.CharField(max_length=16, choices=PriceType.choices, default=PriceType.FIXED)
    condition = models.CharField(max_length=16, choices=Condition.choices, default=Condition.USED)

    allow_phone = models.BooleanField(default=True)
    allow_telegram = models.BooleanField(default=True)
    attributes = models.JSONField(default=dict, blank=True)

    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT, db_index=True)
    view_count = models.PositiveIntegerField(default=0)
    contact_reveal_count = models.PositiveIntegerField(default=0)

    featured_tier = models.CharField(max_length=16, blank=True, default="", db_index=True)
    featured_until = models.DateTimeField(null=True, blank=True, db_index=True)
    expiry_reminded_at = models.DateTimeField(null=True, blank=True)

    expires_at = models.DateTimeField(null=True, blank=True, db_index=True)
    published_at = models.DateTimeField(null=True, blank=True, db_index=True)
    sold_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "listings"
        ordering = ["-published_at", "-id"]
        indexes = [
            models.Index(
                fields=["status", "-published_at", "-id"],
                name="idx_listings_feed_cursor",
                condition=Q(status="active", deleted_at__isnull=True),
            ),
            models.Index(
                fields=["status", "category", "location", "price_normalized_usd", "-id"],
                name="idx_listings_price_filter",
                condition=Q(status="active", deleted_at__isnull=True),
            ),
            models.Index(
                fields=["featured_tier", "-featured_until", "-published_at", "-id"],
                name="idx_listings_featured_feed",
                condition=Q(status="active", deleted_at__isnull=True, featured_until__isnull=False),
            ),
            models.Index(fields=["seller", "status", "-created_at"], name="idx_listings_seller_dash"),
            models.Index(fields=["seller", "normalized_title", "category"], name="idx_listings_dedupe"),
        ]

    @property
    def canonical_path(self) -> str:
        return f"/l/{self.slug}-{self.short_code}"

    def __str__(self) -> str:
        return f"{self.title} ({self.short_code})"


class Favorite(UUIDv7TimestampedModel):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="favorites")
    listing = models.ForeignKey(Listing, on_delete=models.CASCADE, related_name="favorited_by")

    class Meta:
        db_table = "favorites"
        constraints = [
            models.UniqueConstraint(fields=["user", "listing"], name="uniq_favorite_user_listing"),
        ]


class SavedSearch(UUIDv7TimestampedModel):
    """Saved filter query for hourly Telegram alerts (capped 5 / 15 verified phone)."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="saved_searches")
    name = models.CharField(max_length=120)
    query_params = models.JSONField(default=dict, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    last_notified_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "saved_searches"
        ordering = ["-created_at"]
