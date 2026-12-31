"""Chat models: Conversation and ChatMessage with UUIDv7 keys and O(log N + K) indexes."""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.models import UUIDv7TimestampedModel


class Conversation(UUIDv7TimestampedModel):
    """One buyer-to-seller thread scoped to a listing snapshot (anti-duplicate room)."""

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        BLOCKED = "blocked", "Blocked"

    listing = models.ForeignKey(
        "listings.Listing",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="chat_conversations",
    )
    listing_title_snapshot = models.CharField(max_length=160, blank=True, default="")
    listing_price_snapshot = models.CharField(max_length=64, blank=True, default="")
    listing_thumb_snapshot = models.CharField(max_length=500, blank=True, default="")
    listing_canonical_path = models.CharField(max_length=255, blank=True, default="")

    buyer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="buyer_conversations",
    )
    seller = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="seller_conversations",
    )

    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.ACTIVE,
        db_index=True,
    )
    blocked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="blocked_conversations",
    )

    last_message_at = models.DateTimeField(null=True, blank=True, db_index=True)
    last_message_preview = models.CharField(max_length=200, blank=True, default="")
    buyer_unread_count = models.PositiveIntegerField(default=0)
    seller_unread_count = models.PositiveIntegerField(default=0)
    buyer_last_read_at = models.DateTimeField(null=True, blank=True)
    seller_last_read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "chat_conversations"
        constraints = [
            models.UniqueConstraint(
                fields=["listing", "buyer"],
                name="uq_chat_listing_buyer",
            ),
        ]
        indexes = [
            models.Index(
                fields=["buyer", "-last_message_at", "-id"],
                name="idx_chat_conv_buyer_inbox",
            ),
            models.Index(
                fields=["seller", "-last_message_at", "-id"],
                name="idx_chat_conv_seller_inbox",
            ),
        ]

    def __str__(self) -> str:
        return f"Conv {self.id} ({self.listing_title_snapshot[:30]})"


class ChatMessage(UUIDv7TimestampedModel):
    """Single message within a conversation (ordered naturally by UUIDv7 PK)."""

    class MessageType(models.TextChoices):
        TEXT = "text", "Text"
        AUDIO = "audio", "Audio"
        SYSTEM = "system", "System"

    conversation = models.ForeignKey(
        Conversation,
        on_delete=models.CASCADE,
        related_name="messages",
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="sent_chat_messages",
    )
    message_type = models.CharField(
        max_length=16,
        choices=MessageType.choices,
        default=MessageType.TEXT,
    )
    body = models.TextField(max_length=2000, blank=True, default="")
    media_key = models.CharField(max_length=255, blank=True, default="")
    media_mime = models.CharField(max_length=64, blank=True, default="")
    media_duration_sec = models.PositiveSmallIntegerField(default=0)

    class Meta:
        db_table = "chat_messages"
        indexes = [
            models.Index(
                fields=["conversation", "-id"],
                name="idx_chat_msg_conv_id_desc",
            ),
            models.Index(
                fields=["conversation", "updated_at"],
                name="idx_chat_msg_conv_updated",
            ),
        ]

    def __str__(self) -> str:
        return f"Msg {self.id} in {self.conversation_id}"


class ChatMessageReaction(UUIDv7TimestampedModel):
    """One reaction emoji per user per message."""

    message = models.ForeignKey(
        ChatMessage,
        on_delete=models.CASCADE,
        related_name="reactions",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="chat_message_reactions",
    )
    emoji = models.CharField(max_length=16)

    class Meta:
        db_table = "chat_message_reactions"
        constraints = [
            models.UniqueConstraint(
                fields=["message", "user"],
                name="uq_chat_msg_reaction_user",
            ),
        ]
        indexes = [
            models.Index(
                fields=["message", "created_at"],
                name="idx_chat_react_msg_created",
            ),
        ]

    def __str__(self) -> str:
        return f"Reaction {self.emoji} on {self.message_id} by {self.user_id}"
