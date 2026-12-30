"""Listing domain services: explicit state machine, anti-spam, PATCH guard, views, contact reveal."""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from apps.accounts.models import User
from apps.common.adapters import get_admin_alert_adapter, get_captcha_adapter
from apps.common.exceptions import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    RateLimitedError,
    ValidationDomainError,
)
from apps.common.security import SlidingWindowRateLimiter
from apps.common.text import build_search_text, make_unicode_slug, normalize_khmer_text
from apps.common.value_objects import Money
from apps.media.services import MediaService
from apps.moderation.keyword_trie import scan_prohibited_keywords
from apps.moderation.services import AuditLogService, BlocklistService

from .cache import bump_listings_feed_cache
from .hierarchy import get_top_level_category_id
from .models import Category, Favorite, Listing, Location, SavedSearch
from .validators import validate_category_attributes, validate_realistic_price

_VIEW_DELTAS_KEY = "views:buffered:deltas"


def _listing_search_extra_terms(category: Category, location: Location) -> list[str]:
    terms = [category.name_km, category.name_en, location.name_km, location.name_en]
    if category.parent_id and getattr(category, "parent", None):
        terms.extend([category.parent.name_km, category.parent.name_en])
    if location.parent_id and getattr(location, "parent", None):
        terms.extend([location.parent.name_km, location.parent.name_en])
    return terms


def _root_category(category: Category) -> Category:
    cur = category
    seen: set[str] = set()
    while cur.parent_id is not None and str(cur.id) not in seen:
        seen.add(str(cur.id))
        parent = Category.objects.filter(id=cur.parent_id).first()
        if not parent:
            break
        cur = parent
    return cur


