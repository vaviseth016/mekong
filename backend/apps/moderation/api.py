"""Moderation API routes: report submission, admin queue, actions, and blocklist."""

from __future__ import annotations

from uuid import UUID

from ninja import Router, Schema

from apps.accounts.auth import AuthBearer, require_moderator
from apps.common.security import get_trusted_client_ip, hash_ip

from .models import BlockedIdentifier, Report
from .services import BlocklistService, ModerationService

router = Router()


class ReportIn(Schema):
    reason: str
    details: str = ""


class ModerationActionIn(Schema):
    action: str
    reason: str = ""
    block_seller_contacts: bool = False


class BlocklistIn(Schema):
    identifier_type: str
    value: str
    reason: str = ""
    expires_in_days: int | None = None


@router.post("/listings/{listing_id}/report", auth=AuthBearer())
def report_listing(request, listing_id: UUID, payload: ReportIn):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    report, auto_hidden = ModerationService.submit_report(
        reporter=request.auth,
        listing_id=listing_id,
        reason=payload.reason,
        details=payload.details,
        ip_hash=ip_hash,
    )
    return {
        "id": str(report.id),
        "listing_id": str(report.listing_id),
        "reason": report.reason,
        "status": report.status,
        "auto_hidden": auto_hidden,
    }


@router.get("/admin/reports", auth=AuthBearer())
def list_reports(request, status: str = "open"):
    require_moderator(request.auth)
    qs = Report.objects.select_related("listing", "reporter").order_by("-created_at")
    if status and status != "all":
        qs = qs.filter(status=status)
    return {
        "items": [
            {
                "id": str(r.id),
                "listing_id": str(r.listing_id),
                "listing_title": r.listing.title,
                "listing_canonical_path": r.listing.canonical_path,
                "listing_status": r.listing.status,
                "reporter_id": str(r.reporter_id),
                "reason": r.reason,
                "details": r.details,
                "status": r.status,
                "created_at": r.created_at.isoformat(),
            }
            for r in qs[:100]
        ]
    }


@router.get("/admin/listings", auth=AuthBearer())
def admin_list_listings(request, q: str = "", status: str = "all", limit: int = 50):
    from django.db.models import Q

    from apps.common.text import normalize_khmer_text
    from apps.listings.models import Listing

    require_moderator(request.auth)
    qs = Listing.all_objects.select_related("seller").order_by("-created_at")
    if status and status != "all":
        qs = qs.filter(status=status)
    norm_q = normalize_khmer_text(q or "")[:100]
    if norm_q:
        qs = qs.filter(
            Q(title__icontains=norm_q)
            | Q(short_code__icontains=norm_q)
            | Q(seller__email__icontains=norm_q)
            | Q(seller__display_name__icontains=norm_q)
        )
    clamped = max(1, min(int(limit or 50), 100))
    return {
        "items": [
            {
                "id": str(lst.id),
                "short_code": lst.short_code,
                "title": lst.title,
                "canonical_path": lst.canonical_path,
                "price_amount": str(lst.price_amount),
                "currency": lst.currency,
                "status": lst.status,
                "seller_name": lst.seller.display_name,
                "seller_email": lst.seller.email,
                "view_count": lst.view_count,
                "created_at": lst.created_at.isoformat(),
            }
            for lst in qs[:clamped]
        ]
    }


@router.post("/admin/listings/{listing_id}/action", auth=AuthBearer())
def admin_listing_action(request, listing_id: UUID, payload: ModerationActionIn):
    require_moderator(request.auth)
    ip_hash = hash_ip(get_trusted_client_ip(request))
    return ModerationService.perform_listing_action(
        actor=request.auth,
        listing_id=listing_id,
        action=payload.action,
        reason=payload.reason,
        block_seller_contacts=payload.block_seller_contacts,
        ip_hash=ip_hash,
    )


@router.get("/admin/blocklist", auth=AuthBearer())
def list_blocklist(request):
    require_moderator(request.auth)
    items = BlockedIdentifier.objects.order_by("-created_at")[:200]
    return {
        "items": [
            {
                "id": str(b.id),
                "identifier_type": b.identifier_type,
                "value_normalized": b.value_normalized,
                "reason": b.reason,
                "expires_at": b.expires_at.isoformat() if b.expires_at else None,
                "created_at": b.created_at.isoformat(),
            }
            for b in items
        ]
    }


