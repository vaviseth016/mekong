"""Tests for W3C WebAuthn / Passkey registration, replay protection, lockout guard, and login."""

from __future__ import annotations

import json
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from django.test import Client
from webauthn.helpers import bytes_to_base64url

from apps.accounts.models import PasskeyCredential, User
from apps.accounts.services import AuthService
from apps.moderation.models import AuditLog


def _login_token(client: Client, email: str, password: str) -> str:
    res = client.post(
        "/api/v1/auth/login",
        data=json.dumps({"email": email, "password": password}),
        content_type="application/json",
    )
    assert res.status_code == 200
    return res.json()["access_token"]


@pytest.mark.django_db
def test_passkey_register_list_delete_and_replay_protection(make_user):
    user = make_user("pk_user@example.com", password="StrongPassword123!")
    client = Client()
    tok = _login_token(client, "pk_user@example.com", "StrongPassword123!")
    auth_hdr = {"HTTP_AUTHORIZATION": f"Bearer {tok}"}

    # 1. Begin registration
    opt_res = client.post("/api/v1/users/me/passkeys/register/options", **auth_hdr)
    assert opt_res.status_code == 200
    opt_data = opt_res.json()
    assert opt_data["challenge_id"]
    assert opt_data["options"]["rp"]["id"] == "localhost"
    assert opt_data["options"]["authenticatorSelection"]["residentKey"] == "required"

    fake_cred_bytes = b"cred-id-bytes-0001"
    fake_cred_id = bytes_to_base64url(fake_cred_bytes)
    fake_verified = SimpleNamespace(
        credential_id=fake_cred_bytes,
        credential_public_key=b"\xa5\x01\x02",
        sign_count=1,
        aaguid="00000000-0000-0000-0000-000000000000",
        credential_backed_up=True,
    )

    with patch("apps.accounts.passkeys.verify_registration_response", return_value=fake_verified):
        reg_res = client.post(
            "/api/v1/users/me/passkeys/register/verify",
            data=json.dumps(
                {
                    "challenge_id": opt_data["challenge_id"],
                    "credential": {
                        "id": fake_cred_id,
                        "rawId": fake_cred_id,
                        "type": "public-key",
                        "response": {"transports": ["internal"]},
                    },
                    "device_name": "iPhone Face ID",
                }
            ),
            content_type="application/json",
            **auth_hdr,
        )
    assert reg_res.status_code == 201
    created = reg_res.json()
    assert created["device_name"] == "iPhone Face ID"
    assert created["backed_up"] is True
    assert AuditLog.objects.filter(actor=user, action="auth.passkey_registered").exists()

    # 2. Single-use challenge replay must fail
    with patch("apps.accounts.passkeys.verify_registration_response", return_value=fake_verified):
        replay_res = client.post(
            "/api/v1/users/me/passkeys/register/verify",
            data=json.dumps(
                {
                    "challenge_id": opt_data["challenge_id"],
                    "credential": {"id": fake_cred_id, "type": "public-key", "response": {}},
                    "device_name": "Replay",
                }
            ),
            content_type="application/json",
            **auth_hdr,
        )
    assert replay_res.status_code == 400
    assert replay_res.json()["error"]["code"] == "INVALID_CHALLENGE"

    # 3. Duplicate credential ID returns 409
    opt_res2 = client.post("/api/v1/users/me/passkeys/register/options", **auth_hdr)
    assert opt_res2.status_code == 200
    with patch("apps.accounts.passkeys.verify_registration_response", return_value=fake_verified):
        dup_res = client.post(
            "/api/v1/users/me/passkeys/register/verify",
            data=json.dumps(
                {
                    "challenge_id": opt_res2.json()["challenge_id"],
                    "credential": {"id": fake_cred_id, "type": "public-key", "response": {}},
                    "device_name": "Duplicate",
                }
            ),
            content_type="application/json",
            **auth_hdr,
        )
    assert dup_res.status_code == 409
    assert dup_res.json()["error"]["code"] == "PASSKEY_EXISTS"

    # 4. List & delete
    list_res = client.get("/api/v1/users/me/passkeys", **auth_hdr)
    assert list_res.status_code == 200
    assert len(list_res.json()["items"]) == 1

    del_res = client.delete(f"/api/v1/users/me/passkeys/{created['id']}", **auth_hdr)
    assert del_res.status_code == 200
    assert PasskeyCredential.objects.filter(user=user).count() == 0
    assert AuditLog.objects.filter(actor=user, action="auth.passkey_deleted").exists()