class ListingLifecycleService:
    """Explicit state machine & anti-spam/anti-bait-and-switch enforcement for Listings."""

    @staticmethod
    def _ensure_publishable_seller(seller, allow_phone: bool, allow_telegram: bool) -> None:
        if seller.status != User.Status.ACTIVE or not seller.is_active:
            raise ForbiddenError("Account is suspended or inactive.", code="ACCOUNT_SUSPENDED")
        if not seller.is_identity_verified:
            raise ForbiddenError(
                "Please verify your email or sign in with Telegram before publishing.",
                code="IDENTITY_NOT_VERIFIED",
            )
        if seller.tos_accepted_at is None:
            raise ForbiddenError("You must accept the Terms of Service first.", code="TOS_REQUIRED")
        BlocklistService.assert_not_blocked(
            email=seller.email,
            phone_e164=seller.phone_e164,
            telegram_username=seller.telegram_username,
        )
        has_enabled_phone = bool(allow_phone and seller.phone_e164)
        has_enabled_tg = bool(allow_telegram and seller.telegram_username)
        if not has_enabled_phone and not has_enabled_tg:
            raise ValidationDomainError(
                "Enable at least one contact method (phone or Telegram) with a valid value on your profile before publishing.",
                code="CONTACT_METHOD_REQUIRED",
            )

    @staticmethod
    def _check_daily_quota(seller) -> None:
        now = timezone.now()
        age_days = (now - seller.created_at).days
        new_days = int(getattr(settings, "NEW_USER_QUOTA_DAYS", 7))
        if getattr(seller, "is_phone_verified", False):
            quota = int(getattr(settings, "VERIFIED_PHONE_DAILY_QUOTA", 25))
        elif age_days < new_days:
            quota = int(getattr(settings, "NEW_USER_DAILY_QUOTA", 3))
        else:
            quota = int(getattr(settings, "REGULAR_USER_DAILY_QUOTA", 10))
        day_start = now - timedelta(hours=24)
        posted_today = Listing.all_objects.filter(
            seller=seller,
            published_at__gte=day_start,
        ).count()
        if posted_today >= quota:
            raise RateLimitedError(
                f"Daily posting limit reached ({quota} listings per 24h for your account tier).",
                code="DAILY_QUOTA_EXCEEDED",
            )

    @classmethod
    def _check_duplicate_title(cls, *, seller, normalized_title: str, category: Category, exclude_id=None) -> None:
        since = timezone.now() - timedelta(days=7)
        qs = Listing.objects.filter(
            seller=seller,
            normalized_title=normalized_title,
            category=category,
            created_at__gte=since,
        )
        if exclude_id is not None:
            qs = qs.exclude(id=exclude_id)
        if qs.exists():
            raise ConflictError(
                "A duplicate listing with this title was already posted in the last 7 days.",
                code="DUPLICATE_LISTING",
            )

    @classmethod
    def _scan_keywords_or_raise(cls, title: str, description: str, seller=None, ip_hash: str = "") -> None:
        matched = scan_prohibited_keywords(title, description)
        if matched:
            get_admin_alert_adapter().notify(
                "Prohibited Keyword Blocked",
                f"Blocked keyword match for user {getattr(seller, 'id', 'unknown')}.",
                metadata={"matched_term": matched},
            )
            AuditLogService.record(
                actor=seller,
                action="listing.prohibited_keyword_blocked",
                target_type="listing_attempt",
                target_id=str(getattr(seller, "id", "unknown")),
                reason=f"Matched prohibited keyword: {matched}",
                ip_hash=ip_hash,
            )
            raise ValidationDomainError(
                "Listing contains prohibited content and cannot be published.",
                code="PROHIBITED_CONTENT",
            )

    @staticmethod
    def _resolve_discount(
        price_amount: Decimal,
        currency: str,
        price_type: str,
        raw_original,
    ) -> tuple[Decimal | None, int]:
        if price_type == Listing.PriceType.FREE or raw_original is None or str(raw_original).strip() == "":
            return None, 0
        orig = Money.parse(raw_original, currency)
        if orig.amount <= price_amount:
            raise ValidationDomainError(
                "Original price must be greater than current price.",
                code="INVALID_DISCOUNT",
            )
        pct = int(round(((orig.amount - price_amount) / orig.amount) * Decimal("100")))
        if pct < 5 or pct > 70:
            raise ValidationDomainError(
                "Discount must be between 5% and 70%.",
                code="INVALID_DISCOUNT",
            )
        return orig.amount, pct

    @classmethod
    @transaction.atomic
    def create_listing(
        cls,
        *,
        seller,
        category_id,
        location_id,
        title: str,
        description: str,
        price_amount: str | int | float | Decimal,
        currency: str,
        original_price_amount: str | int | float | Decimal | None = None,
        price_type: str = "fixed",
        condition: str = "used",
        allow_phone: bool = True,
        allow_telegram: bool = True,
        attributes: dict | None = None,
        image_ids: list | None = None,
        publish: bool = True,
        require_images: bool = False,
        ip_hash: str = "",
    ) -> Listing:
        # Lock seller row so concurrent creates cannot bypass daily quota
        locked_seller = User.objects.select_for_update().get(id=seller.id)

        category = Category.objects.select_related("parent").filter(id=category_id, is_active=True).first()
        if not category:
            raise NotFoundError("Category not found.")
        location = Location.objects.select_related("parent").filter(id=location_id).first()
        if not location:
            raise NotFoundError("Location not found.")

        if price_type not in Listing.PriceType.values:
            raise ValidationDomainError("Invalid price_type.", code="INVALID_PRICE_TYPE")
        if condition not in Listing.Condition.values:
            raise ValidationDomainError("Invalid condition.", code="INVALID_CONDITION")

        norm_title = normalize_khmer_text(title)[:140]
        norm_desc = normalize_khmer_text(description)[:4000]
        if len(norm_title) < 3:
            raise ValidationDomainError("Title must be at least 3 characters.", code="INVALID_TITLE")

        cleaned_attrs = validate_category_attributes(category, attributes)
        money = Money.parse(price_amount, currency)
        root_cat = _root_category(category)
        price_usd = validate_realistic_price(
            money=money,
            price_type=price_type,
            root_category_slug=root_cat.slug,
        )
        orig_amount, discount_pct = cls._resolve_discount(
            money.amount,
            money.currency,
            price_type,
            original_price_amount,
        )

        if publish:
            cls._ensure_publishable_seller(locked_seller, allow_phone, allow_telegram)
            cls._check_daily_quota(locked_seller)
            cls._scan_keywords_or_raise(norm_title, norm_desc, seller=locked_seller, ip_hash=ip_hash)
            cls._check_duplicate_title(seller=locked_seller, normalized_title=norm_title.lower(), category=category)
            if require_images and not image_ids:
                raise ValidationDomainError(
                    "Please upload at least 1 photo before publishing.",
                    code="IMAGE_REQUIRED",
                )

        now = timezone.now()
        expire_days = int(getattr(settings, "LISTING_EXPIRE_DAYS", 30))
        listing = Listing.objects.create(
            seller=locked_seller,
            category=category,
            location=location,
            title=norm_title,
            normalized_title=norm_title.lower(),
            slug=make_unicode_slug(norm_title),
            description=norm_desc,
            search_text=build_search_text(
                norm_title,
                norm_desc,
                cleaned_attrs,
                extra_terms=_listing_search_extra_terms(category, location),
            ),
            price_amount=money.amount,
            currency=money.currency,
            price_normalized_usd=price_usd,
            original_price_amount=orig_amount,
            discount_percent=discount_pct,
            price_type=price_type,
            condition=condition,
            allow_phone=allow_phone,
            allow_telegram=allow_telegram,
            attributes=cleaned_attrs,
            status=Listing.Status.ACTIVE if publish else Listing.Status.DRAFT,
            published_at=now if publish else None,
            expires_at=now + timedelta(days=expire_days) if publish else None,
        )

        if image_ids:
            attached = MediaService.attach_staged_images(owner=locked_seller, listing=listing, image_ids=image_ids)
            if publish:
                MediaService.check_duplicate_dhash(
                    seller=locked_seller,
                    candidate_images=attached,
                    exclude_listing_id=listing.id,
                )

        if publish:
            bump_listings_feed_cache()
            AuditLogService.record(
                actor=locked_seller,
                action="listing.published",
                target_type="listing",
                target_id=str(listing.id),
                ip_hash=ip_hash,
            )
        return listing

    @classmethod
    @transaction.atomic
    def update_listing(
        cls,
        *,
        owner,
        listing_id,
        data: dict,
        require_images: bool = False,
        ip_hash: str = "",
    ) -> Listing:
        """Anti-Bait-and-Switch PATCH enforcing full validation, root category lock & audit logging (G-02)."""
        listing = (
            Listing.objects.select_for_update()
            .select_related("category__parent", "location__parent", "seller")
            .filter(id=listing_id)
            .first()
        )
        if not listing:
            raise NotFoundError("Listing not found.")
        if listing.seller_id != owner.id:
            raise ForbiddenError("Only the listing owner can edit this listing.")

        old_title = listing.title
        old_price_usd = listing.price_normalized_usd
        old_price_amount = listing.price_amount
        old_currency = listing.currency
        was_published = listing.published_at is not None

        new_category = listing.category
        if "category_id" in data and data["category_id"] is not None:
            cand_cat = Category.objects.select_related("parent").filter(id=data["category_id"], is_active=True).first()
            if not cand_cat:
                raise NotFoundError("Category not found.")
            if was_published:
                old_root = get_top_level_category_id(listing.category)
                new_root = get_top_level_category_id(cand_cat)
                if old_root != new_root:
                    raise ForbiddenError(
                        "Top-level category cannot be changed after a listing is published.",
                        code="CATEGORY_LOCKED",
                    )
            new_category = cand_cat

        new_location = listing.location
        if "location_id" in data and data["location_id"] is not None:
            cand_loc = Location.objects.select_related("parent").filter(id=data["location_id"]).first()
            if not cand_loc:
                raise NotFoundError("Location not found.")
            new_location = cand_loc

        new_title = normalize_khmer_text(data["title"])[:140] if "title" in data and data["title"] is not None else listing.title
        new_desc = normalize_khmer_text(data["description"])[:4000] if "description" in data and data["description"] is not None else listing.description
        if len(new_title) < 3:
            raise ValidationDomainError("Title must be at least 3 characters.", code="INVALID_TITLE")

        new_price_type = data.get("price_type") or listing.price_type
        new_condition = data.get("condition") or listing.condition
        if new_price_type not in Listing.PriceType.values:
            raise ValidationDomainError("Invalid price_type.", code="INVALID_PRICE_TYPE")
        if new_condition not in Listing.Condition.values:
            raise ValidationDomainError("Invalid condition.", code="INVALID_CONDITION")

        raw_amt = data["price_amount"] if "price_amount" in data and data["price_amount"] is not None else listing.price_amount
        raw_cur = data["currency"] if "currency" in data and data["currency"] is not None else listing.currency
        money = Money.parse(raw_amt, raw_cur)
        root_cat = _root_category(new_category)
        new_price_usd = validate_realistic_price(
            money=money,
            price_type=new_price_type,
            root_category_slug=root_cat.slug,
        )

        # Hybrid Discount (Model 3): explicit original_price_amount OR automatic real price-drop
        new_orig_amount = listing.original_price_amount
        new_discount_pct = listing.discount_percent
        new_price_dropped_at = listing.price_dropped_at
        if new_price_type == Listing.PriceType.FREE or data.get("clear_discount"):
            new_orig_amount = None
            new_discount_pct = 0
            new_price_dropped_at = None
        elif "original_price_amount" in data:
            raw_orig = data["original_price_amount"]
            if raw_orig is None or str(raw_orig).strip() == "":
                new_orig_amount = None
                new_discount_pct = 0
                new_price_dropped_at = None
            else:
                new_orig_amount, new_discount_pct = cls._resolve_discount(
                    money.amount,
                    money.currency,
                    new_price_type,
                    raw_orig,
                )
        else:
            if was_published and money.currency == old_currency and money.amount < old_price_amount:
                base_orig = listing.original_price_amount or old_price_amount
                pct = int(round(((base_orig - money.amount) / base_orig) * Decimal("100")))
                if 5 <= pct <= 70:
                    new_orig_amount = base_orig
                    new_discount_pct = pct
                    new_price_dropped_at = timezone.now()
                else:
                    new_orig_amount = None
                    new_discount_pct = 0
            elif listing.original_price_amount is not None:
                if money.currency != old_currency or money.amount >= listing.original_price_amount:
                    new_orig_amount = None
                    new_discount_pct = 0
                    new_price_dropped_at = None
                else:
                    pct = int(
                        round(
                            ((listing.original_price_amount - money.amount) / listing.original_price_amount)
                            * Decimal("100")
                        )
                    )
                    if 5 <= pct <= 70:
                        new_discount_pct = pct
                    else:
                        new_orig_amount = None
                        new_discount_pct = 0

        new_allow_phone = data["allow_phone"] if "allow_phone" in data and data["allow_phone"] is not None else listing.allow_phone
        new_allow_tg = data["allow_telegram"] if "allow_telegram" in data and data["allow_telegram"] is not None else listing.allow_telegram
        new_attrs = validate_category_attributes(
            new_category,
            data["attributes"] if "attributes" in data and data["attributes"] is not None else listing.attributes,
        )

        # Full anti-spam / anti-bait-and-switch enforcement on PATCH (G-02)
        cls._scan_keywords_or_raise(new_title, new_desc, seller=owner, ip_hash=ip_hash)
        if listing.status == Listing.Status.ACTIVE:
            cls._ensure_publishable_seller(listing.seller, new_allow_phone, new_allow_tg)
            cls._check_duplicate_title(
                seller=owner,
                normalized_title=new_title.lower(),
                category=new_category,
                exclude_id=listing.id,
            )

        listing.category = new_category
        listing.location = new_location
        listing.title = new_title
        listing.normalized_title = new_title.lower()
        listing.slug = make_unicode_slug(new_title)
        listing.description = new_desc
        listing.search_text = build_search_text(
            new_title,
            new_desc,
            new_attrs,
            extra_terms=_listing_search_extra_terms(new_category, new_location),
        )
        listing.price_amount = money.amount
        listing.currency = money.currency
        listing.price_normalized_usd = new_price_usd
        listing.original_price_amount = new_orig_amount
        listing.discount_percent = new_discount_pct
        listing.price_dropped_at = new_price_dropped_at
        listing.price_type = new_price_type
        listing.condition = new_condition
        listing.allow_phone = new_allow_phone
        listing.allow_telegram = new_allow_tg
        listing.attributes = new_attrs
        listing.save()

        if "image_ids" in data and data["image_ids"] is not None:
            if require_images and listing.status == Listing.Status.ACTIVE and len(data["image_ids"]) == 0:
                raise ValidationDomainError(
                    "Active listings must have at least 1 photo.",
                    code="IMAGE_REQUIRED",
                )
            attached = MediaService.attach_staged_images(owner=owner, listing=listing, image_ids=data["image_ids"])
            MediaService.check_duplicate_dhash(
                seller=owner,
                candidate_images=attached,
                exclude_listing_id=listing.id,
            )

        # Audit significant active-listing edits (title change or >50% price swing, G-02)
        if listing.status == Listing.Status.ACTIVE:
            title_changed = old_title != new_title
            price_swing = False
            if old_price_usd > Decimal("0"):
                pct_delta = abs(new_price_usd - old_price_usd) / old_price_usd
                price_swing = pct_delta > Decimal("0.50")
            if title_changed or price_swing:
                AuditLogService.record(
                    actor=owner,
                    action="listing.significant_edit",
                    target_type="listing",
                    target_id=str(listing.id),
                    metadata={
                        "title_changed": title_changed,
                        "old_price_usd": str(old_price_usd),
                        "new_price_usd": str(new_price_usd),
                    },
                    ip_hash=ip_hash,
                )
        bump_listings_feed_cache()
        return listing

    @classmethod
    @transaction.atomic
    def mark_sold(cls, *, owner, listing_id, ip_hash: str = "") -> Listing:
        listing = Listing.objects.select_for_update().filter(id=listing_id).first()
        if not listing:
            raise NotFoundError("Listing not found.")
        if listing.seller_id != owner.id:
            raise ForbiddenError("Only the owner can mark this listing as sold.")
        if listing.status not in (Listing.Status.ACTIVE, Listing.Status.HIDDEN):
            raise ValidationDomainError(f"Cannot mark a '{listing.status}' listing as sold.", code="INVALID_TRANSITION")
        listing.status = Listing.Status.SOLD
        listing.sold_at = timezone.now()
        listing.save(update_fields=["status", "sold_at", "updated_at"])
        bump_listings_feed_cache()
        AuditLogService.record(actor=owner, action="listing.marked_sold", target_type="listing", target_id=str(listing.id), ip_hash=ip_hash)
        return listing

    @classmethod
    @transaction.atomic
    def renew(cls, *, owner, listing_id, ip_hash: str = "") -> Listing:
        listing = Listing.objects.select_for_update().select_related("seller").filter(id=listing_id).first()
        if not listing:
            raise NotFoundError("Listing not found.")
        if listing.seller_id != owner.id:
            raise ForbiddenError("Only the owner can renew this listing.")
        if listing.status not in (Listing.Status.EXPIRED, Listing.Status.DRAFT):
            raise ValidationDomainError(f"Cannot renew a '{listing.status}' listing.", code="INVALID_TRANSITION")
        cls._ensure_publishable_seller(listing.seller, listing.allow_phone, listing.allow_telegram)
        cls._scan_keywords_or_raise(listing.title, listing.description, seller=owner, ip_hash=ip_hash)
        now = timezone.now()
        expire_days = int(getattr(settings, "LISTING_EXPIRE_DAYS", 30))
        listing.status = Listing.Status.ACTIVE
        listing.published_at = now
        listing.expires_at = now + timedelta(days=expire_days)
        listing.save(update_fields=["status", "published_at", "expires_at", "updated_at"])
        bump_listings_feed_cache()
        AuditLogService.record(actor=owner, action="listing.renewed", target_type="listing", target_id=str(listing.id), ip_hash=ip_hash)
        return listing

    @classmethod
    @transaction.atomic
    def soft_delete(cls, *, actor, listing_id, ip_hash: str = "") -> None:
        listing = Listing.objects.select_for_update().filter(id=listing_id).first()
        if not listing:
            raise NotFoundError("Listing not found.")
        is_mod = actor.role in (User.Role.MODERATOR, User.Role.ADMIN) or actor.is_superuser
        if listing.seller_id != actor.id and not is_mod:
            raise ForbiddenError("You cannot delete this listing.")
        listing.status = Listing.Status.REMOVED
        listing.deleted_at = timezone.now()
        listing.save(update_fields=["status", "deleted_at", "updated_at"])
        bump_listings_feed_cache()
        AuditLogService.record(actor=actor, action="listing.deleted", target_type="listing", target_id=str(listing.id), ip_hash=ip_hash)

    @staticmethod
    def hide_by_system(*, listing: Listing, reason: str) -> None:
        listing.status = Listing.Status.HIDDEN
        listing.save(update_fields=["status", "updated_at"])
        bump_listings_feed_cache()
        AuditLogService.record(actor=None, action="listing.auto_hidden", target_type="listing", target_id=str(listing.id), reason=reason)

    @staticmethod
    def hide_by_moderator(*, listing: Listing, actor, reason: str = "", ip_hash: str = "") -> None:
        listing.status = Listing.Status.HIDDEN
        listing.save(update_fields=["status", "updated_at"])
        bump_listings_feed_cache()
        AuditLogService.record(actor=actor, action="moderation.hide", target_type="listing", target_id=str(listing.id), reason=reason, ip_hash=ip_hash)

    @staticmethod
    def restore_by_moderator(*, listing: Listing, actor, reason: str = "", ip_hash: str = "") -> None:
        listing.status = Listing.Status.ACTIVE
        listing.deleted_at = None
        if not listing.expires_at or listing.expires_at <= timezone.now():
            listing.expires_at = timezone.now() + timedelta(days=int(getattr(settings, "LISTING_EXPIRE_DAYS", 30)))
        listing.save(update_fields=["status", "deleted_at", "expires_at", "updated_at"])
        bump_listings_feed_cache()
        AuditLogService.record(actor=actor, action="moderation.restore", target_type="listing", target_id=str(listing.id), reason=reason, ip_hash=ip_hash)

    @staticmethod
    def remove_by_moderator(*, listing: Listing, actor, reason: str = "", ip_hash: str = "") -> None:
        listing.status = Listing.Status.REMOVED
        listing.deleted_at = timezone.now()
        listing.save(update_fields=["status", "deleted_at", "updated_at"])
        bump_listings_feed_cache()
        AuditLogService.record(actor=actor, action="moderation.remove", target_type="listing", target_id=str(listing.id), reason=reason, ip_hash=ip_hash)

    @staticmethod
    def remove_all_for_user(*, user) -> int:
        now = timezone.now()
        count = Listing.objects.filter(seller=user).update(status=Listing.Status.REMOVED, deleted_at=now)
        if count > 0:
            bump_listings_feed_cache()
        return count

    @staticmethod
    def expire_overdue_listings() -> int:
        now = timezone.now()
        return Listing.objects.filter(status=Listing.Status.ACTIVE, expires_at__lte=now).update(status=Listing.Status.EXPIRED)


