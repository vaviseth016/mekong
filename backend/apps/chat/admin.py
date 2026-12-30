from django.contrib import admin

from .models import ChatMessage, Conversation


@admin.register(Conversation)
class ConversationAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "listing_title_snapshot",
        "buyer",
        "seller",
        "status",
        "buyer_unread_count",
        "seller_unread_count",
        "last_message_at",
    )
    list_filter = ("status",)
    search_fields = ("listing_title_snapshot", "last_message_preview")
    readonly_fields = ("id", "created_at", "updated_at")


@admin.register(ChatMessage)
class ChatMessageAdmin(admin.ModelAdmin):
    list_display = ("id", "conversation", "sender", "message_type", "created_at")
    list_filter = ("message_type",)
    readonly_fields = ("id", "created_at", "updated_at")
