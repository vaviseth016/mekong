"""Tests for media pipeline (magic bytes, EXIF strip, dHash, IDOR, cleanup) and listing rules."""

from __future__ import annotations

import io
from datetime import timedelta
from decimal import Decimal

import pytest
from django.test import Client
from django.utils import timezone
from PIL import Image

from apps.common.exceptions import ForbiddenError, ValidationDomainError
from apps.listings.models import Listing
from apps.listings.services import ListingLifecycleService
from apps.media.models import ListingImage
from apps.media.pipeline import compute_dhash, dhash_hamming_distance, process_uploaded_image
from apps.media.services import MediaService
from apps.moderation.models import AuditLog, BlockedIdentifier, Report
from apps.moderation.services import BlocklistService, ModerationService
from apps.search.adapters import DatabaseSearchAdapter, SearchQuery


@pytest.mark.django_db
def test_media_magic_bytes_and_exif_gps_strip(make_user, make_test_image_bytes):
    # Fake PHP file renamed as .jpg must be rejected
    with pytest.raises(ValidationDomainError) as exc:
        process_uploaded_image(b"<?php echo 'hack'; ?>")
    assert exc.value.code == "INVALID_IMAGE_FORMAT"

    # Real JPEG with GPS EXIF -> WebP output contains zero EXIF metadata
    raw_gps = make_test_image_bytes(size=(600, 600), with_gps=True)
    processed = process_uploaded_image(raw_gps)
    with Image.open(io.BytesIO(processed.display_bytes)) as out:
        assert out.format == "WEBP"
        assert len(out.getexif()) == 0
        assert "exif" not in out.info


@pytest.mark.django_db
def test_media_dhash_crop_dedupe_idor_and_orphan_cleanup(make_user, make_test_image_bytes, ref_data):
    seller_a = make_user("a@example.com")
    seller_b = make_user("b@example.com", phone="+85512999111", telegram="seller_b")

    orig_bytes = make_test_image_bytes(size=(500, 500), color=(30, 100, 150))
    # Slightly cropped copy (5px border removed) -> near-identical dHash
    with Image.open(io.BytesIO(orig_bytes)) as im:
        cropped = im.crop((5, 5, 495, 495))
        buf = io.BytesIO()
        cropped.save(buf, format="JPEG")
        cropped_bytes = buf.getvalue()

    img_a = MediaService.upload_staged_image(uploader=seller_a, raw_bytes=orig_bytes)
    img_a_dup = MediaService.upload_staged_image(uploader=seller_a, raw_bytes=cropped_bytes)
    assert dhash_hamming_distance(img_a.dhash, img_a_dup.dhash) <= 5

    # Seller B cannot attach seller A's staged image (Anti-IDOR)
    with pytest.raises(ForbiddenError):
        ListingLifecycleService.create_listing(
            seller=seller_b,
            category_id=ref_data["general"].id,
            location_id=ref_data["pp"].id,
            title="Stolen image test",
            description="desc",
            price_amount="30",
            currency="USD",
            image_ids=[img_a.id],
        )

    # First listing attaches img_a cleanly; second listing with cropped copy fails dHash dedupe
    ListingLifecycleService.create_listing(
        seller=seller_a,
        category_id=ref_data["general"].id,
        location_id=ref_data["pp"].id,
        title="First valid item",
        description="desc",
        price_amount="50",
        currency="USD",
        image_ids=[img_a.id],
    )
    with pytest.raises(ValidationDomainError) as exc:
        ListingLifecycleService.create_listing(
            seller=seller_a,
            category_id=ref_data["general"].id,
            location_id=ref_data["pp"].id,
            title="Second distinct title",
            description="desc",
            price_amount="60",
            currency="USD",
            image_ids=[img_a_dup.id],
        )
    assert exc.value.code == "DUPLICATE_IMAGE"

    # Orphan cleanup removes only >24h staged images
    old_orphan = MediaService.upload_staged_image(uploader=seller_b, raw_bytes=make_test_image_bytes(color=(200, 30, 50)))
    ListingImage.objects.filter(id=old_orphan.id).update(created_at=timezone.now() - timedelta(hours=26))
    removed = MediaService.cleanup_orphan_staged_images()
    assert removed >= 1
    assert not ListingImage.objects.filter(id=old_orphan.id).exists()


