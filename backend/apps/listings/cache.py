"""Versioned cache helpers for public listing feeds and active featured lookup."""

from __future__ import annotations

import hashlib
import json

from django.core.cache import cache
from django.utils import timezone

FEED_VERSION_KEY = "listings:feed:ver"
FEED_CACHE_TTL = 45
HAS_FEATURED_CACHE_TTL = 60


def get_listings_feed_version() -> int:
    ver = cache.get(FEED_VERSION_KEY)
    if ver is None:
        cache.set(FEED_VERSION_KEY, 1, timeout=None)
        return 1
    try:
        return int(ver)
    except (TypeError, ValueError):
        cache.set(FEED_VERSION_KEY, 1, timeout=None)
        return 1


def bump_listings_feed_cache() -> int:
    try:
        return int(cache.incr(FEED_VERSION_KEY))
    except Exception:
        next_ver = get_listings_feed_version() + 1
        cache.set(FEED_VERSION_KEY, next_ver, timeout=None)
        return next_ver


def build_feed_cache_key(params: dict) -> str:
    ver = get_listings_feed_version()
    payload = json.dumps(
        {k: "" if v is None else str(v) for k, v in sorted(params.items())},
        sort_keys=True,
        ensure_ascii=False,
    )
    digest = hashlib.sha256(payload.encode("utf-8")).hexdigest()[:24]
    return f"listings:feed:v{ver}:{digest}"


def has_active_featured_listings() -> bool:
    ver = get_listings_feed_version()
    key = f"listings:has_featured:v{ver}"
    cached = cache.get(key)
    if cached is not None:
        return bool(cached)

    from .models import Listing

    exists = Listing.objects.filter(
        status=Listing.Status.ACTIVE,
        featured_until__gt=timezone.now(),
    ).exists()
    cache.set(key, exists, timeout=HAS_FEATURED_CACHE_TTL)
    return exists
