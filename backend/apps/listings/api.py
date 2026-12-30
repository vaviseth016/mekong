"""Listings, Categories, Locations, and Favorites API router (/api/v1/*)."""

from __future__ import annotations

from uuid import UUID

from django.core.cache import cache
from django.http import JsonResponse
from ninja import Router, Schema

from apps.accounts.auth import AuthBearer, get_optional_user, require_admin, require_moderator
from apps.common.exceptions import NotFoundError, ValidationDomainError
from apps.common.security import get_trusted_client_ip, hash_ip
from apps.common.text import normalize_khmer_text
from apps.search.adapters import SearchQuery, get_search_adapter

from .cache import FEED_CACHE_TTL, build_feed_cache_key
from .models import Category, Favorite, Listing, Location
from .serializers import serialize_category, serialize_listing_card, serialize_listing_detail, serialize_location
from .services import (
    CategoryAdminService,
    ContactRevealService,
    FavoriteService,
    ListingLifecycleService,
    SavedSearchService,
    ViewCountService,
)

router = Router()


def _parse_listing_uuid(slug_or_id: str) -> UUID:
    try:
        return UUID(slug_or_id)
    except ValueError as exc:
        raise ValidationDomainError("Invalid listing ID.", code="INVALID_ID") from exc


class ListingCreateIn(Schema):
    category_id: UUID
    location_id: UUID
    title: str
    description: str = ""
    price_amount: str | float | int
    currency: str = "USD"
    original_price_amount: str | float | int | None = None
    price_type: str = "fixed"
    condition: str = "used"
    allow_phone: bool = True
    allow_telegram: bool = True
    attributes: dict = {}
    image_ids: list[UUID] = []
    publish: bool = True


class ListingPatchIn(Schema):
    category_id: UUID | None = None
    location_id: UUID | None = None
    title: str | None = None
    description: str | None = None
    price_amount: str | float | int | None = None
    currency: str | None = None
    original_price_amount: str | float | int | None = None
    clear_discount: bool = False
    price_type: str | None = None
    condition: str | None = None
    allow_phone: bool | None = None
    allow_telegram: bool | None = None
    attributes: dict | None = None
    image_ids: list[UUID] | None = None


class RevealContactIn(Schema):
    captcha_token: str | None = None


@router.get("/categories/")
def list_categories(request):
    cached = cache.get("ref:categories:v1")
    if cached is not None:
        return {"items": cached}
    items = [serialize_category(c) for c in Category.objects.filter(is_active=True).order_by("sort_order", "name_en")]
    cache.set("ref:categories:v1", items, timeout=3600)
    return {"items": items}


@router.get("/locations/")
def list_locations(request):
    cached = cache.get("ref:locations:v1")
    if cached is not None:
        return {"items": cached}
    items = [serialize_location(loc) for loc in Location.objects.all().order_by("sort_order", "name_en")]
    cache.set("ref:locations:v1", items, timeout=3600)
    return {"items": items}


