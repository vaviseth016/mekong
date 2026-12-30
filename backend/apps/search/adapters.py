"""SearchAdapter Protocol + ORM DatabaseSearchAdapter with Keyset/Seek Cursor Pagination."""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Protocol
from uuid import UUID

from django.conf import settings
from django.db.models import Q
from django.utils import timezone

from apps.common.text import normalize_khmer_text
from apps.common.value_objects import Money, PaginationCursor
from apps.listings.cache import has_active_featured_listings
from apps.listings.hierarchy import get_category_descendants, get_location_descendants
from apps.listings.models import Category, Listing, Location


@dataclass(frozen=True)
class SearchQuery:
    q: str = ""
    category_slug_or_id: str | None = None
    location_slug_or_id: str | None = None
    min_price: str | None = None
    max_price: str | None = None
    currency: str = "USD"
    condition: str | None = None
    price_type: str | None = None
    on_sale: bool = False
    seller_id: str | None = None
    sort: str = "newest"
    cursor: str | None = None
    limit: int = 20
    include_total_count: bool = True
    include_featured: bool = True
    published_after: datetime | None = None


@dataclass(frozen=True)
class SearchResult:
    items: list[Listing]
    next_cursor: str | None
    has_more: bool
    total_count: int = 0


class SearchAdapter(Protocol):
    def search(self, query: SearchQuery) -> SearchResult: ...


def _resolve_category_id(slug_or_id: str) -> str | None:
    try:
        uid = UUID(slug_or_id)
        if Category.objects.filter(id=uid).exists():
            return str(uid)
    except ValueError:
        pass
    cat = Category.objects.filter(slug=slug_or_id).values_list("id", flat=True).first()
    return str(cat) if cat else None


def _resolve_location_id(slug_or_id: str) -> str | None:
    try:
        uid = UUID(slug_or_id)
        if Location.objects.filter(id=uid).exists():
            return str(uid)
    except ValueError:
        pass
    loc = Location.objects.filter(slug=slug_or_id).values_list("id", flat=True).first()
    return str(loc) if loc else None


