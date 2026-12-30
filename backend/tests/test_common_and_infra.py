"""Tests for Khmer normalization, aliases, value objects, UUIDv7, health, and seed guards."""

from __future__ import annotations

import time
from decimal import Decimal

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import Client, override_settings

from apps.common.exceptions import ValidationDomainError
from apps.common.models import generate_uuid7
from apps.common.text import build_search_text, make_unicode_slug, normalize_khmer_text
from apps.common.value_objects import KhmerPhoneE164, Money, TelegramHandle


def test_uuid7_is_time_ordered():
    a = generate_uuid7()
    time.sleep(0.002)
    b = generate_uuid7()
    assert a.version == 7
    assert b.version == 7
    assert a < b


def test_khmer_unicode_zwsp_and_digit_normalization():
    raw = "  ទូរ\u200bស័ព្ទ\u200c iPhone \ufeff ១៥   Pro  "
    assert normalize_khmer_text(raw) == "ទូរស័ព្ទ iPhone 15 Pro"
    assert make_unicode_slug("ដីលក់បន្ទាន់!!!") == "ដីលក់បន្ទាន់"


def test_make_unicode_slug_word_boundary_and_khmer_coeng():
    long_en = "Toyota Prius 2012 Option 4 Pearl White Full Option Clean Car Phnom Penh"
    slug_en = make_unicode_slug(long_en, max_length=60)
    assert len(slug_en) <= 60
    assert slug_en.endswith("phnom") or slug_en.endswith("clean-car") or not slug_en.endswith("-")
    assert "car-" not in slug_en[-4:]
    assert not slug_en.endswith("p")

    # Truncating right on a Khmer coeng (\u17d2) must never leave a dangling subscript marker
    khmer_with_coeng = "ក" * 59 + "\u17d2ខ"
    slug_km = make_unicode_slug(khmer_with_coeng, max_length=60)
    assert not slug_km.endswith("\u17d2")
    assert len(slug_km) == 59


def test_bilingual_alias_expansion():
    s1 = build_search_text("Toyota Prius 2010", "White option 4")
    assert "ព្រុស" in s1
    s2 = build_search_text("លក់អាយហ្វូន 15 Pro", "")
    assert "iphone" in s2


def test_value_objects_canonicalize_and_reject_bad_inputs():
    assert KhmerPhoneE164.parse("០១២ ៣៤៥ ៦៧៨").value == "+85512345678"
    assert KhmerPhoneE164.parse("855961234567").value == "+855961234567"
    with pytest.raises(ValidationDomainError):
        KhmerPhoneE164.parse("12345")

    assert TelegramHandle.parse("https://t.me/Sokha_Vanna?start=1").username == "Sokha_Vanna"
    assert TelegramHandle.parse("@mekong_shop").username == "mekong_shop"
    with pytest.raises(ValidationDomainError):
        TelegramHandle.parse("javascript:alert(1)")

    m = Money.parse("៤១០០០", "KHR")
    assert m.amount == Decimal("41000.00")
    assert m.to_usd(Decimal("4100")) == Decimal("10.00")


@pytest.mark.django_db
def test_health_and_openapi_endpoints():
    client = Client()
    assert client.get("/api/v1/health/live").status_code == 200
    r = client.get("/api/v1/health/ready")
    assert r.status_code == 200
    assert r.json()["checks"] == {"database": "ok", "cache": "ok"}
    spec = client.get("/api/v1/openapi.json")
    assert spec.status_code == 200
    assert spec.json()["info"]["title"] == "Mekong (មេគង្គ) API"


@pytest.mark.django_db
@override_settings(DEBUG=False)
def test_seed_demo_blocked_when_debug_false():
    with pytest.raises(CommandError):
        call_command("seed_demo")


def test_parse_database_url_preserves_neon_ssl_options():
    from config.settings.base import parse_database_url

    cfg = parse_database_url(
        "postgresql://mekong:secret@ep-demo.ap-southeast-1.aws.neon.tech:5432/neondb?sslmode=require&channel_binding=require"
    )
    assert cfg["ENGINE"] == "django.db.backends.postgresql"
    assert cfg["NAME"] == "neondb"
    assert cfg["HOST"] == "ep-demo.ap-southeast-1.aws.neon.tech"
    assert cfg["OPTIONS"] == {"sslmode": "require", "channel_binding": "require"}


def test_email_adapter_selection_and_resend_request():
    import json
    from unittest.mock import MagicMock, patch

    from apps.common.adapters import (
        ConsoleEmailAdapter,
        ResendEmailAdapter,
        SmtpEmailAdapter,
        get_email_adapter,
    )

    with override_settings(EMAIL_ADAPTER_BACKEND="console"):
        assert isinstance(get_email_adapter(), ConsoleEmailAdapter)

    with override_settings(EMAIL_ADAPTER_BACKEND="smtp"):
        assert isinstance(get_email_adapter(), SmtpEmailAdapter)

    with override_settings(
        EMAIL_ADAPTER_BACKEND="resend",
        RESEND_API_KEY="re_test_key_123",
        DEFAULT_FROM_EMAIL="Mekong <noreply@mekong.app>",
    ):
        adapter = get_email_adapter()
        assert isinstance(adapter, ResendEmailAdapter)
        mock_resp = MagicMock()
        mock_resp.status = 200
        mock_resp.__enter__.return_value = mock_resp
        mock_resp.__exit__.return_value = False
        with patch("urllib.request.urlopen", return_value=mock_resp) as mock_open:
            adapter.send("buyer@example.com", "Verify", "Hello Mekong")
            mock_open.assert_called_once()
            req = mock_open.call_args.args[0]
            assert req.full_url == "https://api.resend.com/emails"
            assert req.get_method() == "POST"
            assert req.get_header("Authorization") == "Bearer re_test_key_123"
            assert req.get_header("Content-type") == "application/json"
            body = json.loads(req.data.decode("utf-8"))
            assert body == {
                "from": "Mekong <noreply@mekong.app>",
                "to": ["buyer@example.com"],
                "subject": "Verify",
                "text": "Hello Mekong",
            }