@router.get("/listings/")
def search_listings(
    request,
    q: str = "",
    category: str | None = None,
    location: str | None = None,
    min_price: str | None = None,
    max_price: str | None = None,
    currency: str = "USD",
    condition: str | None = None,
    price_type: str | None = None,
    on_sale: bool = False,
    seller_id: UUID | None = None,
    sort: str = "newest",
    cursor: str | None = None,
    limit: int = 20,
    include_total_count: bool = True,
):
    cache_key = build_feed_cache_key(
        {
            "q": normalize_khmer_text(q)[:100].lower(),
            "category": category or "",
            "location": location or "",
            "min_price": min_price or "",
            "max_price": max_price or "",
            "currency": currency,
            "condition": condition or "",
            "price_type": price_type or "",
            "on_sale": "1" if on_sale else "0",
            "seller_id": str(seller_id) if seller_id else "",
            "sort": sort,
            "cursor": cursor or "",
            "limit": max(1, min(int(limit or 20), 40)),
            "include_total_count": "1" if include_total_count else "0",
        }
    )
    cached_payload = cache.get(cache_key)
    if cached_payload is None:
        query = SearchQuery(
            q=q,
            category_slug_or_id=category,
            location_slug_or_id=location,
            min_price=min_price,
            max_price=max_price,
            currency=currency,
            condition=condition,
            price_type=price_type,
            on_sale=on_sale,
            seller_id=str(seller_id) if seller_id else None,
            sort=sort,
            cursor=cursor,
            limit=limit,
            include_total_count=include_total_count,
        )
        result = get_search_adapter().search(query)
        cached_payload = {
            "items": [serialize_listing_card(item, is_favorited=False) for item in result.items],
            "next_cursor": result.next_cursor,
            "has_more": result.has_more,
            "total_count": result.total_count,
        }
        cache.set(cache_key, cached_payload, timeout=FEED_CACHE_TTL)

    user = get_optional_user(request)
    if user is None or not cached_payload["items"]:
        return cached_payload

    ids = [UUID(item["id"]) for item in cached_payload["items"]]
    fav_ids = {
        str(fid)
        for fid in Favorite.objects.filter(user=user, listing_id__in=ids).values_list("listing_id", flat=True)
    }
    return {
        **cached_payload,
        "items": [
            {**item, "is_favorited": item["id"] in fav_ids}
            for item in cached_payload["items"]
        ],
    }


@router.get("/listings/suggest")
def suggest_listings(request, q: str = "", limit: int = 6):
    """Fast debounced autocomplete endpoint returning matching categories and active listings."""
    from django.db.models import Q

    norm_q = normalize_khmer_text(q)[:100].lower()
    if not norm_q:
        return {"categories": [], "listings": []}

    clamped_limit = max(1, min(int(limit or 6), 10))

    cat_qs = Category.objects.filter(is_active=True)
    for token in norm_q.split():
        cat_qs = cat_qs.filter(
            Q(name_km__icontains=token) | Q(name_en__icontains=token) | Q(slug__icontains=token)
        )
    cat_items = [
        {
            "id": str(c.id),
            "slug": c.slug,
            "name_km": c.name_km,
            "name_en": c.name_en,
        }
        for c in cat_qs.order_by("sort_order", "name_en")[:4]
    ]

    result = get_search_adapter().search(
        SearchQuery(
            q=norm_q,
            sort="newest",
            limit=clamped_limit,
            include_total_count=False,
            include_featured=False,
        )
    )
    listing_items = []
    for item in result.items:
        card = serialize_listing_card(item)
        cover = card.get("cover_image")
        listing_items.append(
            {
                "id": card["id"],
                "title": card["title"],
                "canonical_path": card["canonical_path"],
                "price_amount": card["price_amount"],
                "currency": card["currency"],
                "price_normalized_usd": card["price_normalized_usd"],
                "price_type": card["price_type"],
                "location_km": card["location"]["name_km"],
                "location_en": card["location"]["name_en"],
                "thumb_url": cover["thumb_url"] if cover else None,
            }
        )

    return {"categories": cat_items, "listings": listing_items}


@router.get("/listings/{slug_or_id}")
def get_listing_detail(request, slug_or_id: str):
    """Pure read detail endpoint (ZERO DB writes) resolving canonically by short_code or UUID."""
    qs = Listing.objects.select_related("category", "location", "seller").prefetch_related("images")
    listing = None
    # Try UUID directly
    try:
        parsed_uuid = UUID(slug_or_id)
        listing = qs.filter(id=parsed_uuid).first()
    except ValueError:
        pass
    if listing is None:
        # Try exact short_code OR canonical "<slug>-<short_code>" suffix (A-05)
        listing = qs.filter(short_code=slug_or_id).first()
        if listing is None and "-" in slug_or_id:
            candidate_code = slug_or_id.rsplit("-", 1)[-1]
            listing = qs.filter(short_code=candidate_code).first()

    if not listing:
        raise NotFoundError("Listing not found.")
    user = get_optional_user(request)
    is_owner = user is not None and user.id == listing.seller_id
    is_mod = user is not None and (user.role in ("moderator", "admin") or user.is_superuser)
    if listing.status not in (Listing.Status.ACTIVE, Listing.Status.SOLD) and not (is_owner or is_mod):
        raise NotFoundError("Listing not found.")

    is_fav = False
    if user is not None:
        is_fav = Favorite.objects.filter(user=user, listing=listing).exists()
    return serialize_listing_detail(listing, is_favorited=is_fav)


