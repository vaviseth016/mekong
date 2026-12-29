from django.contrib import admin

from .models import ListingImage


@admin.register(ListingImage)
class ListingImageAdmin(admin.ModelAdmin):
    list_display = ("id", "status", "uploader", "listing", "width", "height", "dhash", "created_at")
    list_filter = ("status",)
    readonly_fields = ("sha256_hash", "dhash", "storage_key_display", "storage_key_thumb")
