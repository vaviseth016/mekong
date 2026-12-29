"""Immutable domain value objects (Money, KhmerPhoneE164, TelegramHandle, PaginationCursor)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Literal

from django.conf import settings

from .exceptions import ValidationDomainError
from .text import fold_khmer_digits, normalize_khmer_text

CurrencyCode = Literal["USD", "KHR"]

_KH_PHONE_E164_RE = re.compile(r"^\+855[1-9][0-9]{7,8}$")
_TELEGRAM_USERNAME_RE = re.compile(r"^[a-zA-Z][a-zA-Z0-9_]{4,31}$")
_TELEGRAM_PREFIX_RE = re.compile(r"^(?:https?://)?(?:www\.)?t\.me/", flags=re.IGNORECASE)
_PHONE_STRIP_RE = re.compile(r"[\s\-().]+")
_EMAIL_SIMPLE_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@dataclass(frozen=True)
class Money:
    """Immutable monetary value object supporting USD and KHR normalization (A-02, G-03)."""

    amount: Decimal
    currency: CurrencyCode

    def __post_init__(self) -> None:
        if self.currency not in ("USD", "KHR"):
            raise ValidationDomainError("Unsupported currency. Use USD or KHR.", code="INVALID_CURRENCY")
        try:
            amt = Decimal(str(self.amount))
        except (InvalidOperation, TypeError, ValueError) as exc:
            raise ValidationDomainError("Invalid numeric price amount.", code="INVALID_PRICE") from exc
        if amt < Decimal("0"):
            raise ValidationDomainError("Price amount cannot be negative.", code="INVALID_PRICE")
        object.__setattr__(self, "amount", amt.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))

    @classmethod
    def parse(cls, raw_amount: str | int | float | Decimal, currency: str) -> "Money":
        if isinstance(raw_amount, str):
            raw_amount = fold_khmer_digits(raw_amount).replace(",", "").strip()
        cur = normalize_khmer_text(currency).upper()
        return cls(amount=Decimal(str(raw_amount)), currency=cur)  # type: ignore[arg-type]

    def to_usd(self, fx_khr_per_usd: Decimal | None = None) -> Decimal:
        """Convert this Money amount to normalized USD Decimal(12, 2)."""
        if self.currency == "USD":
            return self.amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        rate = fx_khr_per_usd or getattr(settings, "FX_KHR_PER_USD", Decimal("4100"))
        return (self.amount / Decimal(str(rate))).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class KhmerPhoneE164:
    """Canonical Cambodian E.164 phone number (+855 followed by 8–9 digits, A-08)."""

    value: str

    @classmethod
    def parse(cls, raw: str) -> "KhmerPhoneE164":
        cleaned = _PHONE_STRIP_RE.sub("", normalize_khmer_text(raw))
        if not cleaned:
            raise ValidationDomainError("Phone number is required.", code="INVALID_PHONE")
        if cleaned.startswith("00855"):
            cleaned = "+" + cleaned[2:]
        elif cleaned.startswith("855"):
            cleaned = "+" + cleaned
        elif cleaned.startswith("0"):
            cleaned = "+855" + cleaned[1:]
        if not _KH_PHONE_E164_RE.match(cleaned):
            raise ValidationDomainError(
                "Invalid Cambodian phone number. Expected +855 or 0xx format (8-9 digits).",
                code="INVALID_PHONE",
            )
        return cls(value=cleaned)

    def __str__(self) -> str:
        return self.value


@dataclass(frozen=True)
class TelegramHandle:
    """Strict canonical Telegram username without @ or URL prefix (A-08)."""

    username: str

    @classmethod
    def parse(cls, raw: str) -> "TelegramHandle":
        value = normalize_khmer_text(raw)
        if not value:
            raise ValidationDomainError("Telegram username is required.", code="INVALID_TELEGRAM")
        value = _TELEGRAM_PREFIX_RE.sub("", value)
        value = value.lstrip("@").split("?", 1)[0].split("/", 1)[0].strip()
        if not _TELEGRAM_USERNAME_RE.match(value):
            raise ValidationDomainError(
                "Invalid Telegram username. Use 5-32 characters: letters, digits, underscore (starting with a letter).",
                code="INVALID_TELEGRAM",
            )
        return cls(username=value)

    @property
    def deep_link(self) -> str:
        return f"https://t.me/{self.username}"

    def __str__(self) -> str:
        return self.username


def normalize_email(raw: str) -> str:
    value = normalize_khmer_text(raw).lower()
    if not value or not _EMAIL_SIMPLE_RE.match(value):
        raise ValidationDomainError("Invalid email address.", code="INVALID_EMAIL")
    return value


@dataclass(frozen=True)
class PaginationCursor:
    """HMAC-signed opaque keyset pagination cursor: (sort_mode, sort_value, uuid7)."""

    sort_mode: str
    sort_value: str
    item_id: str

    def encode(self) -> str:
        raw = json.dumps(
            {"m": self.sort_mode, "v": self.sort_value, "id": self.item_id},
            separators=(",", ":"),
            sort_keys=True,
        ).encode("utf-8")
        b64 = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
        sig = hmac.new(
            settings.SECRET_KEY.encode("utf-8"),
            b64.encode("ascii"),
            hashlib.sha256,
        ).hexdigest()[:16]
        return f"{b64}.{sig}"

    @classmethod
    def decode(cls, token: str) -> "PaginationCursor":
        try:
            b64, sig = token.split(".", 1)
            expected = hmac.new(
                settings.SECRET_KEY.encode("utf-8"),
                b64.encode("ascii"),
                hashlib.sha256,
            ).hexdigest()[:16]
            if not hmac.compare_digest(sig, expected):
                raise ValueError("signature mismatch")
            padded = b64 + "=" * (-len(b64) % 4)
            data = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
            return cls(sort_mode=str(data["m"]), sort_value=str(data["v"]), item_id=str(data["id"]))
        except Exception as exc:
            raise ValidationDomainError("Invalid pagination cursor.", code="INVALID_CURSOR") from exc
