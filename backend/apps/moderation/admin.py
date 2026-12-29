from django.contrib import admin

from .models import AuditLog, BlockedIdentifier, Report


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ("created_at", "action", "target_type", "target_id", "actor")
    list_filter = ("action", "target_type")
    search_fields = ("target_id", "reason")
    readonly_fields = ("id", "actor", "action", "target_type", "target_id", "reason", "metadata", "ip_hash", "created_at", "updated_at")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(BlockedIdentifier)
class BlockedIdentifierAdmin(admin.ModelAdmin):
    list_display = ("identifier_type", "value_normalized", "reason", "expires_at", "created_at")
    list_filter = ("identifier_type",)
    search_fields = ("value_normalized", "reason")


@admin.register(Report)
class ReportAdmin(admin.ModelAdmin):
    list_display = ("created_at", "listing", "reporter", "reason", "status")
    list_filter = ("reason", "status")
    search_fields = ("details",)