@pytest.mark.django_db
def test_multicurrency_sort_cursor_and_khmer_alias_search(make_user, ref_data):
    seller = make_user("sort@example.com")
    # $1,200 USD vs 20,000 KHR (~$4.88)
    l_usd = ListingLifecycleService.create_listing(
        seller=seller,
        category_id=ref_data["cars"].id,
        location_id=ref_data["toul_kork"].id,
        title="Toyota Prius 2012",
        description="Clean hybrid",
        price_amount="1200",
        currency="USD",
    )
    l_khr = ListingLifecycleService.create_listing(
        seller=seller,
        category_id=ref_data["general"].id,
        location_id=ref_data["siem_reap"].id,
        title="សៀវភៅខ្មែរ",
        description="Used book",
        price_amount="20000",
        currency="KHR",
    )
    # KHR < 1,000 rejected (G-03)
    with pytest.raises(ValidationDomainError) as exc:
        ListingLifecycleService.create_listing(
            seller=seller,
            category_id=ref_data["general"].id,
            location_id=ref_data["pp"].id,
            title="Wrong currency typo",
            description="desc",
            price_amount="500",
            currency="KHR",
        )
    assert exc.value.code == "KHR_BELOW_MINIMUM"

    # $1 vehicle clickbait rejected
    with pytest.raises(ValidationDomainError) as exc2:
        ListingLifecycleService.create_listing(
            seller=seller,
            category_id=ref_data["cars"].id,
            location_id=ref_data["pp"].id,
            title="Fake $1 Car",
            description="clickbait",
            price_amount="1",
            currency="USD",
        )
    assert exc2.value.code == "UNREALISTIC_PRICE"

    adapter = DatabaseSearchAdapter()
    # price_desc puts $1,200 USD BEFORE 20,000 KHR!
    res = adapter.search(SearchQuery(sort="price_desc", limit=1))
    assert res.items[0].id == l_usd.id
    assert res.has_more and res.next_cursor
    page2 = adapter.search(SearchQuery(sort="price_desc", cursor=res.next_cursor, limit=1))
    assert page2.items[0].id == l_khr.id
    assert not page2.has_more

    # Bilingual alias search: Khmer "ព្រុស" finds English "Toyota Prius"
    alias_res = adapter.search(SearchQuery(q="ព្រុស"))
    assert [i.id for i in alias_res.items] == [l_usd.id]

    # Province subtree search finds listing inside Toul Kork district
    pp_res = adapter.search(SearchQuery(location_slug_or_id="phnom-penh"))
    assert l_usd.id in [i.id for i in pp_res.items]


