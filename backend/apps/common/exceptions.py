"""Domain exceptions mapped cleanly to structured HTTP JSON responses."""

from __future__ import annotations


class MekongError(Exception):
    """Base domain exception."""

    status_code: int = 400
    code: str = "BAD_REQUEST"

    def __init__(
        self,
        message: str,
        *,
        code: str | None = None,
        status_code: int | None = None,
        details: dict | list | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        if code is not None:
            self.code = code
        if status_code is not None:
            self.status_code = status_code
        self.details = details


class ValidationDomainError(MekongError):
    status_code = 400
    code = "VALIDATION_ERROR"


class UnauthorizedError(MekongError):
    status_code = 401
    code = "UNAUTHORIZED"


class ForbiddenError(MekongError):
    status_code = 403
    code = "FORBIDDEN"


class NotFoundError(MekongError):
    status_code = 404
    code = "NOT_FOUND"


class ConflictError(MekongError):
    status_code = 409
    code = "CONFLICT"


class RateLimitedError(MekongError):
    status_code = 429
    code = "RATE_LIMITED"