class ViewCountService:
    """Zero-DB-write-on-GET view counter with 15-min IP-hash dedupe & batch flush (A-06)."""

    @classmethod
    def record_view(cls, *, listing_id, ip_hash: str) -> dict:
        lid = str(listing_id)
        if not Listing.objects.filter(id=lid, status__in=(Listing.Status.ACTIVE, Listing.Status.SOLD)).exists():
            raise NotFoundError("Listing not found.")

        dedupe_key = f"view_dedupe:{lid}:{ip_hash}"
        ttl = int(getattr(settings, "VIEW_DEDUPE_TTL_SECONDS", 900))
        if not cache.add(dedupe_key, 1, timeout=ttl):
            return {"counted": False}

        deltas: dict[str, int] = dict(cache.get(_VIEW_DELTAS_KEY) or {})
        deltas[lid] = int(deltas.get(lid, 0)) + 1
        cache.set(_VIEW_DELTAS_KEY, deltas, timeout=86400)

        threshold = int(getattr(settings, "VIEW_AUTO_FLUSH_THRESHOLD", 1))
        if sum(deltas.values()) >= threshold:
            cls.flush_buffered_views()
        return {"counted": True}

    @classmethod
    def flush_buffered_views(cls) -> int:
        deltas: dict[str, int] = dict(cache.get(_VIEW_DELTAS_KEY) or {})
        if not deltas:
            return 0
        cache.delete(_VIEW_DELTAS_KEY)
        total = 0
        for lid, inc in deltas.items():
            if inc > 0:
                updated = Listing.all_objects.filter(id=lid).update(view_count=F("view_count") + inc)
                if updated:
                    total += inc
        return total