@router.post("/admin/blocklist", auth=AuthBearer())
def add_blocklist(request, payload: BlocklistIn):
    require_moderator(request.auth)
    ip_hash = hash_ip(get_trusted_client_ip(request))
    obj = BlocklistService.add_block(
        actor=request.auth,
        identifier_type=payload.identifier_type,
        value=payload.value,
        reason=payload.reason,
        expires_in_days=payload.expires_in_days,
        ip_hash=ip_hash,
    )
    return {
        "id": str(obj.id),
        "identifier_type": obj.identifier_type,
        "value_normalized": obj.value_normalized,
        "reason": obj.reason,
        "expires_at": obj.expires_at.isoformat() if obj.expires_at else None,
    }


@router.delete("/admin/blocklist/{block_id}", auth=AuthBearer())
def delete_blocklist(request, block_id: UUID):
    require_moderator(request.auth)
    ip_hash = hash_ip(get_trusted_client_ip(request))
    BlocklistService.remove_block(actor=request.auth, block_id=block_id, ip_hash=ip_hash)
    return {"deleted": True}


@router.get("/admin/overview", auth=AuthBearer())
def admin_overview(request):
    from datetime import timedelta

    from django.core.cache import cache
    from django.db.models import Count, Q, Sum
    from django.utils import timezone

    from apps.accounts.models import User
    from apps.chat.models import Conversation
    from apps.listings.models import Listing
    from apps.promotions.models import BoostOrder

    require_moderator(request.auth)
    cache_key = "admin:overview:v2"
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    since_7d = timezone.now() - timedelta(days=7)
    revenue = (
        BoostOrder.objects.filter(status__in=[BoostOrder.Status.APPROVED, BoostOrder.Status.EXPIRED]).aggregate(
            total=Sum("amount_usd")
        )["total"]
        or 0
    )
    user_stats = User.objects.filter(status=User.Status.ACTIVE).aggregate(
        total=Count("id"),
        verified_phone=Count("id", filter=Q(phone_verified_at__isnull=False)),
        new_7d=Count("id", filter=Q(created_at__gte=since_7d)),
    )
    listing_stats = Listing.objects.aggregate(
        active=Count("id", filter=Q(status=Listing.Status.ACTIVE)),
        total=Count("id"),
        new_7d=Count("id", filter=Q(created_at__gte=since_7d)),
    )
    payload = {
        "active_listings": int(listing_stats["active"] or 0),
        "total_listings": int(listing_stats["total"] or 0),
        "new_listings_7d": int(listing_stats["new_7d"] or 0),
        "open_reports": Report.objects.filter(status=Report.Status.OPEN).count(),
        "pending_boosts": BoostOrder.objects.filter(status=BoostOrder.Status.PENDING).count(),
        "approved_boost_revenue_usd": str(revenue),
        "total_users": int(user_stats["total"] or 0),
        "new_users_7d": int(user_stats["new_7d"] or 0),
        "verified_phone_users": int(user_stats["verified_phone"] or 0),
        "active_conversations": Conversation.objects.filter(status=Conversation.Status.ACTIVE).count(),
    }
    cache.set(cache_key, payload, timeout=30)
    return payload


@router.get("/admin/audit-logs", auth=AuthBearer())
def admin_audit_logs(request, limit: int = 100, q: str = "", action: str = ""):
    from django.db.models import Q

    from .models import AuditLog

    require_moderator(request.auth)
    clamped = max(1, min(int(limit or 100), 200))
    logs = AuditLog.objects.select_related("actor").order_by("-created_at")
    if action and action.strip():
        logs = logs.filter(action__icontains=action.strip()[:80])
    if q and q.strip():
        term = q.strip()[:100]
        logs = logs.filter(
            Q(action__icontains=term)
            | Q(reason__icontains=term)
            | Q(target_id__icontains=term)
            | Q(actor__email__icontains=term)
            | Q(actor__display_name__icontains=term)
        )
    logs = logs[:clamped]
    return {
        "items": [
            {
                "id": str(log.id),
                "actor_name": log.actor.display_name if log.actor else "System",
                "actor_email": log.actor.email if log.actor else None,
                "action": log.action,
                "target_type": log.target_type,
                "target_id": log.target_id,
                "reason": log.reason,
                "metadata": log.metadata,
                "created_at": log.created_at.isoformat(),
            }
            for log in logs
        ]
    }