@pytest.mark.django_db
def test_passkey_login_sign_count_suspended_and_lockout_and_account_delete():
    user = User.objects.create_user(
        email=None,
        password=None,
        display_name="Passkey Only User",
        is_verified_contact=True,
    )
    cred_id = bytes_to_base64url(b"pk-only-cred-0002")
    pk = PasskeyCredential.objects.create(
        user=user,
        credential_id=cred_id,
        public_key=b"\xa5\x01\x02",
        sign_count=2,
        device_name="Laptop",
    )

    # Login options + verify
    client = Client()
    opt_res = client.post(
        "/api/v1/auth/passkey/login/options",
        data=json.dumps({}),
        content_type="application/json",
    )
    assert opt_res.status_code == 200
    challenge_id = opt_res.json()["challenge_id"]

    with patch(
        "apps.accounts.passkeys.verify_authentication_response",
        return_value=SimpleNamespace(new_sign_count=5),
    ):
        verify_res = client.post(
            "/api/v1/auth/passkey/login/verify",
            data=json.dumps(
                {
                    "challenge_id": challenge_id,
                    "credential": {"id": cred_id, "rawId": cred_id, "type": "public-key", "response": {}},
                }
            ),
            content_type="application/json",
        )
    assert verify_res.status_code == 200
    body = verify_res.json()
    assert body["access_token"]
    assert body["refresh_token"]
    pk.refresh_from_db()
    assert pk.sign_count == 5
    assert pk.last_used_at is not None
    assert AuditLog.objects.filter(actor=user, action="auth.passkey_login").exists()

    # Single-use auth challenge replay -> 401
    with patch(
        "apps.accounts.passkeys.verify_authentication_response",
        return_value=SimpleNamespace(new_sign_count=6),
    ):
        replay = client.post(
            "/api/v1/auth/passkey/login/verify",
            data=json.dumps(
                {
                    "challenge_id": challenge_id,
                    "credential": {"id": cred_id, "type": "public-key", "response": {}},
                }
            ),
            content_type="application/json",
        )
    assert replay.status_code == 401
    assert replay.json()["error"]["code"] == "INVALID_CHALLENGE"

    # Last-auth-method lockout guard when user has no password and no Telegram
    tok = body["access_token"]
    del_guard = client.delete(
        f"/api/v1/users/me/passkeys/{pk.id}",
        HTTP_AUTHORIZATION=f"Bearer {tok}",
    )
    assert del_guard.status_code == 400
    assert del_guard.json()["error"]["code"] == "LAST_AUTH_METHOD"

    # Suspended user cannot log in via Passkey
    user.status = User.Status.SUSPENDED
    user.save(update_fields=["status"])
    opt2 = client.post(
        "/api/v1/auth/passkey/login/options",
        data=json.dumps({}),
        content_type="application/json",
    )
    susp_res = client.post(
        "/api/v1/auth/passkey/login/verify",
        data=json.dumps(
            {
                "challenge_id": opt2.json()["challenge_id"],
                "credential": {"id": cred_id, "type": "public-key", "response": {}},
            }
        ),
        content_type="application/json",
    )
    assert susp_res.status_code == 403
    assert susp_res.json()["error"]["code"] == "ACCOUNT_SUSPENDED"

    # Account deletion removes all passkeys
    user.status = User.Status.ACTIVE
    user.save(update_fields=["status"])
    AuthService.delete_own_account(user=user, confirmation="DELETE")
    assert PasskeyCredential.objects.filter(user=user).count() == 0


@pytest.mark.django_db
def test_passkey_login_options_rate_limit():
    from apps.common.security import SlidingWindowRateLimiter, hash_ip

    ip = "198.51.100.77"
    key = f"passkey_opts:{hash_ip(ip)}"
    SlidingWindowRateLimiter.reset(key, window_seconds=300)
    client = Client()
    try:
        statuses = [
            client.post(
                "/api/v1/auth/passkey/login/options",
                data=json.dumps({}),
                content_type="application/json",
                REMOTE_ADDR=ip,
            ).status_code
            for _ in range(21)
        ]
        assert statuses[:20] == [200] * 20
        assert statuses[20] == 429
    finally:
        SlidingWindowRateLimiter.reset(key, window_seconds=300)
