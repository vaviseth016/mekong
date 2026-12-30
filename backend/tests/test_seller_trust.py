"""Backend tests for Mekong Trust System: 4-tier badge, follows, chat response speed, and chat-gated reviews."""

from __future__ import annotations

import json

import pytest
from django.test import Client

from apps.accounts.models import User
from apps.accounts.services import AuthService
from apps.listings.services import ListingLifecycleService


def _auth(user) -> dict[str, str]:
    session = AuthService.issue_session(user)
    return {"HTTP_AUTHORIZATION": f"Bearer {session['access_token']}"}


@pytest.mark.django_db
def test_seller_follow_unfollow_and_self_guard(make_user):
    seller = make_user("trust_s1@example.com", phone="+85512111001")
    seller.username = "trustshop"
    seller.save(update_fields=["username"])
    buyer = make_user("trust_b1@example.com", phone="+85512111002")

    client = Client()
    seller_hdr = _auth(seller)
    buyer_hdr = _auth(buyer)

    # Cannot follow self
    self_res = client.post(f"/api/v1/sellers/{seller.id}/follow", **seller_hdr)
    assert self_res.status_code == 400
    assert self_res.json()["error"]["code"] == "CANNOT_FOLLOW_SELF"

    # Follow by username handle
    f1 = client.post("/api/v1/sellers/trustshop/follow", **buyer_hdr)
    assert f1.status_code == 200
    assert f1.json() == {"following": True, "followers_count": 1}

    # Idempotent repeat follow
    f2 = client.post("/api/v1/sellers/trustshop/follow", **buyer_hdr)
    assert f2.status_code == 200
    assert f2.json()["followers_count"] == 1

    # Public profile reflects is_following & followers_count for buyer
    prof = client.get("/api/v1/sellers/trustshop", **buyer_hdr).json()
    assert prof["is_following"] is True
    assert prof["followers_count"] == 1

    # Public profile without auth sees is_following=False, followers_count=1
    anon_prof = client.get("/api/v1/sellers/trustshop").json()
    assert anon_prof["is_following"] is False
    assert anon_prof["followers_count"] == 1

    # /me/following lists followed seller
    following_list = client.get("/api/v1/me/following", **buyer_hdr).json()["items"]
    assert len(following_list) == 1
    assert following_list[0]["username"] == "trustshop"

    # Unfollow
    uf = client.delete("/api/v1/sellers/trustshop/follow", **buyer_hdr)
    assert uf.status_code == 200
    assert uf.json() == {"following": False, "followers_count": 0}


