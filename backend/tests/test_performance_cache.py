"""Regression tests for versioned listings feed cache and smart /users/me cache."""

from __future__ import annotations

import json

import pytest
from django.core.cache import cache
from django.db import connection
from django.test import Client
from django.test.utils import CaptureQueriesContext

from apps.listings.models import Favorite
from apps.listings.services import ListingLifecycleService


@pytest.mark.django_db
def test_listings_feed_cache_hit_and_invalidation(make_user, ref_data):
    cache.clear()
    seller = make_user("cache_seller@example.com", password="StrongPassword123!", phone="+85512777001")
    buyer = make_user("cache_buyer@example.com", password="StrongPassword123!", phone="+85512777002")

    first = ListingLifecycleService.create_listing(
        seller=seller,
        category_id=ref_data["cars"].id,
        location_id=ref_data["pp"].id,
        title="Cache Test Prius 2015",
        description="Testing Redis versioned feed cache.",
        price_amount="15000",
        currency="USD",
        condition="used",
        publish=True,
    )
    Favorite.objects.create(user=buyer, listing=first)

    client = Client()
    url = "/api/v1/listings/?limit=20&sort=newest&include_total_count=false"

    # First anonymous call populates cache
    r1 = client.get(url)
    assert r1.status_code == 200
    assert r1.json()["total_count"] == 0
    assert any(item["id"] == str(first.id) for item in r1.json()["items"])

    # Second anonymous call hits cache with ZERO DB queries
    with CaptureQueriesContext(connection) as ctx:
        r2 = client.get(url)
    assert r2.status_code == 200
    assert len(ctx) == 0
    assert r2.json()["items"][0]["is_favorited"] is False

    # Authenticated user still sees personalized is_favorited without poisoning cache
    login_resp = client.post(
        "/api/v1/auth/login",
        data=json.dumps({"email": "cache_buyer@example.com", "password": "StrongPassword123!"}),
        content_type="application/json",
    )
    buyer_headers = {"HTTP_AUTHORIZATION": f"Bearer {login_resp.json()['access_token']}"}
    r_auth = client.get(url, **buyer_headers)
    assert r_auth.status_code == 200
    matched = [i for i in r_auth.json()["items"] if i["id"] == str(first.id)]
    assert matched and matched[0]["is_favorited"] is True

    # Anonymous cached response stays un-poisoned (use fresh Client without buyer cookie)
    anon_client = Client()
    r_anon_again = anon_client.get(url)
    assert r_anon_again.status_code == 200
    assert all(i["is_favorited"] is False for i in r_anon_again.json()["items"])

    # Publishing a new listing invalidates the feed cache immediately
    second = ListingLifecycleService.create_listing(
        seller=seller,
        category_id=ref_data["cars"].id,
        location_id=ref_data["pp"].id,
        title="Cache Test Lexus RX330",
        description="Invalidates feed cache.",
        price_amount="22000",
        currency="USD",
        condition="used",
        publish=True,
    )
    r3 = client.get(url)
    assert r3.status_code == 200
    ids_after_create = {item["id"] for item in r3.json()["items"]}
    assert str(second.id) in ids_after_create

    # Marking sold also invalidates the feed cache immediately
    ListingLifecycleService.mark_sold(owner=seller, listing_id=second.id)
    r4 = client.get(url)
    assert r4.status_code == 200
    ids_after_sold = {item["id"] for item in r4.json()["items"]}
    assert str(second.id) not in ids_after_sold


@pytest.mark.django_db
def test_users_me_cache_hit_and_invalidation(make_user):
    cache.clear()
    make_user("mecache@example.com", password="StrongPassword123!", phone="+85512777009")
    client = Client()

    # Unauthenticated -> 401
    assert client.get("/api/v1/users/me").status_code == 401
    assert client.get("/api/v1/users/me", HTTP_AUTHORIZATION="Bearer invalid.token.here").status_code == 401

    login_resp = client.post(
        "/api/v1/auth/login",
        data=json.dumps({"email": "mecache@example.com", "password": "StrongPassword123!"}),
        content_type="application/json",
    )
    assert login_resp.status_code == 200
    headers = {"HTTP_AUTHORIZATION": f"Bearer {login_resp.json()['access_token']}"}

    # First call populates auth:tv and auth:me caches
    r1 = client.get("/api/v1/users/me", **headers)
    assert r1.status_code == 200
    orig_name = r1.json()["display_name"]

    # Second call executes ZERO DB queries
    with CaptureQueriesContext(connection) as ctx:
        r2 = client.get("/api/v1/users/me", **headers)
    assert r2.status_code == 200
    assert r2.json()["display_name"] == orig_name
    assert len(ctx) == 0

    # Updating profile refreshes cached payload immediately
    patch_resp = client.patch(
        "/api/v1/users/me",
        data=json.dumps({"display_name": "Updated Cache Name"}),
        content_type="application/json",
        **headers,
    )
    assert patch_resp.status_code == 200
    r3 = client.get("/api/v1/users/me", **headers)
    assert r3.status_code == 200
    assert r3.json()["display_name"] == "Updated Cache Name"