class ContactRevealService:
    """Rate-limited, captcha-guarded masked contact reveal honoring per-listing toggles (FR-07, G-01)."""

    @staticmethod
    def reveal(*, listing_id, client_ip: str, captcha_token: str | None = None) -> dict:
        ok_min, retry_m = SlidingWindowRateLimiter.allow(f"reveal_min:{client_ip}", limit=10, window_seconds=60)
        if not ok_min:
            raise RateLimitedError("Too many contact reveal requests. Please wait.", details={"retry_after": retry_m})
        ok_hr, retry_h = SlidingWindowRateLimiter.allow(f"reveal_hr:{client_ip}", limit=30, window_seconds=3600)
        if not ok_hr:
            raise RateLimitedError("Hourly contact reveal limit reached.", details={"retry_after": retry_h})
        if not get_captcha_adapter().verify(captcha_token, client_ip):
            raise ForbiddenError("Captcha verification failed.", code="CAPTCHA_FAILED")

        listing = Listing.objects.select_related("seller").filter(id=listing_id).first()
        if not listing or listing.status != Listing.Status.ACTIVE:
            raise NotFoundError("Active listing not found.")

        seller = listing.seller
        phone = seller.phone_e164 if listing.allow_phone else None
        telegram_username = seller.telegram_username if listing.allow_telegram else None
        Listing.all_objects.filter(id=listing.id).update(contact_reveal_count=F("contact_reveal_count") + 1)
        return {
            "phone_e164": phone,
            "tel_url": f"tel:{phone}" if phone else None,
            "telegram_username": telegram_username,
            "telegram_url": f"https://t.me/{telegram_username}" if telegram_username else None,
        }


