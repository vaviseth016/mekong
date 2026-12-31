"""Root Django Ninja API mounted at /api/v1/ with consistent JSON error envelopes."""

from __future__ import annotations

import logging

from django.conf import settings
from django.core.exceptions import PermissionDenied, ValidationError as DjangoValidationError
from ninja import NinjaAPI
from ninja.errors import HttpError, ValidationError as NinjaValidationError

from apps.accounts.api import router as accounts_router
from apps.chat.api import router as chat_router
from apps.common.api import maintenance_router, router as health_router
from apps.common.exceptions import MekongError
from apps.listings.api import router as listings_router
from apps.media.api import router as media_router
from apps.moderation.api import router as moderation_router
from apps.promotions.api import router as promotions_router

logger = logging.getLogger(__name__)

api = NinjaAPI(
    version="1.0.0",
    title="Mekong (មេគង្គ) API",
    description="Stateless modular monolith API for Mekong Cambodia C2C marketplace.",
    urls_namespace="api_v1",
    docs_url="/docs" if settings.DEBUG else None,
    openapi_url="/openapi.json" if settings.DEBUG else None,
)


def _error_response(request, status: int, code: str, message: str, details: dict | list | None = None):
    payload: dict = {"error": {"code": code, "message": message}}
    if details is not None:
        payload["error"]["details"] = details
    return api.create_response(request, payload, status=status)


@api.exception_handler(MekongError)
def handle_mekong_error(request, exc: MekongError):
    return _error_response(request, exc.status_code, exc.code, exc.message, exc.details)


@api.exception_handler(HttpError)
def handle_http_error(request, exc: HttpError):
    return _error_response(request, exc.status_code, f"HTTP_{exc.status_code}", str(exc.message))


@api.exception_handler(NinjaValidationError)
def handle_ninja_validation_error(request, exc: NinjaValidationError):
    return _error_response(request, 422, "VALIDATION_ERROR", "Invalid request payload.", exc.errors)


@api.exception_handler(DjangoValidationError)
def handle_django_validation_error(request, exc: DjangoValidationError):
    details = exc.message_dict if hasattr(exc, "message_dict") else list(exc.messages)
    return _error_response(request, 400, "VALIDATION_ERROR", "Validation failed.", details)


@api.exception_handler(PermissionDenied)
def handle_permission_denied(request, exc: PermissionDenied):
    return _error_response(request, 403, "FORBIDDEN", str(exc) or "Permission denied.")


@api.exception_handler(Exception)
def handle_unexpected_error(request, exc: Exception):
    logger.exception("Unhandled API exception: %s", type(exc).__name__)
    return _error_response(request, 500, "INTERNAL_ERROR", "An unexpected error occurred.")


api.add_router("/health", health_router, tags=["health"])
api.add_router("", maintenance_router, tags=["internal"])
api.add_router("", accounts_router, tags=["accounts"])
api.add_router("", listings_router, tags=["listings"])
api.add_router("", media_router, tags=["media"])
api.add_router("", moderation_router, tags=["moderation"])
api.add_router("", promotions_router, tags=["promotions"])
api.add_router("/chat", chat_router, tags=["chat"])
