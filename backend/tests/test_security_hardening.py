"""Regression tests for security hardening: register/report rate limits and prod docs hiding."""

from __future__ import annotations

import importlib

import pytest
from django.core.cache import cache
from django.test import override_settings

from apps.accounts.services import AuthService
from apps.common.exceptions import RateLimitedError
from apps.listings.services import ListingLifecycleService
from apps.moderation.services import ModerationService


@pytest.mark.django_db
def test_register_ip_rate_limit():
    cache.clear()
    ip_a = "203.0.113.10"
    ip_b = "203.0.113.20"

    for i in range(10):
        AuthService.register(
            email=f"rl_{i}@example.com",
            password="StrongPassword123!",
            display_name=f"User {i}",
            accept_tos=True,
            client_ip=ip_a,
        )

    with pytest.raises(RateLimitedError) as exc:
        AuthService.register(
            email="rl_blocked@example.com",
            password="StrongPassword123!",
            display_name="Blocked User",
            accept_tos=True,
            client_ip=ip_a,
        )
    assert exc.value.code == "REGISTER_RATE_LIMITED"

    # A different IP must not be affected
    other_user, _ = AuthService.register(
        email="rl_other_ip@example.com",
        password="StrongPassword123!",
        display_name="Other IP User",
        accept_tos=True,
        client_ip=ip_b,
    )
    assert other_user.email == "rl_other_ip@example.com"


@pytest.mark.django_db
def test_report_rate_limit(make_user, ref_data):
    cache.clear()
    seller_a = make_user("rep_seller_a@example.com", phone="+85512555001")
    seller_b = make_user("rep_seller_b@example.com", phone="+85512555003")
    reporter = make_user("rep_buyer@example.com", phone="+85512555002")

    listings = [
        ListingLifecycleService.create_listing(
            seller=seller_a if i < 6 else seller_b,
            category_id=ref_data["general"].id,
            location_id=ref_data["pp"].id,
            title=f"Reportable Item {i}",
            description="Testing report rate limit.",
            price_amount="15",
            currency="USD",
            condition="used",
            publish=True,
        )
        for i in range(11)
    ]

    for i in range(10):
        ModerationService.submit_report(
            reporter=reporter,
            listing_id=listings[i].id,
            reason="other",
            details=f"Test report {i}",
            ip_hash="ip_hash_user_test",
        )

    with pytest.raises(RateLimitedError) as exc:
        ModerationService.submit_report(
            reporter=reporter,
            listing_id=listings[10].id,
            reason="other",
            details="Should be rate limited",
            ip_hash="ip_hash_user_test",
        )
    assert exc.value.code == "REPORT_RATE_LIMITED"


def test_ninja_api_disables_docs_when_debug_false():
    import config.api as api_mod

    try:
        with override_settings(DEBUG=False):
            importlib.reload(api_mod)
            assert api_mod.api.docs_url is None
            assert api_mod.api.openapi_url is None

        with override_settings(DEBUG=True):
            importlib.reload(api_mod)
            assert api_mod.api.docs_url == "/docs"
            assert api_mod.api.openapi_url == "/openapi.json"
    finally:
        importlib.reload(api_mod)
