"""Serializers for Listings, Categories, and Locations — strictly masking private contact PII."""

from __future__ import annotations

from django.utils import timezone

from apps.accounts.trust import SellerTrustService
from apps.media.services import MediaService

from .models import Category, Listing, Location


def serialize_category(cat: Category) -> dict:
    return {
        "id": str(cat.id),
        "parent_id": str(cat.parent_id) if cat.parent_id else None,
        "slug": cat.slug,
        "name_km": cat.name_km,
        "name_en": cat.name_en,
        "icon": cat.icon,
        "sort_order": cat.sort_order,
        "attribute_schema": cat.attribute_schema or {},
    }


def serialize_location(loc: Location) -> dict:
    return {
        "id": str(loc.id),
        "parent_id": str(loc.parent_id) if loc.parent_id else None,
        "level": loc.level,
        "slug": loc.slug,
        "name_km": loc.name_km,
        "name_en": loc.name_en,
        "sort_order": loc.sort_order,
    }


def serialize_listing_card(listing: Listing, *, is_favorited: bool = False) -> dict:
    imgs = list(listing.images.all()[:1]) if hasattr(listing, "_prefetched_objects_cache") and "images" in listing._prefetched_objects_cache else list(listing.images.order_by("sort_order")[:1])
    cover = MediaService.serialize(imgs[0]) if imgs else None
    now = timezone.now()
    is_featured = bool(listing.featured_until and listing.featured_until > now and listing.featured_tier)
    return {
        "id": str(listing.id),
        "short_code": listing.short_code,
        "slug": listing.slug,
        "canonical_path": listing.canonical_path,
        "title": listing.title,
        "price_amount": str(listing.price_amount),
        "currency": listing.currency,
        "price_normalized_usd": str(listing.price_normalized_usd),
        "original_price_amount": str(listing.original_price_amount) if listing.original_price_amount is not None else None,
        "discount_percent": listing.discount_percent,
        "price_dropped_at": listing.price_dropped_at.isoformat() if listing.price_dropped_at else None,
        "price_type": listing.price_type,
        "condition": listing.condition,
        "attributes": listing.attributes or {},
        "status": listing.status,
        "category": {
            "id": str(listing.category_id),
            "slug": listing.category.slug,
            "name_km": listing.category.name_km,
            "name_en": listing.category.name_en,
        },
        "location": {
            "id": str(listing.location_id),
            "slug": listing.location.slug,
            "name_km": listing.location.name_km,
            "name_en": listing.location.name_en,
        },
        "seller": {
            "id": str(listing.seller_id),
            "username": listing.seller.username,
            "display_name": listing.seller.display_name,
            "avatar_url": listing.seller.avatar_url,
            "is_verified_contact": listing.seller.is_verified_contact,
            "is_phone_verified": listing.seller.is_phone_verified,
        },
        "is_featured": is_featured,
        "featured_tier": listing.featured_tier if is_featured else "",
        "cover_image": cover,
        "is_favorited": is_favorited,
        "published_at": listing.published_at.isoformat() if listing.published_at else None,
        "expires_at": listing.expires_at.isoformat() if listing.expires_at else None,
    }


def serialize_listing_detail(listing: Listing, *, is_favorited: bool = False) -> dict:
    """Detailed listing payload with ZERO raw phone/Telegram PII (use reveal-contact endpoint)."""
    images = [MediaService.serialize(img) for img in listing.images.all()]
    card = serialize_listing_card(listing, is_favorited=is_favorited)
    card.update(
        {
            "description": listing.description,
            "images": images,
            "view_count": listing.view_count,
            "allow_phone": listing.allow_phone,
            "allow_telegram": listing.allow_telegram,
            "has_phone": bool(listing.allow_phone and listing.seller.phone_e164),
            "has_telegram": bool(listing.allow_telegram and listing.seller.telegram_username),
            "seller": {
                "id": str(listing.seller_id),
                "username": listing.seller.username,
                "display_name": listing.seller.display_name,
                "avatar_url": listing.seller.avatar_url,
                "is_verified_contact": listing.seller.is_verified_contact,
                "is_phone_verified": listing.seller.is_phone_verified,
                "joined_at": listing.seller.created_at.isoformat(),
                **SellerTrustService.get_public_trust_metrics(listing.seller),
            },
            "sold_at": listing.sold_at.isoformat() if listing.sold_at else None,
            "created_at": listing.created_at.isoformat(),
            "updated_at": listing.updated_at.isoformat(),
        }
    )
    return card