@pytest.mark.django_db
def test_patch_anti_bait_and_switch_and_contact_privacy(make_user, ref_data):
    seller = make_user("priv@example.com", phone="+85512777888", telegram="priv_shop")
    listing = ListingLifecycleService.create_listing(
        seller=seller,
        category_id=ref_data["phones"].id,
        location_id=ref_data["toul_kork"].id,
        title="iPhone 15 Pro",
        description="Good condition",
        price_amount="800",
        currency="USD",
        allow_phone=False,
        allow_telegram=True,
    )

    # Prohibited keyword blocked on PATCH (G-02)
    with pytest.raises(ValidationDomainError) as exc:
        ListingLifecycleService.update_listing(
            owner=seller,
            listing_id=listing.id,
            data={"title": "ផ្សាយ កាស៊ីណូ 855bet"},
        )
    assert exc.value.code == "PROHIBITED_CONTENT"

    # Top-level category locked after publish (G-02)
    with pytest.raises(ForbiddenError) as exc2:
        ListingLifecycleService.update_listing(
            owner=seller,
            listing_id=listing.id,
            data={"category_id": ref_data["general"].id},
        )
    assert exc2.value.code == "CATEGORY_LOCKED"

    # >50% price change logged to AuditLog
    ListingLifecycleService.update_listing(
        owner=seller,
        listing_id=listing.id,
        data={"price_amount": "300"},
    )
    assert AuditLog.objects.filter(action="listing.significant_edit", target_id=str(listing.id)).exists()

    # Public GET hides phone & Telegram PII and performs zero DB view updates
    client = Client()
    detail_resp = client.get(f"/api/v1/listings/{listing.canonical_path.split('/')[-1]}")
    assert detail_resp.status_code == 200
    body = detail_resp.content.decode("utf-8")
    assert "+85512777888" not in body
    assert "priv_shop" not in body
    assert detail_resp.json()["view_count"] == 0

    # View endpoint deduplicates per IP for 15 minutes
    assert client.post(f"/api/v1/listings/{listing.id}/view").json()["counted"] is True
    assert client.post(f"/api/v1/listings/{listing.id}/view").json()["counted"] is False
    listing.refresh_from_db()
    assert listing.view_count == 1

    # reveal-contact honors allow_phone=False, allow_telegram=True (G-01)
    rev_resp = client.post(
        f"/api/v1/listings/{listing.id}/reveal-contact",
        data="{}",
        content_type="application/json",
    )
    assert rev_resp.status_code == 200
    rev = rev_resp.json()
    assert rev["phone_e164"] is None
    assert rev["telegram_username"] == "priv_shop"


@pytest.mark.django_db
def test_hybrid_discount_auto_price_drop_and_on_sale_filter(make_user, ref_data):
    seller = make_user("sale@example.com", phone="+85512888999")
    # 1. Invalid discounts rejected (<= price, < 5%, > 70%)
    for bad_orig in ("80", "100", "102", "400"):
        with pytest.raises(ValidationDomainError) as exc:
            ListingLifecycleService.create_listing(
                seller=seller,
                category_id=ref_data["general"].id,
                location_id=ref_data["pp"].id,
                title=f"Bad Discount {bad_orig}",
                description="Test",
                price_amount="100",
                original_price_amount=bad_orig,
                currency="USD",
            )
        assert exc.value.code == "INVALID_DISCOUNT"

    # 2. Valid explicit discount on create (15% off)
    disc_item = ListingLifecycleService.create_listing(
        seller=seller,
        category_id=ref_data["general"].id,
        location_id=ref_data["pp"].id,
        title="Discounted Speaker",
        description="On sale now",
        price_amount="85",
        original_price_amount="100",
        currency="USD",
    )
    assert disc_item.discount_percent == 15
    assert str(disc_item.original_price_amount) == "100.00"

    # 3. Normal listing -> Auto Price-Drop when lowered via PATCH
    normal_item = ListingLifecycleService.create_listing(
        seller=seller,
        category_id=ref_data["general"].id,
        location_id=ref_data["pp"].id,
        title="Normal Desk Lamp",
        description="No discount yet",
        price_amount="50",
        currency="USD",
    )
    assert normal_item.discount_percent == 0
    assert normal_item.original_price_amount is None

    # Filter on_sale=true before price drop returns only disc_item
    client = Client()
    r1 = client.get("/api/v1/listings/?on_sale=true")
    assert r1.status_code == 200
    assert [i["id"] for i in r1.json()["items"]] == [str(disc_item.id)]

    # Lower price by 20% -> Auto Price-Drop records original_price_amount=50, discount_percent=20
    dropped = ListingLifecycleService.update_listing(
        owner=seller,
        listing_id=normal_item.id,
        data={"price_amount": "40"},
    )
    assert dropped.discount_percent == 20
    assert str(dropped.original_price_amount) == "50.00"
    assert dropped.price_dropped_at is not None

    r2 = client.get("/api/v1/listings/?on_sale=true")
    assert r2.status_code == 200
    assert {i["id"] for i in r2.json()["items"]} == {str(disc_item.id), str(normal_item.id)}

    # Raising price back to original clears discount
    restored = ListingLifecycleService.update_listing(
        owner=seller,
        listing_id=normal_item.id,
        data={"price_amount": "50"},
    )
    assert restored.discount_percent == 0
    assert restored.original_price_amount is None


