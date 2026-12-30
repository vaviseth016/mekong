"""Tests for avatar upload/delete, change password, account summary, and admin users/listings management."""

from __future__ import annotations

import io
import json

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client
from PIL import Image

from apps.accounts.services import AuthService
from apps.listings.services import ListingLifecycleService


def _make_png(size=(600, 400), color=(15, 118, 110)) -> bytes:
    img = Image.new("RGB", size, color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _auth_hdr(user) -> dict[str, str]:
    session = AuthService.issue_session(user)
    return {"HTTP_AUTHORIZATION": f"Bearer {session['access_token']}"}


@pytest.mark.django_db
def test_avatar_upload_and_delete(make_user, ref_data):
    user = make_user("avatar_user@example.com")
    client = Client()
    hdr = _auth_hdr(user)

    upload = SimpleUploadedFile("me.png", _make_png(), content_type="image/png")
    res = client.post("/api/v1/users/me/avatar", {"file": upload}, **hdr)
    assert res.status_code == 200
    avatar_url = res.json()["avatar_url"]
    assert "/avatars/" in avatar_url
    assert avatar_url.endswith(".webp")

    # Public seller profile reflects uploaded avatar & province names
    user.default_province_id = ref_data["pp"].id
    user.save(update_fields=["default_province_id"])
    pub = client.get(f"/api/v1/sellers/{user.id}")
    assert pub.status_code == 200
    assert pub.json()["avatar_url"] == avatar_url
    assert pub.json()["default_province_en"] == ref_data["pp"].name_en

    # Delete avatar
    del_res = client.delete("/api/v1/users/me/avatar", **hdr)
    assert del_res.status_code == 200
    assert del_res.json()["avatar_url"] == ""


@pytest.mark.django_db
def test_shop_handle_username_and_public_lookup(make_user, ref_data):
    u1 = make_user("shop1@example.com")
    u2 = make_user("shop2@example.com")
    hdr1 = _auth_hdr(u1)
    hdr2 = _auth_hdr(u2)
    client = Client()

    # Set clean handle (with leading @ & uppercase normalized)
    ok = client.patch(
        "/api/v1/users/me",
        data=json.dumps({"username": "  @SokVibol  "}),
        content_type="application/json",
        **hdr1,
    )
    assert ok.status_code == 200
    assert ok.json()["username"] == "sokvibol"

    # Lookup via handle AND UUID both work
    by_handle = client.get("/api/v1/sellers/sokvibol")
    assert by_handle.status_code == 200
    assert by_handle.json()["id"] == str(u1.id)
    assert by_handle.json()["username"] == "sokvibol"

    by_uuid = client.get(f"/api/v1/sellers/{u1.id}")
    assert by_uuid.status_code == 200
    assert by_uuid.json()["username"] == "sokvibol"

    # Duplicate handle rejected with 409 USERNAME_TAKEN
    dup = client.patch(
        "/api/v1/users/me",
        data=json.dumps({"username": "sokvibol"}),
        content_type="application/json",
        **hdr2,
    )
    assert dup.status_code == 409
    assert dup.json()["error"]["code"] == "USERNAME_TAKEN"

    # Reserved handle rejected with INVALID_USERNAME
    bad = client.patch(
        "/api/v1/users/me",
        data=json.dumps({"username": "admin"}),
        content_type="application/json",
        **hdr2,
    )
    assert bad.status_code == 400
    assert bad.json()["error"]["code"] == "INVALID_USERNAME"

    # Self-deletion clears username (G-08 PII anonymization)
    del_resp = client.delete(
        "/api/v1/users/me",
        data=json.dumps({"confirmation": "DELETE"}),
        content_type="application/json",
        **hdr1,
    )
    assert del_resp.status_code == 200
    u1.refresh_from_db()
    assert u1.username is None
    assert client.get("/api/v1/sellers/sokvibol").status_code == 404


@pytest.mark.django_db
def test_admin_categories_crud_and_cache_invalidation(make_user, ref_data):
    admin = make_user("cat_admin@example.com", role="admin")
    member = make_user("cat_member@example.com")
    admin_hdr = _auth_hdr(admin)
    member_hdr = _auth_hdr(member)
    client = Client()

    # Non-admin blocked
    assert client.get("/api/v1/admin/categories", **member_hdr).status_code == 403
    assert (
        client.post(
            "/api/v1/admin/categories",
            data=json.dumps({"name_km": "សាក", "name_en": "Test Cat"}),
            content_type="application/json",
            **member_hdr,
        ).status_code
        == 403
    )

    # Warm public cache first
    warm = client.get("/api/v1/categories/")
    assert warm.status_code == 200
    assert not any(c["slug"] == "gaming-gear" for c in warm.json()["items"])

    # Create root category
    created = client.post(
        "/api/v1/admin/categories",
        data=json.dumps(
            {
                "name_km": "ឧបករណ៍ហ្គេម",
                "name_en": "Gaming Gear",
                "slug": "gaming-gear",
                "icon": "dumbbell",
                "sort_order": 99,
            }
        ),
        content_type="application/json",
        **admin_hdr,
    )
    assert created.status_code == 201
    root_id = created.json()["id"]

    # Cache invalidated immediately on public GET
    after_create = client.get("/api/v1/categories/")
    assert any(c["slug"] == "gaming-gear" for c in after_create.json()["items"])

    # Duplicate slug rejected
    dup = client.post(
        "/api/v1/admin/categories",
        data=json.dumps({"name_km": "ស្ទួន", "name_en": "Dup", "slug": "gaming-gear"}),
        content_type="application/json",
        **admin_hdr,
    )
    assert dup.status_code == 409
    assert dup.json()["error"]["code"] == "CATEGORY_SLUG_TAKEN"

    # Create child category under root
    child = client.post(
        "/api/v1/admin/categories",
        data=json.dumps(
            {
                "name_km": "កៅអីហ្គេម",
                "name_en": "Gaming Chairs",
                "parent_id": root_id,
                "icon": "sofa",
            }
        ),
        content_type="application/json",
        **admin_hdr,
    )
    assert child.status_code == 201
    assert child.json()["parent_id"] == root_id

    # Deactivating immediately hides from public API
    patched = client.patch(
        f"/api/v1/admin/categories/{root_id}",
        data=json.dumps({"is_active": False}),
        content_type="application/json",
        **admin_hdr,
    )
    assert patched.status_code == 200
    assert patched.json()["is_active"] is False

    after_hide = client.get("/api/v1/categories/")
    assert not any(c["slug"] == "gaming-gear" for c in after_hide.json()["items"])


@pytest.mark.django_db
def test_change_password_and_account_summary(make_user, ref_data):
    user = make_user("pw_user@example.com", password="OldPassword#123")
    old_session = AuthService.issue_session(user)
    old_hdr = {"HTTP_AUTHORIZATION": f"Bearer {old_session['access_token']}"}
    client = Client()

    ListingLifecycleService.create_listing(
        seller=user,
        category_id=ref_data["general"].id,
        location_id=ref_data["pp"].id,
        title="Summary Test Item",
        description="desc",
        price_amount="25",
        currency="USD",
        publish=True,
    )

    summary = client.get("/api/v1/users/me/summary", **old_hdr)
    assert summary.status_code == 200
    assert summary.json()["active_listings"] == 1
    assert summary.json()["daily_quota_used"] == 1

    # Wrong current password rejected
    bad = client.post(
        "/api/v1/users/me/change-password",
        data=json.dumps({"current_password": "WrongPassword!", "new_password": "NewStrongPassword#456"}),
        content_type="application/json",
        **old_hdr,
    )
    assert bad.status_code == 400
    assert bad.json()["error"]["code"] == "INVALID_CURRENT_PASSWORD"

    # Valid change returns fresh session and revokes old token_version
    ok = client.post(
        "/api/v1/users/me/change-password",
        data=json.dumps({"current_password": "OldPassword#123", "new_password": "NewStrongPassword#456"}),
        content_type="application/json",
        **old_hdr,
    )
    assert ok.status_code == 200
    new_token = ok.json()["access_token"]
    assert client.get("/api/v1/users/me", **old_hdr).status_code == 401
    assert client.get("/api/v1/users/me", HTTP_AUTHORIZATION=f"Bearer {new_token}").status_code == 200


@pytest.mark.django_db
def test_admin_users_and_listings_management(make_user, ref_data):
    admin = make_user("super_admin_u@example.com", role="admin")
    member = make_user("target_member@example.com")
    member.email_verified_at = None
    member.is_verified_contact = False
    member.save(update_fields=["email_verified_at", "is_verified_contact"])
    client = Client()
    admin_hdr = _auth_hdr(admin)
    member_hdr = _auth_hdr(member)

    # Member forbidden
    assert client.get("/api/v1/admin/users", **member_hdr).status_code == 403
    assert client.get("/api/v1/admin/listings", **member_hdr).status_code == 403

    # Admin searches users
    users_res = client.get("/api/v1/admin/users?q=target_member", **admin_hdr)
    assert users_res.status_code == 200
    assert len(users_res.json()["items"]) == 1
    assert users_res.json()["items"][0]["id"] == str(member.id)

    # Verify email
    ver = client.post(f"/api/v1/admin/users/{member.id}/verify-email", **admin_hdr)
    assert ver.status_code == 200
    assert ver.json()["is_identity_verified"] is True

    # Promote to moderator & demote back to member
    role_res = client.post(
        f"/api/v1/admin/users/{member.id}/role",
        data=json.dumps({"role": "moderator"}),
        content_type="application/json",
        **admin_hdr,
    )
    assert role_res.status_code == 200
    assert role_res.json()["role"] == "moderator"

    # Suspend & unsuspend
    susp = client.post(
        f"/api/v1/admin/users/{member.id}/status",
        data=json.dumps({"action": "suspend", "reason": "Spam check"}),
        content_type="application/json",
        **admin_hdr,
    )
    assert susp.status_code == 200
    assert susp.json()["status"] == "suspended"

    unsusp = client.post(
        f"/api/v1/admin/users/{member.id}/status",
        data=json.dumps({"action": "unsuspend"}),
        content_type="application/json",
        **admin_hdr,
    )
    assert unsusp.status_code == 200
    assert unsusp.json()["status"] == "active"

    # Overview includes new 7d metrics
    ov = client.get("/api/v1/admin/overview", **admin_hdr)
    assert ov.status_code == 200
    assert "new_users_7d" in ov.json()
    assert "new_listings_7d" in ov.json()
    assert "active_conversations" in ov.json()

    # Listings tab endpoint + search
    lst = ListingLifecycleService.create_listing(
        seller=member,
        category_id=ref_data["general"].id,
        location_id=ref_data["pp"].id,
        title="Admin Inspect Lamp",
        description="desc",
        price_amount="10",
        currency="USD",
        publish=True,
    )
    lres = client.get("/api/v1/admin/listings?q=Admin%20Inspect", **admin_hdr)
    assert lres.status_code == 200
    assert any(item["id"] == str(lst.id) for item in lres.json()["items"])