class FavoriteService:
    @staticmethod
    def add(*, user, listing_id) -> bool:
        listing = Listing.objects.filter(id=listing_id).first()
        if not listing:
            raise NotFoundError("Listing not found.")
        _, created = Favorite.objects.get_or_create(user=user, listing=listing)
        return created

    @staticmethod
    def remove(*, user, listing_id) -> None:
        Favorite.objects.filter(user=user, listing_id=listing_id).delete()


def _send_expiry_reminders() -> int:
    from apps.accounts.telegram_bot import TelegramBotNotifier

    now = timezone.now()
    horizon = now + timedelta(days=3)
    due = (
        Listing.objects.select_related("seller")
        .filter(
            status=Listing.Status.ACTIVE,
            expires_at__isnull=False,
            expires_at__gt=now,
            expires_at__lte=horizon,
            expiry_reminded_at__isnull=True,
            seller__telegram_id__isnull=False,
        )
        .order_by("expires_at")[:100]
    )
    sent = 0
    base_url = getattr(settings, "FRONTEND_BASE_URL", "http://localhost:3000").rstrip("/")
    for listing in due:
        ok = TelegramBotNotifier.send_message(
            listing.seller.telegram_id,
            f"ទំនិញ \"{listing.title}\" ជិតផុតកំណត់ក្នុង 3 ថ្ងៃទៀត។ ចុចបន្តអាយុ 30 ថ្ងៃឥតគិតថ្លៃ៖ {base_url}/me/listings",
        )
        if ok:
            listing.expiry_reminded_at = now
            listing.save(update_fields=["expiry_reminded_at", "updated_at"])
            sent += 1
    return sent