@pytest.mark.django_db
def test_report_autohide_blocklist_and_immutable_audit_log(make_user, ref_data):
    mod = make_user("adminmod@example.com", role="moderator")
    seller = make_user("bad@example.com", phone="+85596777000", telegram="bad_scam")
    listing = ListingLifecycleService.create_listing(
        seller=seller,
        category_id=ref_data["general"].id,
        location_id=ref_data["pp"].id,
        title="Suspicious Deal",
        description="Too cheap",
        price_amount="10",
        currency="USD",
    )

    # 5 unique reports trigger auto-hide
    for i in range(5):
        rep = make_user(f"rep{i}@example.com", phone=f"+8551200010{i}", telegram=f"rep_u_{i}")
        _, auto_hidden = ModerationService.submit_report(
            reporter=rep,
            listing_id=listing.id,
            reason=Report.Reason.SCAM,
        )
        assert auto_hidden == (i == 4)

    listing.refresh_from_db()
    assert listing.status == Listing.Status.HIDDEN

    # Blocklist stops scammer phone reuse on registration (A-03)
    BlocklistService.add_block(
        actor=mod,
        identifier_type=BlockedIdentifier.IdentifierType.PHONE_E164,
        value="096 777 000",
        reason="Confirmed scam",
    )
    with pytest.raises(ForbiddenError) as exc:
        BlocklistService.assert_not_blocked(phone_e164="+85596777000")
    assert exc.value.code == "IDENTIFIER_BLOCKED"

    # AuditLog is strictly append-only
    log = AuditLog.objects.first()
    with pytest.raises(PermissionError):
        log.reason = "tampered"
        log.save()
    with pytest.raises(PermissionError):
        log.delete()
    with pytest.raises(PermissionError):
        AuditLog.objects.filter(id=log.id).delete()


