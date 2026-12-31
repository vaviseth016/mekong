"""Backend tests for Phase 2B Chat MVP: rooms, delta polling, unread, Anti-IDOR, keyword trie, block/report."""

from __future__ import annotations

import json

import pytest
from django.test import Client

from apps.accounts.services import AuthService
from apps.chat.models import Conversation
from apps.listings.services import ListingLifecycleService


def _login_headers(user) -> dict[str, str]:
    session = AuthService.issue_session(user)
    return {"HTTP_AUTHORIZATION": f"Bearer {session['access_token']}"}


@pytest.mark.django_db
def test_chat_mvp_lifecycle_unread_delta_and_anti_idor(make_user, ref_data):
    seller = make_user("chat_seller@example.com", phone="+85512000101")
    buyer = make_user("chat_buyer@example.com", phone="+85512000102")
    stranger = make_user("chat_stranger@example.com", phone="+85512000103")

    listing = ListingLifecycleService.create_listing(
        seller=seller,
        category_id=ref_data["cars"].id,
        location_id=ref_data["pp"].id,
        title="Toyota Prius 2012",
        description="Clean car",
        price_amount="12500",
        currency="USD",
        publish=True,
    )

    client = Client()
    seller_hdr = _login_headers(seller)
    buyer_hdr = _login_headers(buyer)
    stranger_hdr = _login_headers(stranger)

    # Seller cannot start chat on own listing
    self_res = client.post(
        "/api/v1/chat/conversations",
        data=json.dumps({"listing_id": str(listing.id)}),
        content_type="application/json",
        **seller_hdr,
    )
    assert self_res.status_code == 400
    assert self_res.json()["error"]["code"] == "CANNOT_CHAT_SELF"

    # Buyer starts conversation (201), calling again returns existing room (200)
    c1 = client.post(
        "/api/v1/chat/conversations",
        data=json.dumps({"listing_id": str(listing.id), "initial_message": "  សួស្តី\u200b តម្លៃប៉ុន្មាន?  "}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert c1.status_code == 201
    conv_id = c1.json()["id"]
    assert Conversation.objects.count() == 1

    c2 = client.post(
        "/api/v1/chat/conversations",
        data=json.dumps({"listing_id": str(listing.id)}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert c2.status_code == 200
    assert c2.json()["id"] == conv_id

    # Seller sees unread_count == 1, buyer sees 0
    assert client.get("/api/v1/chat/unread-count", **seller_hdr).json()["unread_count"] == 1
    assert client.get("/api/v1/chat/unread-count", **buyer_hdr).json()["unread_count"] == 0

    # Stranger cannot read or send messages (Anti-IDOR -> 404)
    assert (
        client.get(f"/api/v1/chat/conversations/{conv_id}/messages", **stranger_hdr).status_code == 404
    )
    assert (
        client.post(
            f"/api/v1/chat/conversations/{conv_id}/messages",
            data=json.dumps({"body": "Sneaky message"}),
            content_type="application/json",
            **stranger_hdr,
        ).status_code
        == 404
    )

    # Initial message fetch returns normalized Khmer text
    msgs1 = client.get(f"/api/v1/chat/conversations/{conv_id}/messages", **seller_hdr)
    assert msgs1.status_code == 200
    first_msg = msgs1.json()["items"][0]
    assert first_msg["body"] == "សួស្តី តម្លៃប៉ុន្មាន?"

    # Seller marks read -> unread clears
    read_res = client.post(f"/api/v1/chat/conversations/{conv_id}/read", **seller_hdr)
    assert read_res.status_code == 200
    assert read_res.json()["unread_count"] == 0

    # Seller replies -> buyer delta poll using after_id receives only the reply
    reply = client.post(
        f"/api/v1/chat/conversations/{conv_id}/messages",
        data=json.dumps({"body": "តម្លៃ $12,000 ចរចាបានបាទ!"}),
        content_type="application/json",
        **seller_hdr,
    )
    assert reply.status_code == 201

    delta = client.get(
        f"/api/v1/chat/conversations/{conv_id}/messages?after_id={first_msg['id']}",
        **buyer_hdr,
    )
    assert delta.status_code == 200
    assert len(delta.json()["items"]) == 1
    assert delta.json()["items"][0]["id"] == reply.json()["id"]
    assert client.get("/api/v1/chat/unread-count", **buyer_hdr).json()["unread_count"] == 1

    # Block prevents sending; only blocker can unblock
    blk = client.post(f"/api/v1/chat/conversations/{conv_id}/block", **seller_hdr)
    assert blk.status_code == 200
    assert blk.json()["status"] == "blocked"
    assert blk.json()["blocked_by_me"] is True

    blocked_send = client.post(
        f"/api/v1/chat/conversations/{conv_id}/messages",
        data=json.dumps({"body": "Hello after block"}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert blocked_send.status_code == 403
    assert blocked_send.json()["error"]["code"] == "CONVERSATION_BLOCKED"

    bad_unblock = client.post(f"/api/v1/chat/conversations/{conv_id}/unblock", **buyer_hdr)
    assert bad_unblock.status_code == 403
    assert bad_unblock.json()["error"]["code"] == "NOT_BLOCKER"

    good_unblock = client.post(f"/api/v1/chat/conversations/{conv_id}/unblock", **seller_hdr)
    assert good_unblock.status_code == 200
    assert good_unblock.json()["status"] == "active"

    # Prohibited keyword blocked by trie
    bad_kw = client.post(
        f"/api/v1/chat/conversations/{conv_id}/messages",
        data=json.dumps({"body": "join online casino promo now"}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert bad_kw.status_code == 400
    assert bad_kw.json()["error"]["code"] == "PROHIBITED_CONTENT"

    # Report records audit log + listing report
    rep = client.post(
        f"/api/v1/chat/conversations/{conv_id}/report",
        data=json.dumps({"reason": "scam", "details": "Asked for deposit before meetup"}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert rep.status_code == 200
    assert rep.json()["reported"] is True


@pytest.mark.django_db
def test_chat_deleted_counterparty_safe(make_user, ref_data):
    seller = make_user("del_seller@example.com", phone="+85512000201")
    buyer = make_user("del_buyer@example.com", phone="+85512000202")
    listing = ListingLifecycleService.create_listing(
        seller=seller,
        category_id=ref_data["general"].id,
        location_id=ref_data["pp"].id,
        title="Used Desk Lamp",
        description="Good lamp",
        price_amount="15",
        currency="USD",
        publish=True,
    )

    client = Client()
    buyer_hdr = _login_headers(buyer)
    seller_hdr = _login_headers(seller)

    conv = client.post(
        "/api/v1/chat/conversations",
        data=json.dumps({"listing_id": str(listing.id), "initial_message": "Hi, still available?"}),
        content_type="application/json",
        **buyer_hdr,
    ).json()

    AuthService.delete_own_account(user=seller, confirmation="DELETE")

    inbox = client.get("/api/v1/chat/conversations", **buyer_hdr)
    assert inbox.status_code == 200
    item = inbox.json()["items"][0]
    assert item["counterparty"]["display_name"] == "Deleted User"
    assert item["counterparty"]["is_active"] is False

    # Cannot send new messages to deleted counterparty
    res = client.post(
        f"/api/v1/chat/conversations/{conv['id']}/messages",
        data=json.dumps({"body": "Are you there?"}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "COUNTERPARTY_INACTIVE"


@pytest.mark.django_db
def test_chat_voice_message_validation_upload_and_anti_idor(make_user, ref_data):
    from django.core.files.uploadedfile import SimpleUploadedFile

    seller = make_user("voice_seller@example.com", phone="+85512000301")
    seller.username = "voiceshop"
    seller.save(update_fields=["username"])
    buyer = make_user("voice_buyer@example.com", phone="+85512000302")
    stranger = make_user("voice_stranger@example.com", phone="+85512000303")

    listing = ListingLifecycleService.create_listing(
        seller=seller,
        category_id=ref_data["cars"].id,
        location_id=ref_data["pp"].id,
        title="Honda CR-V 2018",
        description="Good condition SUV",
        price_amount="18500",
        currency="USD",
        publish=True,
    )

    client = Client()
    seller_hdr = _login_headers(seller)
    buyer_hdr = _login_headers(buyer)
    stranger_hdr = _login_headers(stranger)

    conv_res = client.post(
        "/api/v1/chat/conversations",
        data=json.dumps({"listing_id": str(listing.id)}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert conv_res.status_code == 201
    conv = conv_res.json()
    conv_id = conv["id"]
    assert conv["counterparty"]["username"] == "voiceshop"

    valid_webm = b"\x1a\x45\xdf\xa3" + b"\x00" * 512
    valid_m4a = b"\x00\x00\x00\x18ftypM4A " + b"\x00" * 512

    # Reject invalid magic bytes
    bad_magic = client.post(
        f"/api/v1/chat/conversations/{conv_id}/audio?duration_sec=5",
        data={"file": SimpleUploadedFile("clip.webm", b"not-audio-bytes" * 40, content_type="audio/webm")},
        **buyer_hdr,
    )
    assert bad_magic.status_code == 400
    assert bad_magic.json()["error"]["code"] == "INVALID_AUDIO"

    # Reject oversized (>512KB)
    too_big = client.post(
        f"/api/v1/chat/conversations/{conv_id}/audio?duration_sec=10",
        data={"file": SimpleUploadedFile("big.webm", b"\x1a\x45\xdf\xa3" + b"\x00" * (512 * 1024 + 10), content_type="audio/webm")},
        **buyer_hdr,
    )
    assert too_big.status_code == 400
    assert too_big.json()["error"]["code"] == "AUDIO_TOO_LARGE"

    # Reject duration > 35s
    too_long = client.post(
        f"/api/v1/chat/conversations/{conv_id}/audio?duration_sec=45",
        data={"file": SimpleUploadedFile("long.webm", valid_webm, content_type="audio/webm")},
        **buyer_hdr,
    )
    assert too_long.status_code == 400
    assert too_long.json()["error"]["code"] == "AUDIO_TOO_LONG"

    # Anti-IDOR: stranger gets 404
    stranger_res = client.post(
        f"/api/v1/chat/conversations/{conv_id}/audio?duration_sec=5",
        data={"file": SimpleUploadedFile("clip.webm", valid_webm, content_type="audio/webm")},
        **stranger_hdr,
    )
    assert stranger_res.status_code == 404

    # Blocked conversation rejects voice upload
    client.post(f"/api/v1/chat/conversations/{conv_id}/block", **seller_hdr)
    blocked_res = client.post(
        f"/api/v1/chat/conversations/{conv_id}/audio?duration_sec=5",
        data={"file": SimpleUploadedFile("clip.webm", valid_webm, content_type="audio/webm")},
        **buyer_hdr,
    )
    assert blocked_res.status_code == 403
    assert blocked_res.json()["error"]["code"] == "CONVERSATION_BLOCKED"
    client.post(f"/api/v1/chat/conversations/{conv_id}/unblock", **seller_hdr)

    # Valid WebM upload succeeds
    ok_webm = client.post(
        f"/api/v1/chat/conversations/{conv_id}/audio?duration_sec=8",
        data={"file": SimpleUploadedFile("clip.webm", valid_webm, content_type="audio/webm")},
        **buyer_hdr,
    )
    assert ok_webm.status_code == 201
    msg = ok_webm.json()
    assert msg["message_type"] == "audio"
    assert msg["media_mime"] == "audio/webm"
    assert msg["media_duration_sec"] == 8
    assert msg["media_url"]

    inbox = client.get("/api/v1/chat/conversations", **seller_hdr).json()["items"][0]
    assert inbox["last_message_preview"] == "__voice__:8"
    assert inbox["unread_count"] == 1

    # Valid iOS MP4/M4A upload succeeds
    ok_m4a = client.post(
        f"/api/v1/chat/conversations/{conv_id}/audio?duration_sec=6",
        data={"file": SimpleUploadedFile("clip.m4a", valid_m4a, content_type="audio/mp4")},
        **seller_hdr,
    )
    assert ok_m4a.status_code == 201
    assert ok_m4a.json()["media_mime"] == "audio/mp4"
    assert ok_m4a.json()["media_duration_sec"] == 6


@pytest.mark.django_db
def test_chat_emoji_messages_reactions_and_delta_sync(make_user, ref_data):
    seller = make_user("emoji_seller@example.com", phone="+85512000401")
    buyer = make_user("emoji_buyer@example.com", phone="+85512000402")
    stranger = make_user("emoji_stranger@example.com", phone="+85512000403")

    listing = ListingLifecycleService.create_listing(
        seller=seller,
        category_id=ref_data["cars"].id,
        location_id=ref_data["pp"].id,
        title="Mazda 3 2020",
        description="Clean hatchback",
        price_amount="15900",
        currency="USD",
        publish=True,
    )

    client = Client()
    seller_hdr = _login_headers(seller)
    buyer_hdr = _login_headers(buyer)
    stranger_hdr = _login_headers(stranger)

    conv_res = client.post(
        "/api/v1/chat/conversations",
        data=json.dumps({"listing_id": str(listing.id)}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert conv_res.status_code == 201
    conv_id = conv_res.json()["id"]

    # Send emoji-containing Khmer message and emoji-only message
    m1_res = client.post(
        f"/api/v1/chat/conversations/{conv_id}/messages",
        data=json.dumps({"body": "សួស្តី 🙏 ឡានស្អាតណាស់ 🚗🔥"}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert m1_res.status_code == 201
    m1 = m1_res.json()
    assert m1["body"] == "សួស្តី 🙏 ឡានស្អាតណាស់ 🚗🔥"
    assert m1["reactions"] == []

    m2_res = client.post(
        f"/api/v1/chat/conversations/{conv_id}/messages",
        data=json.dumps({"body": "👍❤️"}),
        content_type="application/json",
        **seller_hdr,
    )
    assert m2_res.status_code == 201
    m2 = m2_res.json()
    assert m2["body"] == "👍❤️"
    assert m2["reactions"] == []

    # Buyer reacts with \u2764 (no VS16) -> normalized to ❤️
    r1 = client.post(
        f"/api/v1/chat/messages/{m1['id']}/react",
        data=json.dumps({"emoji": "\u2764"}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert r1.status_code == 200
    assert r1.json() == {
        "message_id": m1["id"],
        "reactions": [{"emoji": "❤️", "count": 1, "reacted_by_me": True}],
    }

    # Seller reacts with ❤️ -> count 2
    r2 = client.post(
        f"/api/v1/chat/messages/{m1['id']}/react",
        data=json.dumps({"emoji": "❤️"}),
        content_type="application/json",
        **seller_hdr,
    )
    assert r2.status_code == 200
    assert r2.json()["reactions"] == [
        {"emoji": "❤️", "count": 2, "reacted_by_me": True}
    ]

    # Seller switches reaction to 👍
    r3 = client.post(
        f"/api/v1/chat/messages/{m1['id']}/react",
        data=json.dumps({"emoji": "👍"}),
        content_type="application/json",
        **seller_hdr,
    )
    assert r3.status_code == 200
    assert r3.json()["reactions"] == [
        {"emoji": "❤️", "count": 1, "reacted_by_me": False},
        {"emoji": "👍", "count": 1, "reacted_by_me": True},
    ]

    # Seller toggles 👍 off
    r4 = client.post(
        f"/api/v1/chat/messages/{m1['id']}/react",
        data=json.dumps({"emoji": "👍"}),
        content_type="application/json",
        **seller_hdr,
    )
    assert r4.status_code == 200
    assert r4.json()["reactions"] == [
        {"emoji": "❤️", "count": 1, "reacted_by_me": False},
    ]

    # Invalid emoji rejected
    bad_emoji = client.post(
        f"/api/v1/chat/messages/{m1['id']}/react",
        data=json.dumps({"emoji": "💩"}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert bad_emoji.status_code == 400
    assert bad_emoji.json()["error"]["code"] == "INVALID_REACTION"

    bad_text = client.post(
        f"/api/v1/chat/messages/{m1['id']}/react",
        data=json.dumps({"emoji": "abc"}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert bad_text.status_code == 400
    assert bad_text.json()["error"]["code"] == "INVALID_REACTION"

    # Stranger cannot react (Anti-IDOR -> 404)
    stranger_react = client.post(
        f"/api/v1/chat/messages/{m1['id']}/react",
        data=json.dumps({"emoji": "❤️"}),
        content_type="application/json",
        **stranger_hdr,
    )
    assert stranger_react.status_code == 404
    assert stranger_react.json()["error"]["code"] == "MESSAGE_NOT_FOUND"

    # Blocked conversation rejects reaction
    client.post(f"/api/v1/chat/conversations/{conv_id}/block", **seller_hdr)
    blocked_react = client.post(
        f"/api/v1/chat/messages/{m1['id']}/react",
        data=json.dumps({"emoji": "🙏"}),
        content_type="application/json",
        **buyer_hdr,
    )
    assert blocked_react.status_code == 403
    assert blocked_react.json()["error"]["code"] == "CONVERSATION_BLOCKED"
    client.post(f"/api/v1/chat/conversations/{conv_id}/unblock", **seller_hdr)

    # Delta polling syncs reaction_updates via server_time / reactions_since
    initial_fetch = client.get(
        f"/api/v1/chat/conversations/{conv_id}/messages?limit=40",
        **buyer_hdr,
    )
    assert initial_fetch.status_code == 200
    initial_data = initial_fetch.json()
    sync_ts = initial_data["server_time"]
    latest_id = initial_data["items"][-1]["id"]

    # Seller adds 🙏 reaction to m1 after buyer's initial fetch
    r5 = client.post(
        f"/api/v1/chat/messages/{m1['id']}/react",
        data=json.dumps({"emoji": "🙏"}),
        content_type="application/json",
        **seller_hdr,
    )
    assert r5.status_code == 200

    from urllib.parse import quote

    delta = client.get(
        f"/api/v1/chat/conversations/{conv_id}/messages?after_id={latest_id}&reactions_since={quote(sync_ts)}",
        **buyer_hdr,
    )
    assert delta.status_code == 200
    delta_data = delta.json()
    assert delta_data["items"] == []
    assert len(delta_data["reaction_updates"]) == 1
    assert delta_data["reaction_updates"][0] == {
        "message_id": m1["id"],
        "reactions": [
            {"emoji": "❤️", "count": 1, "reacted_by_me": True},
            {"emoji": "🙏", "count": 1, "reacted_by_me": False},
        ],
    }