@router.post("/listings/{listing_id}/view")
def record_listing_view(request, listing_id: UUID):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    return ViewCountService.record_view(listing_id=listing_id, ip_hash=ip_hash)


@router.post("/listings/", auth=AuthBearer())
def create_listing(request, payload: ListingCreateIn):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    listing = ListingLifecycleService.create_listing(
        seller=request.auth,
        category_id=payload.category_id,
        location_id=payload.location_id,
        title=payload.title,
        description=payload.description,
        price_amount=payload.price_amount,
        currency=payload.currency,
        original_price_amount=payload.original_price_amount,
        price_type=payload.price_type,
        condition=payload.condition,
        allow_phone=payload.allow_phone,
        allow_telegram=payload.allow_telegram,
        attributes=payload.attributes,
        image_ids=payload.image_ids,
        publish=payload.publish,
        require_images=True,
        ip_hash=ip_hash,
    )
    listing = Listing.objects.select_related("category", "location", "seller").prefetch_related("images").get(id=listing.id)
    return JsonResponse(serialize_listing_detail(listing), status=201)


@router.patch("/listings/{slug_or_id}", auth=AuthBearer())
def update_listing(request, slug_or_id: str, payload: ListingPatchIn):
    listing_id = _parse_listing_uuid(slug_or_id)
    ip_hash = hash_ip(get_trusted_client_ip(request))
    data = payload.model_dump(exclude_unset=True)
    listing = ListingLifecycleService.update_listing(
        owner=request.auth,
        listing_id=listing_id,
        data=data,
        require_images=True,
        ip_hash=ip_hash,
    )
    listing = Listing.objects.select_related("category", "location", "seller").prefetch_related("images").get(id=listing.id)
    return serialize_listing_detail(listing)


@router.delete("/listings/{slug_or_id}", auth=AuthBearer())
def delete_listing(request, slug_or_id: str):
    listing_id = _parse_listing_uuid(slug_or_id)
    ip_hash = hash_ip(get_trusted_client_ip(request))
    ListingLifecycleService.soft_delete(actor=request.auth, listing_id=listing_id, ip_hash=ip_hash)
    return {"deleted": True}


@router.post("/listings/{listing_id}/mark-sold", auth=AuthBearer())
def mark_listing_sold(request, listing_id: UUID):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    listing = ListingLifecycleService.mark_sold(owner=request.auth, listing_id=listing_id, ip_hash=ip_hash)
    return {"id": str(listing.id), "status": listing.status}


@router.post("/listings/{listing_id}/renew", auth=AuthBearer())
def renew_listing(request, listing_id: UUID):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    listing = ListingLifecycleService.renew(owner=request.auth, listing_id=listing_id, ip_hash=ip_hash)
    return {"id": str(listing.id), "status": listing.status, "expires_at": listing.expires_at.isoformat()}


@router.post("/listings/{listing_id}/reveal-contact")
def reveal_listing_contact(request, listing_id: UUID):
    import json

    client_ip = get_trusted_client_ip(request)
    captcha = None
    if request.body:
        try:
            body = json.loads(request.body.decode("utf-8"))
            if isinstance(body, dict):
                captcha = body.get("captcha_token")
        except (ValueError, UnicodeDecodeError):
            pass
    return ContactRevealService.reveal(listing_id=listing_id, client_ip=client_ip, captcha_token=captcha)


