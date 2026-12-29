from django.contrib import admin

from .models import BoostOrder


@admin.register(BoostOrder)
class BoostOrderAdmin(admin.ModelAdmin):
    list_display = ("reference_code", "listing", "seller", "package_type", "amount_usd", "status", "created_at")
    list_filter = ("status", "package_type")
    search_fields = ("reference_code", "listing__title", "seller__email")
    readonly_fields = ("slip_sha256", "slip_storage_key", "created_at", "updated_at")
