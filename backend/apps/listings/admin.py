from django.contrib import admin

from .hierarchy import invalidate_hierarchy_caches
from .models import Category, Favorite, Listing, Location


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name_en", "name_km", "slug", "parent", "sort_order", "is_active")
    list_filter = ("is_active",)
    search_fields = ("name_en", "name_km", "slug")

    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        invalidate_hierarchy_caches()


@admin.register(Location)
class LocationAdmin(admin.ModelAdmin):
    list_display = ("name_en", "name_km", "level", "slug", "parent", "sort_order")
    list_filter = ("level",)
    search_fields = ("name_en", "name_km", "slug")

    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        invalidate_hierarchy_caches()


@admin.register(Listing)
class ListingAdmin(admin.ModelAdmin):
    list_display = ("title", "short_code", "seller", "category", "price_amount", "currency", "price_normalized_usd", "status", "view_count")
    list_filter = ("status", "currency", "condition", "category")
    search_fields = ("title", "short_code", "seller__display_name")


@admin.register(Favorite)
class FavoriteAdmin(admin.ModelAdmin):
    list_display = ("user", "listing", "created_at")
