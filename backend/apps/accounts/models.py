"""Account models: User (UUIDv7, Argon2id, token_version, Telegram ID), RefreshToken, VerificationToken."""

from __future__ import annotations

from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.db import models

from apps.common.models import UUIDv7TimestampedModel, generate_uuid7


class UserManager(BaseUserManager):
    def create_user(self, email: str | None = None, password: str | None = None, **extra_fields):
        if email:
            email = email.strip().lower()
        else:
            email = None
        user = self.model(email=email, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email: str, password: str, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("role", User.Role.ADMIN)
        extra_fields.setdefault("display_name", "Mekong Admin")
        if not extra_fields.get("is_staff") or not extra_fields.get("is_superuser"):
            raise ValueError("Superuser must have is_staff=True and is_superuser=True.")
        return self.create_user(email=email, password=password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin, UUIDv7TimestampedModel):
    """Custom Mekong user supporting verified Email and 1-Tap Telegram Login (G-05)."""

    class Role(models.TextChoices):
        MEMBER = "member", "Member"
        MODERATOR = "moderator", "Moderator"
        ADMIN = "admin", "Super Admin"

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        SUSPENDED = "suspended", "Suspended"
        DELETED = "deleted", "Deleted"

    email = models.EmailField(unique=True, null=True, blank=True)
    telegram_id = models.BigIntegerField(unique=True, null=True, blank=True)
    role = models.CharField(max_length=16, choices=Role.choices, default=Role.MEMBER, db_index=True)
    token_version = models.PositiveIntegerField(default=1)
    email_verified_at = models.DateTimeField(null=True, blank=True)
    tos_accepted_at = models.DateTimeField(null=True, blank=True)

    display_name = models.CharField(max_length=120)
    username = models.CharField(max_length=32, unique=True, null=True, blank=True, db_index=True)
    avatar_url = models.URLField(max_length=500, blank=True, default="")
    phone_e164 = models.CharField(max_length=20, null=True, blank=True, db_index=True)
    phone_verified_at = models.DateTimeField(null=True, blank=True)
    telegram_username = models.CharField(max_length=32, null=True, blank=True, db_index=True)
    default_province_id = models.UUIDField(null=True, blank=True)
    is_verified_contact = models.BooleanField(default=False)
    is_official_shop = models.BooleanField(default=False, db_index=True)

    status = models.CharField(max_length=16, choices=Status.choices, default=Status.ACTIVE, db_index=True)
    is_staff = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: list[str] = []

    class Meta:
        db_table = "users"

    @property
    def is_identity_verified(self) -> bool:
        return bool(self.email_verified_at or self.telegram_id)

    @property
    def is_phone_verified(self) -> bool:
        return bool(self.phone_verified_at and self.phone_e164)

    def save(self, *args, **kwargs):
        if self.email == "":
            self.email = None
        elif self.email:
            self.email = self.email.strip().lower()
        if self.username == "":
            self.username = None
        elif self.username:
            self.username = self.username.strip().lower()
        return super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.display_name or self.email or f"tg:{self.telegram_id}"


class RefreshToken(UUIDv7TimestampedModel):
    """Server-side rotating refresh token family with 10s grace leeway (A-01)."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="refresh_tokens")
    token_hash = models.CharField(max_length=64, unique=True)
    family_id = models.UUIDField(default=generate_uuid7, db_index=True)
    replaced_by = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="replaces",
    )
    expires_at = models.DateTimeField(db_index=True)
    revoked_at = models.DateTimeField(null=True, blank=True, db_index=True)

    class Meta:
        db_table = "refresh_tokens"
        indexes = [
            models.Index(fields=["user", "revoked_at"]),
        ]


class VerificationToken(UUIDv7TimestampedModel):
    """Single-use hashed token for email verification and password reset (A-03)."""

    class Purpose(models.TextChoices):
        VERIFY_EMAIL = "verify_email", "Verify Email"
        RESET_PASSWORD = "reset_password", "Reset Password"

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="verification_tokens")
    purpose = models.CharField(max_length=32, choices=Purpose.choices)
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "verification_tokens"


class TelegramLinkToken(UUIDv7TimestampedModel):
    """Single-use 10-minute deep-link token connecting a Mekong user to the Telegram Bot."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="telegram_link_tokens")
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField(db_index=True)
    used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "telegram_link_tokens"


class PasskeyCredential(UUIDv7TimestampedModel):
    """Stored W3C WebAuthn / FIDO2 public-key credential for passwordless Passkey login."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="passkeys")
    credential_id = models.CharField(max_length=512, unique=True)
    public_key = models.BinaryField()
    sign_count = models.PositiveIntegerField(default=0)
    transports = models.JSONField(default=list, blank=True)
    aaguid = models.CharField(max_length=64, blank=True, default="")
    device_name = models.CharField(max_length=80, blank=True, default="Passkey")
    backed_up = models.BooleanField(default=False)
    last_used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "passkey_credentials"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.device_name} ({self.user_id})"


class SellerFollow(UUIDv7TimestampedModel):
    """eBay-style seller follow relationship (follower -> seller)."""

    follower = models.ForeignKey(User, on_delete=models.CASCADE, related_name="following_sellers")
    seller = models.ForeignKey(User, on_delete=models.CASCADE, related_name="seller_followers")

    class Meta:
        db_table = "seller_follows"
        constraints = [
            models.UniqueConstraint(
                fields=["follower", "seller"],
                name="uq_seller_follow_pair",
            ),
        ]
        indexes = [
            models.Index(fields=["seller", "-created_at"], name="idx_seller_follow_seller"),
            models.Index(fields=["follower", "-created_at"], name="idx_seller_follow_follower"),
        ]

    def __str__(self) -> str:
        return f"{self.follower_id} -> {self.seller_id}"


class SellerReview(UUIDv7TimestampedModel):
    """Chat-gated anti-fake seller review linked to a verified two-way conversation."""

    seller = models.ForeignKey(User, on_delete=models.CASCADE, related_name="received_reviews")
    reviewer = models.ForeignKey(User, on_delete=models.CASCADE, related_name="given_reviews")
    conversation = models.ForeignKey(
        "chat.Conversation",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviews",
    )
    listing = models.ForeignKey(
        "listings.Listing",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="seller_reviews",
    )
    listing_title_snapshot = models.CharField(max_length=160, blank=True, default="")
    rating = models.PositiveSmallIntegerField()
    tags = models.JSONField(default=list, blank=True)
    comment = models.TextField(max_length=500, blank=True, default="")
    is_hidden = models.BooleanField(default=False, db_index=True)

    class Meta:
        db_table = "seller_reviews"
        constraints = [
            models.UniqueConstraint(
                fields=["seller", "reviewer", "conversation"],
                name="uq_seller_review_pair_conv",
            ),
        ]
        indexes = [
            models.Index(fields=["seller", "is_hidden", "-created_at"], name="idx_seller_review_feed"),
        ]

    def __str__(self) -> str:
        return f"Review {self.rating}* for {self.seller_id} by {self.reviewer_id}"