@pytest.mark.django_db
def test_listing_http_create_patch_delete_routes(make_user, make_test_image_bytes, ref_data):
    """Regression test: GET/PATCH/DELETE share /api/v1/listings/{slug_or_id} without 405."""
    import json

    seller = make_user("routes@example.com", password="StrongPassword123!", phone="+85512999111")
    img = MediaService.upload_staged_image(
        uploader=seller,
        raw_bytes=make_test_image_bytes(size=(500, 500), color=(40, 120, 90)),
    )
    client = Client()
    login_resp = client.post(
        "/api/v1/auth/login",
        data=json.dumps({"email": "routes@example.com", "password": "StrongPassword123!"}),
        content_type="application/json",
    )
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]
    headers = {"HTTP_AUTHORIZATION": f"Bearer {token}"}

    create_resp = client.post(
        "/api/v1/listings/",
        data=json.dumps(
            {
                "category_id": str(ref_data["general"].id),
                "location_id": str(ref_data["pp"].id),
                "title": "HTTP Route Test Item",
                "description": "Testing create, patch, and delete routes.",
                "price_amount": "50",
                "currency": "USD",
                "price_type": "fixed",
                "condition": "used",
                "allow_phone": True,
                "allow_telegram": False,
                "image_ids": [str(img.id)],
                "publish": True,
            }
        ),
        content_type="application/json",
        **headers,
    )
    assert create_resp.status_code == 201
    listing_id = create_resp.json()["id"]

    patch_resp = client.patch(
        f"/api/v1/listings/{listing_id}",
        data=json.dumps({"title": "HTTP Route Test Item Updated"}),
        content_type="application/json",
        **headers,
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["title"] == "HTTP Route Test Item Updated"

    del_resp = client.delete(f"/api/v1/listings/{listing_id}", **headers)
    assert del_resp.status_code == 200
    assert del_resp.json() == {"deleted": True}


@pytest.mark.django_db
def test_publish_listing_requires_at_least_one_image(make_user, make_test_image_bytes, ref_data):
    import json

    seller = make_user("reqimg@example.com", password="StrongPassword123!", phone="+85512888777")
    img = MediaService.upload_staged_image(
        uploader=seller,
        raw_bytes=make_test_image_bytes(size=(500, 500), color=(20, 140, 110)),
    )
    client = Client()
    login_resp = client.post(
        "/api/v1/auth/login",
        data=json.dumps({"email": "reqimg@example.com", "password": "StrongPassword123!"}),
        content_type="application/json",
    )
    assert login_resp.status_code == 200
    headers = {"HTTP_AUTHORIZATION": f"Bearer {login_resp.json()['access_token']}"}

    base_payload = {
        "category_id": str(ref_data["general"].id),
        "location_id": str(ref_data["pp"].id),
        "title": "Mandatory Photo Check Item",
        "description": "Must include at least one uploaded photo to publish.",
        "price_amount": "25",
        "currency": "USD",
        "price_type": "fixed",
        "condition": "used",
        "allow_phone": True,
        "allow_telegram": False,
    }

    # Publish without image -> 400 IMAGE_REQUIRED
    fail_resp = client.post(
        "/api/v1/listings/",
        data=json.dumps({**base_payload, "image_ids": [], "publish": True}),
        content_type="application/json",
        **headers,
    )
    assert fail_resp.status_code == 400
    assert fail_resp.json()["error"]["code"] == "IMAGE_REQUIRED"

    # Draft without image -> 201 OK
    draft_resp = client.post(
        "/api/v1/listings/",
        data=json.dumps({**base_payload, "image_ids": [], "publish": False}),
        content_type="application/json",
        **headers,
    )
    assert draft_resp.status_code == 201

    # Active listing with image succeeds, then clearing image_ids via PATCH fails -> 400 IMAGE_REQUIRED
    ok_resp = client.post(
        "/api/v1/listings/",
        data=json.dumps(
            {
                **base_payload,
                "title": "Mandatory Photo Check Item Active",
                "image_ids": [str(img.id)],
                "publish": True,
            }
        ),
        content_type="application/json",
        **headers,
    )
    assert ok_resp.status_code == 201
    active_id = ok_resp.json()["id"]

    patch_clear = client.patch(
        f"/api/v1/listings/{active_id}",
        data=json.dumps({"image_ids": []}),
        content_type="application/json",
        **headers,
    )
    assert patch_clear.status_code == 400
    assert patch_clear.json()["error"]["code"] == "IMAGE_REQUIRED"


@pytest.mark.django_db
def test_search_total_count_location_matching_and_suggest_endpoint(make_user, ref_data):
    seller = make_user("searchplus@example.com", phone="+85512333444")
    listing = ListingLifecycleService.create_listing(
        seller=seller,
        category_id=ref_data["cars"].id,
        location_id=ref_data["toul_kork"].id,
        title="Toyota Prius 2012",
        description="Clean hybrid car",
        price_amount="13500",
        currency="USD",
    )

    client = Client()
    # Location parent name ("Phnom Penh") finds listing inside Toul Kork district
    loc_resp = client.get("/api/v1/listings/?q=Phnom%20Penh")
    assert loc_resp.status_code == 200
    loc_data = loc_resp.json()
    assert loc_data["total_count"] >= 1
    assert str(listing.id) in [i["id"] for i in loc_data["items"]]

    # Suggest endpoint must resolve before /listings/{slug_or_id}
    sug_resp = client.get("/api/v1/listings/suggest?q=%E1%9E%96%E1%9F%92%E1%9E%9A%E1%9E%BB%E1%9E%9F")
    assert sug_resp.status_code == 200
    sug_data = sug_resp.json()
    assert "categories" in sug_data and "listings" in sug_data
    assert str(listing.id) in [i["id"] for i in sug_data["listings"]]

    # Invalid price filter param never crashes search
    bad_price_resp = client.get("/api/v1/listings/?min_price=notanumber")
    assert bad_price_resp.status_code == 200