@pytest.mark.django_db
def test_chat_gated_reviews_metrics_admin_top_shop_and_listing_detail(make_user, ref_data):
    admin = make_user("trust_admin@example.com", phone="+85512111009", role=User.Role.ADMIN)
    seller = make_user("trust_s2@example.com", phone="+85512111011")
    seller.username = "goldshop"
    seller.save(update_fields=["username"])
    buyer = make_user("trust_b2@example.com", phone="+85512111012")
    stranger = make_user("trust_b3@example.com", phone="+85512111013")

    listing = ListingLifecycleService.create_listing(
        seller=seller,
        category_id=ref_data["cars"].id,
        location_id=ref_data["pp"].id,
        title="Toyota Camry 2018",
        description="Clean car, one owner",
        price_amount="19500",
        currency="USD",
        publish=True,
    )

    client = Client()
    admin_hdr = _auth(admin)
    seller_hdr = _auth(seller)
    buyer_hdr = _auth(buyer)
    stranger_hdr = _auth(stranger)

    # Buyer starts chat (1-way message only so far)
    conv_res = client.post(
        "/api/v1/chat/conversations",
        data=json.dumps({"listing_id": str(listing.id), "initial_message": "Is this still available?"}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert conv_res.status_code == 201
    conv_id = conv_res.json()["id"]

    # 1-way chat MUST NOT qualify for review (anti-fake review guard)
    one_way = client.post(
        "/api/v1/sellers/goldshop/reviews",
        data=json.dumps({"conversation_id": conv_id, "rating": 5, "tags": ["fast_reply"]}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert one_way.status_code == 400
    assert one_way.json()["error"]["code"] == "CHAT_REQUIRED_FOR_REVIEW"

    # Stranger cannot review someone else's conversation
    stranger_rev = client.post(
        "/api/v1/sellers/goldshop/reviews",
        data=json.dumps({"conversation_id": conv_id, "rating": 5}),
        content_type="application/json",
        **stranger_hdr,
    )
    assert stranger_rev.status_code == 400
    assert stranger_rev.json()["error"]["code"] == "REVIEW_NOT_ELIGIBLE"

    # Seller cannot review self
    self_rev = client.post(
        "/api/v1/sellers/goldshop/reviews",
        data=json.dumps({"conversation_id": conv_id, "rating": 5}),
        content_type="application/json",
        **seller_hdr,
    )
    assert self_rev.status_code == 400
    assert self_rev.json()["error"]["code"] == "CANNOT_REVIEW_SELF"

    # Seller replies -> 2-way chat established!
    reply = client.post(
        f"/api/v1/chat/conversations/{conv_id}/messages",
        data=json.dumps({"body": "Yes, still available. You can inspect today!"}),
        content_type="application/json",
        **seller_hdr,
    )
    assert reply.status_code == 201

    # Profile now exposes eligible_conversations for buyer
    prof_before = client.get("/api/v1/sellers/goldshop", **buyer_hdr).json()
    assert len(prof_before["eligible_conversations"]) == 1
    assert prof_before["eligible_conversations"][0]["conversation_id"] == conv_id

    # Invalid rating rejected
    bad_rating = client.post(
        "/api/v1/sellers/goldshop/reviews",
        data=json.dumps({"conversation_id": conv_id, "rating": 6}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert bad_rating.status_code == 400
    assert bad_rating.json()["error"]["code"] == "INVALID_RATING"

    # Prohibited keyword rejected
    bad_kw = client.post(
        "/api/v1/sellers/goldshop/reviews",
        data=json.dumps({"conversation_id": conv_id, "rating": 5, "comment": "join online casino now"}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert bad_kw.status_code == 400
    assert bad_kw.json()["error"]["code"] == "PROHIBITED_CONTENT"

    # Valid review succeeds (201)
    good_rev = client.post(
        "/api/v1/sellers/goldshop/reviews",
        data=json.dumps({
            "conversation_id": conv_id,
            "rating": 5,
            "tags": ["fast_reply", "item_as_described", "invalid_tag"],
            "comment": "Very honest seller, smooth meetup!",
        }),
        content_type="application/json",
        **buyer_hdr,
    )
    assert good_rev.status_code == 201
    payload = good_rev.json()
    assert payload["review"]["rating"] == 5
    assert payload["review"]["tags"] == ["fast_reply", "item_as_described"]
    assert payload["trust"]["reviews_count"] == 1
    assert payload["trust"]["avg_rating"] == 5.0
    assert payload["trust"]["response_rate_pct"] == 100
    assert payload["trust"]["avg_response_minutes"] >= 1

    # Duplicate review rejected
    dup_rev = client.post(
        "/api/v1/sellers/goldshop/reviews",
        data=json.dumps({"conversation_id": conv_id, "rating": 4}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert dup_rev.status_code == 409
    assert dup_rev.json()["error"]["code"] == "REVIEW_ALREADY_EXISTS"

    # Eligible list is now empty
    prof_after = client.get("/api/v1/sellers/goldshop", **buyer_hdr).json()
    assert prof_after["eligible_conversations"] == []

    # Non-admin cannot set official shop
    non_admin = client.post(
        f"/api/v1/admin/users/{seller.id}/official-shop",
        data=json.dumps({"is_official_shop": True}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert non_admin.status_code == 403

    # Super Admin sets official shop -> trust_tier upgrades to top_seller
    promote = client.post(
        f"/api/v1/admin/users/{seller.id}/official-shop",
        data=json.dumps({"is_official_shop": True}),
        content_type="application/json",
        **admin_hdr,
    )
    assert promote.status_code == 200
    assert promote.json()["is_official_shop"] is True

    # Listing detail includes enriched seller trust fields
    detail = client.get(f"/api/v1/listings/{listing.short_code}").json()
    assert detail["seller"]["trust_tier"] == "top_seller"
    assert detail["seller"]["is_official_shop"] is True
    assert detail["seller"]["reviews_count"] == 1
    assert detail["seller"]["avg_rating"] == 5.0
    assert detail["seller"]["response_rate_pct"] == 100
