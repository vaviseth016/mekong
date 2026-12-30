"""JWT & HttpOnly Cookie authentication dependencies with cached token_version checks (A-01)."""

from __future__ import annotations

import jwt
from django.conf import settings
from django.core.cache import cache
from ninja.security import HttpBearer

from apps.common.exceptions import ForbiddenError, UnauthorizedError

from .models import User

TOKEN_VERSION_CACHE_TTL = 300
ME_CACHE_TTL = 60


def token_version_cache_key(user_id) -> str:
    return f"auth:tv:{user_id}"


def me_cache_key(user_id) -> str:
    return f"auth:me:v1:{user_id}"


def invalidate_cached_me(user_id) -> None:
    cache.delete(me_cache_key(user_id))


def set_cached_me(user: User, serialized: dict) -> None:
    cache.set(
        me_cache_key(user.id),
        {"tv": int(user.token_version), "status": user.status, "data": serialized},
        timeout=ME_CACHE_TTL,
    )


def get_cached_user_state(user_id: str) -> tuple[int, str] | None:
    key = token_version_cache_key(user_id)
    cached = cache.get(key)
    if cached is not None:
        return cached
    user = User.objects.filter(id=user_id).only("token_version", "status").first()
    if user is None:
        return None
    state = (user.token_version, user.status)
    cache.set(key, state, timeout=TOKEN_VERSION_CACHE_TTL)
    return state


def set_cached_user_state(user: User) -> None:
    cache.set(token_version_cache_key(user.id), (user.token_version, user.status), timeout=TOKEN_VERSION_CACHE_TTL)
    invalidate_cached_me(user.id)


def extract_access_token(request) -> str | None:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:].strip() or None
    return request.COOKIES.get(settings.AUTH_ACCESS_COOKIE_NAME) or None


def resolve_cached_me_payload(request) -> tuple[dict | None, User | None]:
    """Validate access token and return (cached_dict, None) with 0 DB queries on cache hit."""
    token = extract_access_token(request)
    if not token:
        raise UnauthorizedError("Authentication required.", code="AUTH_REQUIRED")
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Invalid or expired access token.", code="INVALID_TOKEN") from exc

    if payload.get("typ") != "access":
        raise UnauthorizedError("Invalid token type.", code="INVALID_TOKEN")

    user_id = payload.get("sub")
    tv = payload.get("tv")
    if not user_id or tv is None:
        raise UnauthorizedError("Malformed token payload.", code="INVALID_TOKEN")

    state = get_cached_user_state(user_id)
    if state is None:
        raise UnauthorizedError("User not found.", code="INVALID_TOKEN")
    current_tv, current_status = state
    if current_status != User.Status.ACTIVE or int(tv) != int(current_tv):
        raise UnauthorizedError("Session has been revoked.", code="SESSION_REVOKED")

    cached_entry = cache.get(me_cache_key(user_id))
    if (
        isinstance(cached_entry, dict)
        and int(cached_entry.get("tv", -1)) == int(current_tv)
        and cached_entry.get("status") == User.Status.ACTIVE
        and isinstance(cached_entry.get("data"), dict)
    ):
        return cached_entry["data"], None

    user = User.objects.filter(id=user_id, status=User.Status.ACTIVE).first()
    if not user:
        raise UnauthorizedError("User is inactive or suspended.", code="SESSION_REVOKED")
    return None, user


def decode_and_verify_access_token(token: str) -> User:
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Invalid or expired access token.", code="INVALID_TOKEN") from exc

    if payload.get("typ") != "access":
        raise UnauthorizedError("Invalid token type.", code="INVALID_TOKEN")

    user_id = payload.get("sub")
    tv = payload.get("tv")
    if not user_id or tv is None:
        raise UnauthorizedError("Malformed token payload.", code="INVALID_TOKEN")

    state = get_cached_user_state(user_id)
    if state is None:
        raise UnauthorizedError("User not found.", code="INVALID_TOKEN")
    current_tv, current_status = state
    if current_status != User.Status.ACTIVE or int(tv) != int(current_tv):
        raise UnauthorizedError("Session has been revoked.", code="SESSION_REVOKED")

    user = User.objects.filter(id=user_id, status=User.Status.ACTIVE).first()
    if not user:
        raise UnauthorizedError("User is inactive or suspended.", code="SESSION_REVOKED")
    return user


def resolve_user_from_request(request, bearer_token: str | None = None) -> User:
    token = bearer_token or request.COOKIES.get(settings.AUTH_ACCESS_COOKIE_NAME)
    if not token:
        raise UnauthorizedError("Authentication required.", code="AUTH_REQUIRED")
    return decode_and_verify_access_token(token)


class AuthBearer(HttpBearer):
    """Accepts Authorization: Bearer <jwt> OR HttpOnly access cookie."""

    def __call__(self, request):
        auth_header = request.headers.get("Authorization", "")
        token = None
        if auth_header.startswith("Bearer "):
            token = auth_header[7:].strip()
        elif settings.AUTH_ACCESS_COOKIE_NAME in request.COOKIES:
            token = request.COOKIES.get(settings.AUTH_ACCESS_COOKIE_NAME)
        if not token:
            return None
        return self.authenticate(request, token)

    def authenticate(self, request, token: str):
        return decode_and_verify_access_token(token)


class OptionalAuthBearer(AuthBearer):
    """Optional auth returning User when authenticated, or None on public endpoints without 401."""

    def __call__(self, request):
        auth_header = request.headers.get("Authorization", "")
        token = None
        if auth_header.startswith("Bearer "):
            token = auth_header[7:].strip()
        elif settings.AUTH_ACCESS_COOKIE_NAME in request.COOKIES:
            token = request.COOKIES.get(settings.AUTH_ACCESS_COOKIE_NAME)
        if not token:
            return None
        try:
            return decode_and_verify_access_token(token)
        except UnauthorizedError:
            return None


def get_optional_user(request) -> User | None:
    """Resolve authenticated user if a valid Bearer/cookie token is present, else None."""
    auth_header = request.headers.get("Authorization", "")
    token = None
    if auth_header.startswith("Bearer "):
        token = auth_header[7:].strip()
    elif settings.AUTH_ACCESS_COOKIE_NAME in request.COOKIES:
        token = request.COOKIES.get(settings.AUTH_ACCESS_COOKIE_NAME)
    if not token:
        return None
    try:
        return decode_and_verify_access_token(token)
    except UnauthorizedError:
        return None


def require_moderator(user: User) -> None:
    if user.role not in (User.Role.MODERATOR, User.Role.ADMIN) and not user.is_superuser:
        raise ForbiddenError("Moderator privileges required.", code="MODERATOR_REQUIRED")


def require_admin(user: User) -> None:
    if user.role != User.Role.ADMIN and not user.is_superuser:
        raise ForbiddenError("Admin privileges required.", code="ADMIN_REQUIRED")