ListingLifecycleService.send_expiry_reminders = staticmethod(_send_expiry_reminders)  # type: ignore[attr-defined]


class SavedSearchService:
    """Saved search alerts (cap 5/user, 15 for verified phone; max 1 Telegram alert/hour)."""

    _ALLOWED_KEYS = {"q", "category", "location", "min_price", "max_price", "condition", "price_type", "sort"}

    @staticmethod
    def serialize(obj: SavedSearch) -> dict:
        return {
            "id": str(obj.id),
            "name": obj.name,
            "query_params": obj.query_params or {},
            "is_active": obj.is_active,
            "last_notified_at": obj.last_notified_at.isoformat() if obj.last_notified_at else None,
            "created_at": obj.created_at.isoformat(),
        }

    @staticmethod
    def list_for_user(user) -> list[SavedSearch]:
        return list(SavedSearch.objects.filter(user=user).order_by("-created_at"))

    @classmethod
    def create(cls, *, user, name: str, query_params: dict) -> SavedSearch:
        limit = (
            int(getattr(settings, "SAVED_SEARCH_LIMIT_VERIFIED", 15))
            if getattr(user, "is_phone_verified", False)
            else int(getattr(settings, "SAVED_SEARCH_LIMIT_MEMBER", 5))
        )
        if SavedSearch.objects.filter(user=user).count() >= limit:
            raise RateLimitedError(
                f"Saved search limit reached ({limit} max for your account tier).",
                code="SAVED_SEARCH_LIMIT_REACHED",
            )
        clean_name = normalize_khmer_text(name)[:120]
        if not clean_name:
            raise ValidationDomainError("Saved search name is required.", code="INVALID_NAME")
        clean_params = {
            k: str(v).strip()[:120]
            for k, v in (query_params or {}).items()
            if k in cls._ALLOWED_KEYS and v is not None and str(v).strip() != ""
        }
        if not clean_params:
            raise ValidationDomainError("At least one search filter or keyword is required.", code="EMPTY_QUERY")
        return SavedSearch.objects.create(user=user, name=clean_name, query_params=clean_params)

    @staticmethod
    def delete(*, user, search_id) -> None:
        obj = SavedSearch.objects.filter(id=search_id).first()
        if not obj:
            raise NotFoundError("Saved search not found.")
        if obj.user_id != user.id:
            raise ForbiddenError("You can only delete your own saved searches.")
        obj.delete()

    @classmethod
    def dispatch_alerts(cls) -> int:
        from urllib.parse import urlencode

        from apps.accounts.telegram_bot import TelegramBotNotifier
        from apps.search.adapters import SearchQuery, get_search_adapter

        from django.db.models import Q

        now = timezone.now()
        throttle_cutoff = now - timedelta(hours=1)
        candidates = list(
            SavedSearch.objects.select_related("user")
            .filter(is_active=True, user__telegram_id__isnull=False, user__status=User.Status.ACTIVE)
            .filter(Q(last_notified_at__isnull=True) | Q(last_notified_at__lte=throttle_cutoff))
            .order_by("last_notified_at")[:100]
        )
        if not candidates:
            return 0
        oldest_since = min((s.last_notified_at or s.created_at) for s in candidates)
        if not Listing.objects.filter(status=Listing.Status.ACTIVE, published_at__gt=oldest_since).exists():
            return 0

        adapter = get_search_adapter()
        base_url = getattr(settings, "FRONTEND_BASE_URL", "http://localhost:3000").rstrip("/")
        sent = 0
        for saved in candidates:
            qp = saved.query_params or {}
            since = saved.last_notified_at or saved.created_at
            res = adapter.search(
                SearchQuery(
                    q=qp.get("q", ""),
                    category_slug_or_id=qp.get("category"),
                    location_slug_or_id=qp.get("location"),
                    min_price=qp.get("min_price"),
                    max_price=qp.get("max_price"),
                    condition=qp.get("condition"),
                    price_type=qp.get("price_type"),
                    sort="newest",
                    published_after=since,
                    limit=5,
                    include_total_count=False,
                    include_featured=False,
                )
            )
            new_matches = [item for item in res.items if item.published_at and item.published_at > since]
            if not new_matches:
                continue
            search_url = f"{base_url}/search?{urlencode(qp)}"
            titles = "\n".join(f"- {m.title} (${m.price_normalized_usd})" for m in new_matches[:3])
            ok = TelegramBotNotifier.send_message(
                saved.user.telegram_id,
                f"មានទំនិញថ្មី {len(new_matches)} មុខត្រូវនឹង \"{saved.name}\":\n{titles}\n{search_url}",
            )
            if ok:
                saved.last_notified_at = now
                saved.save(update_fields=["last_notified_at", "updated_at"])
                sent += 1
        return sent