@router.get("/me/listings/", auth=AuthBearer())
def my_listings(request, status: str | None = None):
    qs = Listing.objects.filter(seller=request.auth).select_related("category", "location", "seller").prefetch_related("images").order_by("-created_at")
    if status:
        qs = qs.filter(status=status)
    return {"items": [serialize_listing_card(item) for item in qs[:100]]}


@router.get("/me/favorites/", auth=AuthBearer())
def my_favorites(request):
    favs = (
        Favorite.objects.filter(user=request.auth, listing__deleted_at__isnull=True)
        .select_related("listing__category", "listing__location", "listing__seller")
        .prefetch_related("listing__images")
        .order_by("-created_at")
    )
    return {"items": [serialize_listing_card(f.listing, is_favorited=True) for f in favs[:100]]}


@router.post("/listings/{listing_id}/favorite", auth=AuthBearer())
def add_favorite(request, listing_id: UUID):
    FavoriteService.add(user=request.auth, listing_id=listing_id)
    return {"favorited": True}


@router.delete("/listings/{listing_id}/favorite", auth=AuthBearer())
def remove_favorite(request, listing_id: UUID):
    FavoriteService.remove(user=request.auth, listing_id=listing_id)
    return {"favorited": False}


class SavedSearchIn(Schema):
    name: str
    query_params: dict = {}


@router.get("/me/saved-searches/", auth=AuthBearer())
def list_saved_searches(request):
    items = SavedSearchService.list_for_user(request.auth)
    return {"items": [SavedSearchService.serialize(s) for s in items]}


@router.post("/me/saved-searches/", auth=AuthBearer())
def create_saved_search(request, payload: SavedSearchIn):
    obj = SavedSearchService.create(user=request.auth, name=payload.name, query_params=payload.query_params)
    return JsonResponse(SavedSearchService.serialize(obj), status=201)


@router.delete("/me/saved-searches/{search_id}", auth=AuthBearer())
def delete_saved_search(request, search_id: UUID):
    SavedSearchService.delete(user=request.auth, search_id=search_id)
    return {"deleted": True}


class AdminCategoryCreateIn(Schema):
    name_km: str
    name_en: str
    slug: str = ""
    parent_id: UUID | None = None
    icon: str = "grid"
    sort_order: int = 0
    is_active: bool = True


class AdminCategoryPatchIn(Schema):
    name_km: str | None = None
    name_en: str | None = None
    slug: str | None = None
    parent_id: UUID | None = None
    clear_parent: bool = False
    icon: str | None = None
    sort_order: int | None = None
    is_active: bool | None = None


@router.get("/admin/categories", auth=AuthBearer())
def admin_list_categories(request):
    require_moderator(request.auth)
    return {"items": CategoryAdminService.list_all()}


@router.post("/admin/categories", auth=AuthBearer())
def admin_create_category(request, payload: AdminCategoryCreateIn):
    require_admin(request.auth)
    ip_hash = hash_ip(get_trusted_client_ip(request))
    item = CategoryAdminService.create_category(
        actor=request.auth,
        name_km=payload.name_km,
        name_en=payload.name_en,
        slug=payload.slug,
        parent_id=payload.parent_id,
        icon=payload.icon,
        sort_order=payload.sort_order,
        is_active=payload.is_active,
        ip_hash=ip_hash,
    )
    return JsonResponse(item, status=201)


@router.patch("/admin/categories/{category_id}", auth=AuthBearer())
def admin_update_category(request, category_id: UUID, payload: AdminCategoryPatchIn):
    require_admin(request.auth)
    ip_hash = hash_ip(get_trusted_client_ip(request))
    item = CategoryAdminService.update_category(
        actor=request.auth,
        category_id=category_id,
        name_km=payload.name_km,
        name_en=payload.name_en,
        slug=payload.slug,
        parent_id=payload.parent_id,
        clear_parent=payload.clear_parent,
        icon=payload.icon,
        sort_order=payload.sort_order,
        is_active=payload.is_active,
        ip_hash=ip_hash,
    )
    return item
