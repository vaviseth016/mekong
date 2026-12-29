"""Listing validators: strict JSONB category attributes and realistic USD/KHR pricing."""

from __future__ import annotations

from decimal import Decimal

from apps.common.exceptions import ValidationDomainError
from apps.common.value_objects import Money

# Realistic minimum USD floors to block "$1" / "$123" clickbait spam on big-ticket items (FR-02)
MIN_REALISTIC_USD_BY_ROOT_SLUG: dict[str, Decimal] = {
    "vehicles": Decimal("100.00"),
    "real-estate": Decimal("50.00"),
    "phones-tablets": Decimal("10.00"),
    "computers-electronics": Decimal("5.00"),
}

_MIN_KHR_PRICE = Decimal("1000.00")


def validate_realistic_price(
    *,
    money: Money,
    price_type: str,
    root_category_slug: str,
) -> Decimal:
    """Validate price rules (G-03 KHR >= 1,000 floor & anti-clickbait) and return normalized USD."""
    if price_type == "free":
        return Decimal("0.00")

    if money.amount <= Decimal("0"):
        raise ValidationDomainError(
            "Price must be greater than zero unless price_type is 'free'.",
            code="INVALID_PRICE",
        )

    if money.currency == "KHR" and money.amount < _MIN_KHR_PRICE:
        raise ValidationDomainError(
            "KHR price must be at least 1,000 ៛ (did you mean USD?).",
            code="KHR_BELOW_MINIMUM",
        )

    usd_value = money.to_usd()
    if price_type == "fixed":
        floor = MIN_REALISTIC_USD_BY_ROOT_SLUG.get(root_category_slug)
        if floor is not None and usd_value < floor:
            raise ValidationDomainError(
                f"Price looks unrealistically low for {root_category_slug} (minimum ${floor} USD).",
                code="UNREALISTIC_PRICE",
            )
    return usd_value


def validate_category_attributes(category, attributes: dict | None) -> dict:
    """Validate dynamic JSONB attributes strictly against category.attribute_schema (reject unknown keys)."""
    attrs = attributes or {}
    if not isinstance(attrs, dict):
        raise ValidationDomainError("attributes must be a JSON object.", code="INVALID_ATTRIBUTES")

    schema: dict = category.attribute_schema or {}
    # Inherit parent schema if subcategory has none
    if not schema and category.parent_id and getattr(category, "parent", None):
        schema = category.parent.attribute_schema or {}

    allowed_fields: dict = schema.get("fields", {})
    if not allowed_fields:
        if attrs:
            raise ValidationDomainError(
                "No custom attributes are allowed for this category.",
                code="UNKNOWN_ATTRIBUTE",
            )
        return {}

    unknown_keys = [k for k in attrs.keys() if k not in allowed_fields]
    if unknown_keys:
        raise ValidationDomainError(
            f"Unknown attribute key(s): {', '.join(sorted(unknown_keys))}",
            code="UNKNOWN_ATTRIBUTE",
        )

    cleaned: dict = {}
    for key, val in attrs.items():
        if val is None or val == "":
            continue
        spec = allowed_fields[key]
        ftype = spec.get("type", "string")
        if ftype == "int":
            if isinstance(val, bool) or not isinstance(val, int):
                raise ValidationDomainError(f"Attribute '{key}' must be an integer.", code="INVALID_ATTRIBUTE_TYPE")
            if "min" in spec and val < spec["min"]:
                raise ValidationDomainError(f"Attribute '{key}' must be >= {spec['min']}.", code="INVALID_ATTRIBUTE_VALUE")
            if "max" in spec and val > spec["max"]:
                raise ValidationDomainError(f"Attribute '{key}' must be <= {spec['max']}.", code="INVALID_ATTRIBUTE_VALUE")
            cleaned[key] = val
        elif ftype == "number":
            if isinstance(val, bool) or not isinstance(val, (int, float)):
                raise ValidationDomainError(f"Attribute '{key}' must be a number.", code="INVALID_ATTRIBUTE_TYPE")
            cleaned[key] = val
        elif ftype == "enum":
            choices = spec.get("choices", [])
            if val not in choices:
                raise ValidationDomainError(
                    f"Attribute '{key}' must be one of: {', '.join(str(c) for c in choices)}.",
                    code="INVALID_ATTRIBUTE_VALUE",
                )
            cleaned[key] = val
        else:
            if not isinstance(val, str):
                raise ValidationDomainError(f"Attribute '{key}' must be a string.", code="INVALID_ATTRIBUTE_TYPE")
            s = val.strip()
            max_len = int(spec.get("max_length", 80))
            if len(s) > max_len:
                raise ValidationDomainError(f"Attribute '{key}' exceeds {max_len} characters.", code="INVALID_ATTRIBUTE_VALUE")
            cleaned[key] = s
    return cleaned
