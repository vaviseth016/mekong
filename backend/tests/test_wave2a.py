"""Wave 2A backend tests: Telegram Bot $0 phone verify, KHQR Boost orders, Saved Searches, Admin APIs, Maintenance cron."""

from __future__ import annotations

import io
import json
from datetime import timedelta

import pytest
from django.test import Client, override_settings
from django.utils import timezone
from PIL import Image

from apps.accounts.telegram_bot import TelegramBotService
from apps.common.exceptions import ConflictError, ForbiddenError, RateLimitedError
from apps.listings.models import Listing, SavedSearch
from apps.listings.services import ListingLifecycleService, SavedSearchService
from apps.moderation.models import Report
from apps.moderation.services import ModerationService
from apps.promotions.models import BoostOrder
from apps.promotions.services import BoostService
from apps.search.adapters import DatabaseSearchAdapter, SearchQuery


def _make_slip_bytes(color=(20, 120, 110), size=(400, 600)) -> bytes:
    img = Image.new("RGB", size, color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.mark.django_db
@override_settings(TELEGRAM_WEBHOOK_SECRET="wh-secret-123", TELEGRAM_BOT_USERNAME="mekong_test_bot")
def test_telegram_link_phone_verification_antispoof_and_quota(make_user, ref_data):
    user = make_user("tgverify@example.com", phone="+85512000001")
    link = TelegramBotService.create_link_token(user)
    assert "t.me/mekong_test_bot?start=" in link["deep_link_url"]

    # Wrong webhook secret rejected
    with pytest.raises(ForbiddenError):
        TelegramBotService.handle_webhook({"message": {}}, secret_header="wrong")

    # /start <token> links telegram_id
    res1 = TelegramBotService.handle_webhook(
        {
            "message": {
                "from": {"id": 99887766, "username": "kh_verified"},
                "chat": {"id": 99887766},
                "text": f"/start {link['token']}",
            }
        },
        secret_header="wh-secret-123",
    )
    assert res1["handled"] == "telegram_linked"

    # Spoofed contact (contact.user_id != from.id) rejected
    with pytest.raises(ForbiddenError) as exc:
        TelegramBotService.handle_webhook(
            {
                "message": {
                    "from": {"id": 99887766},
                    "chat": {"id": 99887766},
                    "contact": {"user_id": 11111111, "phone_number": "85512345678"},
                }
            },
            secret_header="wh-secret-123",
        )
    assert exc.value.code == "CONTACT_OWNER_MISMATCH"

    # Genuine shared contact verifies phone +855
    res2 = TelegramBotService.handle_webhook(
        {
            "message": {
                "from": {"id": 99887766},
                "chat": {"id": 99887766},
                "contact": {"user_id": 99887766, "phone_number": "85512345678"},
            }
        },
        secret_header="wh-secret-123",
    )
    assert res2["handled"] == "phone_verified"
    user.refresh_from_db()
    assert user.is_phone_verified is True
    assert user.phone_e164 == "+85512345678"

    # Verified phone quota is 25/day (can post >10 listings)
    for i in range(11):
        ListingLifecycleService.create_listing(
            seller=user,
            category_id=ref_data["general"].id,
            location_id=ref_data["pp"].id,
            title=f"Verified Seller Item {i}",
            description="Testing quota 25",
            price_amount="15",
            currency="USD",
        )
    assert Listing.objects.filter(seller=user).count() == 11


@pytest.mark.django_db
def test_boost_khqr_dedupe_approve_cap_and_autorevoke(make_user, ref_data):
    seller = make_user("boostseller@example.com", phone="+85512888999")
    admin = make_user("boostadmin@example.com", role="admin")

    listings = [
        ListingLifecycleService.create_listing(
            seller=seller,
            category_id=ref_data["general"].id,
            location_id=ref_data["pp"].id,
            title=f"Organic Item {i}",
            description="desc",
            price_amount="20",
            currency="USD",
        )
        for i in range(6)
    ]
    # Make seller older than 7 days if needed — we already posted 6; test slip & featured cap
    slip = _make_slip_bytes((15, 118, 110))
    order = BoostService.create_order(
        seller=seller,
        listing_id=listings[0].id,
        package_type=BoostOrder.PackageType.HOME_FEATURED,
        slip_bytes=slip,
    )
    assert order.status == BoostOrder.Status.PENDING
    assert order.reference_code.startswith("MK-")

    # Duplicate slip sha256 blocked
    with pytest.raises(ConflictError) as exc:
        BoostService.create_order(
            seller=seller,
            listing_id=listings[1].id,
            package_type=BoostOrder.PackageType.HOME_FEATURED,
            slip_bytes=slip,
        )
    assert exc.value.code == "DUPLICATE_PAYMENT_SLIP"

    # Admin approves order
    approved = BoostService.review_order(actor=admin, order_id=order.id, action="approve")
    assert approved.status == BoostOrder.Status.APPROVED
    listings[0].refresh_from_db()
    assert listings[0].featured_tier == "home"

    # Search cap: limit=5 -> max_featured = max(1, floor(5*0.2)) = 1
    res = DatabaseSearchAdapter().search(SearchQuery(sort="newest", limit=5))
    assert len(res.items) == 5
    assert res.items[0].id == listings[0].id

    # 5 unique scam reports auto-hide listing AND auto-revoke active boost (no refund)
    for i in range(5):
        rep = make_user(f"brep{i}@example.com", phone=f"+8551200020{i}", telegram=f"brep_{i}")
        ModerationService.submit_report(reporter=rep, listing_id=listings[0].id, reason=Report.Reason.SCAM)

    order.refresh_from_db()
    listings[0].refresh_from_db()
    assert order.status == BoostOrder.Status.REVOKED
    assert listings[0].featured_tier == ""
    assert listings[0].featured_until is None


@pytest.mark.django_db
def test_saved_search_limits_and_hourly_alert_throttle(make_user, ref_data):
    member = make_user("ssmember@example.com", phone="+85512444555")
    member.telegram_id = 55667788
    member.save(update_fields=["telegram_id"])

    for i in range(5):
        SavedSearchService.create(user=member, name=f"Alert {i}", query_params={"q": "Prius"})
    with pytest.raises(RateLimitedError) as exc:
        SavedSearchService.create(user=member, name="Overflow", query_params={"q": "iPhone"})
    assert exc.value.code == "SAVED_SEARCH_LIMIT_REACHED"

    # Backdate created_at so new listing counts as newer
    ss = SavedSearch.objects.filter(user=member).first()
    ss.created_at = timezone.now() - timedelta(hours=2)
    ss.save(update_fields=["created_at"])

    seller = make_user("ssseller@example.com", phone="+85512444666")
    ListingLifecycleService.create_listing(
        seller=seller,
        category_id=ref_data["cars"].id,
        location_id=ref_data["pp"].id,
        title="Toyota Prius 2015",
        description="Fresh listing",
        price_amount="15000",
        currency="USD",
    )

    assert SavedSearchService.dispatch_alerts() == 5
    # Second immediate call throttled (max 1/hour)
    assert SavedSearchService.dispatch_alerts() == 0


@pytest.mark.django_db
def test_admin_overview_audit_logs_and_maintenance_endpoint(make_user):
    make_user("m_member@example.com", password="StrongPassword123!", role="member")
    make_user("m_admin@example.com", password="StrongPassword123!", role="admin")
    client = Client()

    # Member forbidden on /admin/overview
    tok_member = client.post(
        "/api/v1/auth/login",
        data=json.dumps({"email": "m_member@example.com", "password": "StrongPassword123!"}),
        content_type="application/json",
    ).json()["access_token"]
    assert (
        client.get("/api/v1/admin/overview", HTTP_AUTHORIZATION=f"Bearer {tok_member}").status_code
        == 403
    )

    # Admin allowed on /admin/overview & /admin/audit-logs
    tok_admin = client.post(
        "/api/v1/auth/login",
        data=json.dumps({"email": "m_admin@example.com", "password": "StrongPassword123!"}),
        content_type="application/json",
    ).json()["access_token"]
    ov = client.get("/api/v1/admin/overview", HTTP_AUTHORIZATION=f"Bearer {tok_admin}")
    assert ov.status_code == 200
    assert "pending_boosts" in ov.json()
    logs = client.get("/api/v1/admin/audit-logs", HTTP_AUTHORIZATION=f"Bearer {tok_admin}")
    assert logs.status_code == 200
    assert "items" in logs.json()

    # Maintenance endpoint returns 404 when secret unset
    with override_settings(MAINTENANCE_CRON_SECRET=""):
        r404 = client.post(
            "/api/v1/internal/maintenance/run",
            data=json.dumps({"scope": "hourly"}),
            content_type="application/json",
        )
        assert r404.status_code == 404

    # Wrong secret -> 403, valid secret -> 200
    with override_settings(MAINTENANCE_CRON_SECRET="cron-secret-xyz"):
        r403 = client.post(
            "/api/v1/internal/maintenance/run",
            data=json.dumps({"scope": "hourly"}),
            content_type="application/json",
            HTTP_X_MAINTENANCE_SECRET="wrong",
        )
        assert r403.status_code == 403
        r200 = client.post(
            "/api/v1/internal/maintenance/run",
            data=json.dumps({"scope": "all"}),
            content_type="application/json",
            HTTP_X_MAINTENANCE_SECRET="cron-secret-xyz",
        )
        assert r200.status_code == 200
        assert r200.json()["flushed_views"] is True


@pytest.mark.django_db
def test_seed_bulk_and_clean_roundtrip(ref_data):
    from django.core.management import call_command
    from django.core.management.base import CommandError

    from apps.accounts.models import User
    from apps.listings.models import Listing
    from apps.moderation.models import BlockedIdentifier, Report
    from apps.promotions.models import BoostOrder

    # Hard-blocked when DEBUG=False (G-08)
    with override_settings(DEBUG=False):
        with pytest.raises(CommandError):
            call_command("seed_bulk", count=10)

    with override_settings(DEBUG=True):
        call_command("seed_bulk", count=60)
        assert Listing.objects.filter(seller__email__endswith="@mekong-bulk.local").count() == 60
        assert BoostOrder.objects.filter(status=BoostOrder.Status.PENDING).count() >= 1
        assert BoostOrder.objects.filter(status=BoostOrder.Status.APPROVED).count() >= 1
        assert Report.objects.filter(status=Report.Status.OPEN).count() >= 1
        assert BlockedIdentifier.objects.filter(reason__startswith="[bulk-demo]").count() == 4

        client = Client()
        feed_res = client.get("/api/v1/listings/?limit=20&sort=newest")
        assert feed_res.status_code == 200
        payload = feed_res.json()
        assert payload["has_more"] is True
        featured_on_page1 = sum(1 for item in payload["items"] if item.get("is_featured"))
        assert featured_on_page1 == 4
        assert all(item.get("featured_tier") == "home" for item in payload["items"][:4])

        call_command("seed_bulk", clean=True)
        assert User.objects.filter(email__endswith="@mekong-bulk.local").count() == 0
        assert Listing.all_objects.filter(seller__email__endswith="@mekong-bulk.local").count() == 0
        assert BlockedIdentifier.objects.filter(reason__startswith="[bulk-demo]").count() == 0


@pytest.mark.django_db
def test_listing_condition_like_new_and_for_parts_supported(make_user, make_test_image_bytes, ref_data):
    from apps.media.services import MediaService

    seller = make_user("cond_seller@example.com", password="StrongPassword123!")
    img = MediaService.upload_staged_image(
        uploader=seller,
        raw_bytes=make_test_image_bytes(size=(500, 500), color=(40, 110, 90)),
    )
    client = Client()
    tok = client.post(
        "/api/v1/auth/login",
        data=json.dumps({"email": "cond_seller@example.com", "password": "StrongPassword123!"}),
        content_type="application/json",
    ).json()["access_token"]

    res = client.post(
        "/api/v1/listings/",
        data=json.dumps(
            {
                "category_id": str(ref_data["cars"].id),
                "location_id": str(ref_data["pp"].id),
                "title": "Toyota Prius Like New",
                "description": "Spotless condition",
                "price_amount": "15500",
                "currency": "USD",
                "condition": "like_new",
                "image_ids": [str(img.id)],
                "publish": True,
            }
        ),
        content_type="application/json",
        HTTP_AUTHORIZATION=f"Bearer {tok}",
    )
    assert res.status_code == 201
    assert res.json()["condition"] == "like_new"

    filt = client.get("/api/v1/listings/?condition=like_new")
    assert filt.status_code == 200
    assert any(item["title"] == "Toyota Prius Like New" for item in filt.json()["items"])


@pytest.mark.django_db
def test_enriched_search_text_and_saved_search_early_exit(make_user, ref_data):
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    from apps.accounts.models import User
    from apps.listings.models import Listing, Location, SavedSearch
    from apps.listings.services import ListingLifecycleService, SavedSearchService

    seller = make_user("enrich_seller@example.com", password="StrongPassword123!")
    watcher = User.objects.create_user(
        email="watcher_b3@example.com",
        password="StrongPassword123!",
        display_name="Watcher",
        telegram_id=880000123,
        is_verified_contact=True,
    )
    pp = Location.objects.get(slug="pp-toul-kork") if Location.objects.filter(slug="pp-toul-kork").exists() else ref_data["pp"]
    lst = ListingLifecycleService.create_listing(
        seller=seller,
        category_id=ref_data["cars"].id,
        location_id=pp.id,
        title="Mazda CX-5 2020",
        description="Clean SUV",
        price_amount="23000",
        currency="USD",
        publish=True,
    )
    # search_text now includes hierarchy names directly
    assert pp.name_en.lower() in lst.search_text
    if pp.parent_id and pp.parent:
        assert pp.parent.name_km.lower() in lst.search_text
        assert pp.parent.name_en.lower() in lst.search_text

    # Single-column search matches parent province without JOIN OR clauses
    client = Client()
    q_res = client.get("/api/v1/listings/?q=" + (pp.parent.name_en if pp.parent_id and pp.parent else pp.name_en))
    assert q_res.status_code == 200
    assert any(item["id"] == str(lst.id) for item in q_res.json()["items"])

    # SavedSearch dispatch early-exits when no newer listing exists (<= 2 SQL queries)
    SavedSearch.objects.create(user=watcher, name="Mazda Watch", query_params={"q": "Mazda"})
    with CaptureQueriesContext(connection) as ctx:
        sent = SavedSearchService.dispatch_alerts()
    assert sent == 0
    assert len(ctx) <= 2

    # When a matching newer listing is created, dispatch sends 1 alert
    ListingLifecycleService.create_listing(
        seller=seller,
        category_id=ref_data["cars"].id,
        location_id=pp.id,
        title="Mazda 3 2022 Sedan",
        description="Fresh arrival",
        price_amount="19500",
        currency="USD",
        publish=True,
    )
    assert SavedSearchService.dispatch_alerts() == 1


@pytest.mark.django_db
@override_settings(
    TELEGRAM_BOT_TOKEN="12345:TEST_TOKEN",
    TELEGRAM_BOT_USERNAME="mekong_test_bot",
    TELEGRAM_WEBHOOK_SECRET="wh-secret-999",
    ADMIN_ALERT_BACKEND="telegram",
    ADMIN_TELEGRAM_CHAT_ID="999111222",
    EMAIL_ADAPTER_BACKEND="resend",
    RESEND_API_KEY="re_test_999",
)
def test_telegram_commands_webhook_resilience_and_admin_integrations(make_user):
    from unittest.mock import MagicMock, patch

    client = Client()

    # Plain /start and /myid commands
    with patch("apps.accounts.telegram_bot.TelegramBotNotifier.send_message", return_value=True) as mock_send:
        r_start = client.post(
            "/api/v1/telegram/webhook",
            data=json.dumps(
                {"message": {"from": {"id": 424242}, "chat": {"id": 424242}, "text": "/start"}}
            ),
            content_type="application/json",
            HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN="wh-secret-999",
        )
        assert r_start.status_code == 200
        assert r_start.json()["handled"] == "welcome"
        assert mock_send.called

        r_myid = client.post(
            "/api/v1/telegram/webhook",
            data=json.dumps(
                {"message": {"from": {"id": 424242}, "chat": {"id": 424242}, "text": "/myid"}}
            ),
            content_type="application/json",
            HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN="wh-secret-999",
        )
        assert r_myid.status_code == 200
        assert r_myid.json()["handled"] == "myid"
        assert r_myid.json()["chat_id"] == 424242

    # Wrong webhook secret still returns 403
    r_bad_secret = client.post(
        "/api/v1/telegram/webhook",
        data=json.dumps({"message": {}}),
        content_type="application/json",
        HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN="wrong-secret",
    )
    assert r_bad_secret.status_code == 403

    # User-facing domain errors return 200 handled=error so Telegram won't retry-storm
    with patch("apps.accounts.telegram_bot.TelegramBotNotifier.send_message", return_value=True):
        r_bad_tok = client.post(
            "/api/v1/telegram/webhook",
            data=json.dumps(
                {"message": {"from": {"id": 424242}, "chat": {"id": 424242}, "text": "/start invalid_tok"}}
            ),
            content_type="application/json",
            HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN="wh-secret-999",
        )
        assert r_bad_tok.status_code == 200
        assert r_bad_tok.json()["handled"] == "error"
        assert r_bad_tok.json()["code"] == "INVALID_TELEGRAM_LINK"

    # Admin integration endpoints: member forbidden, admin allowed
    make_user("int_member@example.com", password="StrongPassword123!", role="member")
    make_user("int_admin@example.com", password="StrongPassword123!", role="admin")

    tok_member = client.post(
        "/api/v1/auth/login",
        data=json.dumps({"email": "int_member@example.com", "password": "StrongPassword123!"}),
        content_type="application/json",
    ).json()["access_token"]
    assert (
        client.get("/api/v1/admin/integrations/status", HTTP_AUTHORIZATION=f"Bearer {tok_member}").status_code
        == 403
    )

    tok_admin = client.post(
        "/api/v1/auth/login",
        data=json.dumps({"email": "int_admin@example.com", "password": "StrongPassword123!"}),
        content_type="application/json",
    ).json()["access_token"]
    st = client.get("/api/v1/admin/integrations/status", HTTP_AUTHORIZATION=f"Bearer {tok_admin}")
    assert st.status_code == 200
    body = st.json()
    assert body["email_backend"] == "resend"
    assert body["email_configured"] is True
    assert body["telegram_bot_configured"] is True
    assert body["admin_telegram_chat_id_set"] is True
    assert "TEST_TOKEN" not in json.dumps(body)
    assert "re_test_999" not in json.dumps(body)

    # Mock setWebhook call
    mock_resp = MagicMock()
    mock_resp.read.return_value = json.dumps({"ok": True, "result": True, "description": "Webhook was set"}).encode("utf-8")
    mock_resp.__enter__.return_value = mock_resp
    mock_resp.__exit__.return_value = False
    with patch("urllib.request.urlopen", return_value=mock_resp) as mock_open:
        rw = client.post("/api/v1/admin/telegram/setup-webhook", HTTP_AUTHORIZATION=f"Bearer {tok_admin}")
        assert rw.status_code == 200
        assert rw.json()["ok"] is True
        mock_open.assert_called_once()
        req = mock_open.call_args.args[0]
        assert req.full_url == "https://api.telegram.org/bot12345:TEST_TOKEN/setWebhook"
        sent = json.loads(req.data.decode("utf-8"))
        assert sent["secret_token"] == "wh-secret-999"
        assert sent["url"].endswith("/api/v1/telegram/webhook")

    # Test alert & test email endpoints
    with patch("apps.common.adapters.TelegramBotAlertAdapter.notify") as mock_alert:
        ra = client.post("/api/v1/admin/telegram/test-alert", HTTP_AUTHORIZATION=f"Bearer {tok_admin}")
        assert ra.status_code == 200
        assert ra.json()["sent"] is True
        mock_alert.assert_called_once()

    with patch("apps.common.adapters.ResendEmailAdapter.send") as mock_email:
        re_ = client.post("/api/v1/admin/email/test", HTTP_AUTHORIZATION=f"Bearer {tok_admin}")
        assert re_.status_code == 200
        assert re_.json()["sent"] is True
        mock_email.assert_called_once()