class DatabaseSearchAdapter:
    """Portable ORM SearchAdapter with O(log N + K) keyset cursor pagination (never OFFSET)."""

    MAX_LIMIT = 40

    def search(self, query: SearchQuery) -> SearchResult:
        limit = max(1, min(int(query.limit or 20), self.MAX_LIMIT))
        sort_mode = query.sort if query.sort in ("newest", "price_asc", "price_desc") else "newest"

        qs = (
            Listing.objects.filter(status=Listing.Status.ACTIVE)
            .select_related("category", "location", "seller")
            .prefetch_related("images")
        )

        # Single-column normalized Khmer + English search over enriched search_text
        # (uses PostgreSQL pg_trgm GIN index when deployed on Postgres 16)
        norm_q = normalize_khmer_text(query.q)[:100].lower()
        if norm_q:
            for token in norm_q.split():
                qs = qs.filter(search_text__icontains=token)

        if query.published_after is not None:
            qs = qs.filter(published_at__gt=query.published_after)

        # O(1) cached subtree filtering for categories and Cambodia locations
        if query.category_slug_or_id:
            cat_id = _resolve_category_id(query.category_slug_or_id)
            if not cat_id:
                return SearchResult(items=[], next_cursor=None, has_more=False)
            qs = qs.filter(category_id__in=get_category_descendants(cat_id))

        if query.location_slug_or_id:
            loc_id = _resolve_location_id(query.location_slug_or_id)
            if not loc_id:
                return SearchResult(items=[], next_cursor=None, has_more=False)
            qs = qs.filter(location_id__in=get_location_descendants(loc_id))

        if query.seller_id:
            qs = qs.filter(seller_id=query.seller_id)

        if query.condition and query.condition in Listing.Condition.values:
            qs = qs.filter(condition=query.condition)

        if query.price_type and query.price_type in Listing.PriceType.values:
            qs = qs.filter(price_type=query.price_type)

        if query.on_sale:
            qs = qs.filter(discount_percent__gt=0)

        # Multi-currency normalized price filtering (A-02) with Khmer digit folding & safe parsing
        if query.min_price is not None and str(query.min_price).strip() != "":
            norm_min = normalize_khmer_text(str(query.min_price)).replace(",", "")
            try:
                min_usd = Money.parse(norm_min, query.currency).to_usd()
                qs = qs.filter(price_normalized_usd__gte=min_usd)
            except Exception:
                pass
        if query.max_price is not None and str(query.max_price).strip() != "":
            norm_max = normalize_khmer_text(str(query.max_price)).replace(",", "")
            try:
                max_usd = Money.parse(norm_max, query.currency).to_usd()
                qs = qs.filter(price_normalized_usd__lte=max_usd)
            except Exception:
                pass

        total_count = qs.count() if (query.include_total_count and not query.cursor) else 0

        # Wave 2A: Interleave active Featured listings on page 1 (strictly capped <= 20%)
        featured_items: list[Listing] = []
        if (
            query.include_featured
            and sort_mode == "newest"
            and not query.cursor
            and not query.seller_id
            and has_active_featured_listings()
        ):
            now = timezone.now()
            max_featured = max(1, math.floor(limit * 0.2))
            feat_tiers = ["home", "category"] if query.category_slug_or_id else ["home"]
            featured_items = list(
                qs.filter(featured_until__gt=now, featured_tier__in=feat_tiers)
                .order_by("-featured_until", "-published_at", "-id")[:max_featured]
            )
            if featured_items:
                qs = qs.exclude(id__in=[f.id for f in featured_items])

        # Keyset / Seek cursor filtering
        if query.cursor:
            cur = PaginationCursor.decode(query.cursor)
            if cur.sort_mode == sort_mode:
                cur_id = UUID(cur.item_id)
                if sort_mode == "newest":
                    cur_dt = datetime.fromisoformat(cur.sort_value)
                    qs = qs.filter(Q(published_at__lt=cur_dt) | Q(published_at=cur_dt, id__lt=cur_id))
                elif sort_mode == "price_asc":
                    cur_price = Decimal(cur.sort_value)
                    qs = qs.filter(Q(price_normalized_usd__gt=cur_price) | Q(price_normalized_usd=cur_price, id__lt=cur_id))
                elif sort_mode == "price_desc":
                    cur_price = Decimal(cur.sort_value)
                    qs = qs.filter(Q(price_normalized_usd__lt=cur_price) | Q(price_normalized_usd=cur_price, id__lt=cur_id))

        if sort_mode == "price_asc":
            qs = qs.order_by("price_normalized_usd", "-id")
        elif sort_mode == "price_desc":
            qs = qs.order_by("-price_normalized_usd", "-id")
        else:
            qs = qs.order_by("-published_at", "-id")

        organic_limit = max(0, limit - len(featured_items))
        rows = list(qs[: organic_limit + 1])
        has_more = len(rows) > organic_limit
        organic_items = rows[:organic_limit]
        items = featured_items + organic_items
        next_cursor = None
        if has_more and organic_items:
            last = organic_items[-1]
            sort_val = (
                (last.published_at.isoformat() if last.published_at else "")
                if sort_mode == "newest"
                else str(last.price_normalized_usd)
            )
            next_cursor = PaginationCursor(
                sort_mode=sort_mode,
                sort_value=sort_val,
                item_id=str(last.id),
            ).encode()

        return SearchResult(
            items=items,
            next_cursor=next_cursor,
            has_more=has_more,
            total_count=total_count,
        )


class MeilisearchAdapter:
    """Phase 2 adapter slot for typo-tolerant Khmer word-segmented search."""

    def search(self, query: SearchQuery) -> SearchResult:
        raise NotImplementedError("MeilisearchAdapter will be enabled in Phase 2.")


def get_search_adapter() -> SearchAdapter:
    if getattr(settings, "SEARCH_BACKEND", "database") == "meilisearch":
        return MeilisearchAdapter()
    return DatabaseSearchAdapter()