class CategoryAdminService:
    """Super-Admin CRUD service for marketplace categories with cache invalidation & audit logs."""

    @staticmethod
    def _slugify_ascii(raw: str) -> str:
        import re

        val = re.sub(r"[^a-z0-9]+", "-", (raw or "").strip().lower()).strip("-")
        return val[:80].rstrip("-")

    @classmethod
    def _serialize(cls, cat: Category, listing_count: int = 0) -> dict:
        return {
            "id": str(cat.id),
            "parent_id": str(cat.parent_id) if cat.parent_id else None,
            "slug": cat.slug,
            "name_km": cat.name_km,
            "name_en": cat.name_en,
            "icon": cat.icon,
            "sort_order": cat.sort_order,
            "attribute_schema": cat.attribute_schema or {},
            "is_active": cat.is_active,
            "listing_count": listing_count,
        }

    @classmethod
    def list_all(cls) -> list[dict]:
        from django.db.models import Count, Q

        cats = (
            Category.objects.annotate(
                active_listing_count=Count(
                    "listings",
                    filter=Q(listings__status=Listing.Status.ACTIVE, listings__deleted_at__isnull=True),
                )
            )
            .order_by("sort_order", "name_en")
        )
        return [cls._serialize(c, listing_count=c.active_listing_count) for c in cats]

    @classmethod
    @transaction.atomic
    def create_category(
        cls,
        *,
        actor,
        name_km: str,
        name_en: str,
        slug: str = "",
        parent_id=None,
        icon: str = "grid",
        sort_order: int = 0,
        is_active: bool = True,
        ip_hash: str = "",
    ) -> dict:
        import re

        clean_km = normalize_khmer_text(name_km)[:120]
        clean_en = normalize_khmer_text(name_en)[:120]
        if not clean_km or not clean_en:
            raise ValidationDomainError(
                "Both Khmer and English category names are required.",
                code="INVALID_CATEGORY_NAME",
            )
        clean_slug = cls._slugify_ascii(slug or clean_en)
        if not clean_slug or not re.match(r"^[a-z0-9]+(?:-[a-z0-9]+)*$", clean_slug):
            raise ValidationDomainError(
                "Category slug must contain lowercase letters, numbers, and hyphens only.",
                code="INVALID_CATEGORY_SLUG",
            )
        if Category.objects.filter(slug=clean_slug).exists():
            raise ConflictError("A category with this slug already exists.", code="CATEGORY_SLUG_TAKEN")

        parent = None
        if parent_id is not None:
            parent = Category.objects.filter(id=parent_id).first()
            if not parent:
                raise NotFoundError("Parent category not found.")
            if parent.parent_id is not None:
                raise ValidationDomainError(
                    "Subcategories can only be nested under a root category.",
                    code="INVALID_CATEGORY_PARENT",
                )

        from .hierarchy import invalidate_hierarchy_caches

        cat = Category.objects.create(
            parent=parent,
            slug=clean_slug,
            name_km=clean_km,
            name_en=clean_en,
            icon=(icon or "grid").strip()[:64],
            sort_order=max(0, min(999, int(sort_order))),
            is_active=bool(is_active),
            attribute_schema={"fields": {}},
        )
        invalidate_hierarchy_caches()
        bump_listings_feed_cache()
        AuditLogService.record(
            actor=actor,
            action="admin.category_created",
            target_type="category",
            target_id=str(cat.id),
            metadata={"slug": cat.slug, "parent_id": str(cat.parent_id) if cat.parent_id else None},
            ip_hash=ip_hash,
        )
        return cls._serialize(cat, listing_count=0)

    @classmethod
    @transaction.atomic
    def update_category(
        cls,
        *,
        actor,
        category_id,
        name_km: str | None = None,
        name_en: str | None = None,
        slug: str | None = None,
        parent_id=None,
        clear_parent: bool = False,
        icon: str | None = None,
        sort_order: int | None = None,
        is_active: bool | None = None,
        ip_hash: str = "",
    ) -> dict:
        import re

        cat = Category.objects.select_for_update().filter(id=category_id).first()
        if not cat:
            raise NotFoundError("Category not found.")

        updates: list[str] = ["updated_at"]
        if name_km is not None:
            clean_km = normalize_khmer_text(name_km)[:120]
            if not clean_km:
                raise ValidationDomainError("Khmer name cannot be empty.", code="INVALID_CATEGORY_NAME")
            cat.name_km = clean_km
            updates.append("name_km")
        if name_en is not None:
            clean_en = normalize_khmer_text(name_en)[:120]
            if not clean_en:
                raise ValidationDomainError("English name cannot be empty.", code="INVALID_CATEGORY_NAME")
            cat.name_en = clean_en
            updates.append("name_en")
        if slug is not None:
            clean_slug = cls._slugify_ascii(slug)
            if not clean_slug or not re.match(r"^[a-z0-9]+(?:-[a-z0-9]+)*$", clean_slug):
                raise ValidationDomainError(
                    "Category slug must contain lowercase letters, numbers, and hyphens only.",
                    code="INVALID_CATEGORY_SLUG",
                )
            if Category.objects.filter(slug=clean_slug).exclude(id=cat.id).exists():
                raise ConflictError("A category with this slug already exists.", code="CATEGORY_SLUG_TAKEN")
            cat.slug = clean_slug
            updates.append("slug")
        if clear_parent:
            cat.parent = None
            updates.append("parent")
        elif parent_id is not None:
            if str(parent_id) == str(cat.id):
                raise ValidationDomainError("A category cannot be its own parent.", code="INVALID_CATEGORY_PARENT")
            if cat.children.exists():
                raise ValidationDomainError(
                    "A category with subcategories cannot be moved under another category.",
                    code="INVALID_CATEGORY_PARENT",
                )
            parent = Category.objects.filter(id=parent_id).first()
            if not parent:
                raise NotFoundError("Parent category not found.")
            if parent.parent_id is not None:
                raise ValidationDomainError(
                    "Subcategories can only be nested under a root category.",
                    code="INVALID_CATEGORY_PARENT",
                )
            cat.parent = parent
            updates.append("parent")
        if icon is not None:
            cat.icon = (icon.strip() or "grid")[:64]
            updates.append("icon")
        if sort_order is not None:
            cat.sort_order = max(0, min(999, int(sort_order)))
            updates.append("sort_order")
        if is_active is not None:
            cat.is_active = bool(is_active)
            updates.append("is_active")

        from .hierarchy import invalidate_hierarchy_caches

        cat.save(update_fields=list(dict.fromkeys(updates)))
        invalidate_hierarchy_caches()
        bump_listings_feed_cache()
        AuditLogService.record(
            actor=actor,
            action="admin.category_updated",
            target_type="category",
            target_id=str(cat.id),
            metadata={"slug": cat.slug, "is_active": cat.is_active},
            ip_hash=ip_hash,
        )
        count = Listing.objects.filter(category=cat, status=Listing.Status.ACTIVE).count()
        return cls._serialize(cat, listing_count=count)
