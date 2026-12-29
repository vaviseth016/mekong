"""Tests for Auth: Argon2id, email verify, Telegram HMAC, 10s refresh leeway, revoke, delete."""

from __future__ import annotations

import hashlib
import hmac
import json
import time
from datetime import timedelta

import pytest
from django.test import Client, override_settings
from django.utils import timezone

from apps.accounts.models import RefreshToken, User, VerificationToken
from apps.accounts.services import AuthService
from apps.common.exceptions import ForbiddenError, UnauthorizedError
from apps.listings.models import Listing
from apps.listings.services import ListingLifecycleService


def _sign_telegram(data: dict, bot_token: str) -> dict:
    check = "\n".join(f"{k}={v}" for k, v in sorted(data.items()) if v != "")
    secret = hashlib.sha256(bot_token.encode("utf-8")).digest()
    sig = hmac.new(secret, check.encode("utf-8"), hashlib.sha256).hexdigest()
    return {**data, "hash": sig}


@pytest.mark.django_db
def test_register_argon2_and_email_verification(ref_data):
    user, raw_token = AuthService.register(
        email="NewUser@Example.COM",
        password="VeryStrongPassword!123",
        display_name="អ្នកប្រើថ្មី",
        accept_tos=True,
        phone="012999888",
    )
    assert user.email == "newuser@example.com"
    assert user.password.startswith("argon2$")
    assert not user.is_identity_verified

    # Unverified email cannot publish active listing
    with pytest.raises(ForbiddenError) as exc:
        ListingLifecycleService.create_listing(
            seller=user,
            category_id=ref_data["general"].id,
            location_id=ref_data["pp"].id,
            title="Test Unverified Item",
            description="desc",
            price_amount="20",
            currency="USD",
        )
    assert exc.value.code == "IDENTITY_NOT_VERIFIED"

    AuthService.verify_email(raw_token)
    user.refresh_from_db()
    assert user.is_identity_verified


@pytest.mark.django_db
@override_settings(TELEGRAM_BOT_TOKEN="123456:TEST_BOT_TOKEN")
def test_telegram_login_hmac_valid_and_stale():
    now = int(time.time())
    good = _sign_telegram(
        {"id": 987654321, "first_name": "Sok", "username": "sok_khmer", "auth_date": now},
        "123456:TEST_BOT_TOKEN",
    )
    session = AuthService.telegram_login(payload=good)
    assert session["user"].telegram_id == 987654321
    assert session["user"].is_identity_verified

    # Stale auth_date (>300s) rejected
    stale = _sign_telegram(
        {"id": 987654321, "first_name": "Sok", "username": "sok_khmer", "auth_date": now - 400},
        "123456:TEST_BOT_TOKEN",
    )
    with pytest.raises(UnauthorizedError):
        AuthService.telegram_login(payload=stale)

    # Tampered signature rejected
    bad = dict(good, username="hacker_acct")
    with pytest.raises(UnauthorizedError):
        AuthService.telegram_login(payload=bad)


@pytest.mark.django_db
def test_refresh_rotation_grace_window_and_reuse_family_revocation(make_user):
    user = make_user("rot@example.com")
    s1 = AuthService.issue_session(user)
    old_refresh = s1["refresh_token"]

    # Normal rotation
    s2 = AuthService.refresh(old_refresh)
    assert s2["refresh_token"] != old_refresh

    # Concurrent reuse within 10s grace window succeeds & returns same replacement token
    s2_retry = AuthService.refresh(old_refresh)
    assert s2_retry["refresh_token"] == s2["refresh_token"]

    # Reuse outside 10s grace window revokes ENTIRE family & bumps token_version
    RefreshToken.objects.filter(user=user, revoked_at__isnull=False).update(
        revoked_at=timezone.now() - timedelta(seconds=15)
    )
    old_tv = user.token_version
    with pytest.raises(UnauthorizedError) as exc:
        AuthService.refresh(old_refresh)
    assert exc.value.code == "TOKEN_REUSE_DETECTED"
    user.refresh_from_db()
    assert user.token_version == old_tv + 1
    assert RefreshToken.objects.filter(user=user, revoked_at__isnull=True).count() == 0


@pytest.mark.django_db
def test_instant_token_version_revocation_on_suspend(make_user):
    admin = make_user("mod@example.com", role=User.Role.MODERATOR)
    target = make_user("scam@example.com")
    session = AuthService.issue_session(target)
    client = Client()

    assert client.get("/api/v1/users/me", HTTP_AUTHORIZATION=f"Bearer {session['access_token']}").status_code == 200
    AuthService.suspend_user(actor=admin, target_user=target, reason="fraud")
    assert client.get("/api/v1/users/me", HTTP_AUTHORIZATION=f"Bearer {session['access_token']}").status_code == 401


@pytest.mark.django_db
def test_self_service_account_deletion_anonymizes_pii(make_user, ref_data):
    user = make_user("bye@example.com", phone="+85512000111", telegram="bye_user")
    ListingLifecycleService.create_listing(
        seller=user,
        category_id=ref_data["general"].id,
        location_id=ref_data["pp"].id,
        title="Item to remove",
        description="desc",
        price_amount="15",
        currency="USD",
    )
    AuthService.delete_own_account(user=user, confirmation="DELETE")
    user.refresh_from_db()
    assert user.status == User.Status.DELETED
    assert user.email is None
    assert user.phone_e164 is None
    assert user.telegram_username is None
    assert Listing.objects.filter(seller=user).count() == 0
