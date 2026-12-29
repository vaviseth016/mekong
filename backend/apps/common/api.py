"""Health checks (/api/v1/health/*) and secured maintenance cron endpoint."""

from __future__ import annotations

import hmac

from django.conf import settings
from django.core.cache import cache
from django.core.management import call_command
from django.db import connection
from django.http import JsonResponse
from ninja import Router, Schema

from apps.common.exceptions import ForbiddenError, NotFoundError

router = Router()
maintenance_router = Router()


@router.get("/live")
def health_live(request):
    return {"status": "ok"}


@router.get("/ready")
def health_ready(request):
    checks: dict[str, str] = {}
    status_code = 200
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        checks["database"] = "ok"
    except Exception:
        checks["database"] = "error"
        status_code = 503

    try:
        cache.set("_mekong_health", "1", timeout=10)
        checks["cache"] = "ok" if cache.get("_mekong_health") == "1" else "error"
        if checks["cache"] != "ok":
            status_code = 503
    except Exception:
        checks["cache"] = "error"
        status_code = 503

    return JsonResponse(
        {"status": "ok" if status_code == 200 else "degraded", "checks": checks},
        status=status_code,
    )


class MaintenanceRunIn(Schema):
    scope: str = "hourly"  # "hourly" | "daily" | "all"


@maintenance_router.post("/internal/maintenance/run")
def run_maintenance(request, payload: MaintenanceRunIn):
    expected = getattr(settings, "MAINTENANCE_CRON_SECRET", "")
    if not expected:
        raise NotFoundError("Maintenance endpoint is not enabled.")
    provided = request.headers.get("X-Maintenance-Secret", "")
    if not provided or not hmac.compare_digest(provided, expected):
        raise ForbiddenError("Invalid maintenance secret.", code="INVALID_CRON_SECRET")

    from apps.listings.services import ListingLifecycleService, SavedSearchService
    from apps.promotions.services import BoostService

    scope = (payload.scope or "hourly").lower()
    results: dict = {"scope": scope}

    if scope in ("hourly", "all"):
        results["expired_boosts"] = BoostService.expire_boosts()
        results["saved_search_alerts"] = SavedSearchService.dispatch_alerts()
        call_command("flush_view_counts")
        results["flushed_views"] = True

    if scope in ("daily", "all"):
        call_command("expire_listings")
        results["expired_listings"] = True
        results["expiry_reminders"] = ListingLifecycleService.send_expiry_reminders()
        call_command("cleanup_orphan_media")
        results["cleaned_orphan_media"] = True

    return results
