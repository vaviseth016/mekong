from django.contrib import admin

from .models import RefreshToken, User


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ("display_name", "email", "telegram_id", "role", "status", "is_verified_contact", "created_at")
    list_filter = ("role", "status", "is_verified_contact")
    search_fields = ("display_name", "email", "phone_e164", "telegram_username")
    readonly_fields = ("id", "created_at", "updated_at", "token_version")


@admin.register(RefreshToken)
class RefreshTokenAdmin(admin.ModelAdmin):
    list_display = ("user", "family_id", "expires_at", "revoked_at", "created_at")
    list_filter = ("revoked_at",)
    readonly_fields = ("id", "token_hash", "family_id", "created_at")
