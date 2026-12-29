"""Health check endpoints (/api/v1/health/live and /api/v1/health/ready)."""

from __future__ import annotations

from django.core.cache import cache
from django.db import connection
from ninja import Router

router = Router()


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

    from django.http import JsonResponse

    return JsonResponse({"status": "ok" if status_code == 200 else "degraded", "checks": checks}, status=status_code)
