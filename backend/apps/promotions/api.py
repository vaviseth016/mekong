"""Promotions & Boosts API router."""

from __future__ import annotations

from uuid import UUID

from django.http import JsonResponse
from ninja import File, Form, Router, Schema
from ninja.files import UploadedFile

from apps.accounts.auth import AuthBearer, require_moderator
from apps.common.security import get_trusted_client_ip, hash_ip

from .models import BoostOrder
from .services import BoostService, serialize_boost_order

router = Router()


class BoostReviewIn(Schema):
    action: str  # "approve" | "reject"
    reason: str = ""


@router.get("/boosts/packages")
def list_boost_packages(request):
    return BoostService.list_packages()


@router.post("/boosts/orders", auth=AuthBearer())
def create_boost_order(
    request,
    listing_id: UUID = Form(...),
    package_type: str = Form(...),
    file: UploadedFile = File(...),
):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    order = BoostService.create_order(
        seller=request.auth,
        listing_id=listing_id,
        package_type=package_type,
        slip_bytes=file.read(),
        ip_hash=ip_hash,
    )
    order = BoostOrder.objects.select_related("listing", "seller").get(id=order.id)
    return JsonResponse(serialize_boost_order(order), status=201)


@router.get("/me/boosts/", auth=AuthBearer())
def my_boost_orders(request):
    qs = (
        BoostOrder.objects.filter(seller=request.auth)
        .select_related("listing", "seller")
        .order_by("-created_at")[:50]
    )
    return {"items": [serialize_boost_order(o) for o in qs]}


@router.get("/admin/boosts", auth=AuthBearer())
def admin_list_boosts(request, status: str = "pending"):
    require_moderator(request.auth)
    qs = BoostOrder.objects.select_related("listing", "seller").order_by("-created_at")
    if status and status != "all":
        qs = qs.filter(status=status)
    return {"items": [serialize_boost_order(o) for o in qs[:100]]}


@router.post("/admin/boosts/{order_id}/action", auth=AuthBearer())
def admin_review_boost(request, order_id: UUID, payload: BoostReviewIn):
    require_moderator(request.auth)
    ip_hash = hash_ip(get_trusted_client_ip(request))
    order = BoostService.review_order(
        actor=request.auth,
        order_id=order_id,
        action=payload.action,
        reason=payload.reason,
        ip_hash=ip_hash,
    )
    return serialize_boost_order(order)


@router.get("/admin/boosts/{order_id}/slip", auth=AuthBearer())
def admin_get_boost_slip(request, order_id: UUID):
    require_moderator(request.auth)
    return BoostService.get_slip_response(order_id)
