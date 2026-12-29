"""Security headers middleware for Django responses."""

from __future__ import annotations

from django.conf import settings


class SecurityHeadersMiddleware:
    """Attach hardened security headers to every HTTP response."""

    def __init__(self, get_response) -> None:
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        response.setdefault("X-Content-Type-Options", "nosniff")
        response.setdefault("X-Frame-Options", "DENY")
        response.setdefault("Referrer-Policy", getattr(settings, "REFERRER_POLICY", "strict-origin-when-cross-origin"))
        response.setdefault("Permissions-Policy", getattr(settings, "PERMISSIONS_POLICY", "camera=(), microphone=(), geolocation=()"))
        if not request.path.startswith(f"/{getattr(settings, 'DJANGO_ADMIN_PATH', 'admin/')}"):
            csp = getattr(settings, "CONTENT_SECURITY_POLICY", "")
            if csp:
                response.setdefault("Content-Security-Policy", csp)
        return response
