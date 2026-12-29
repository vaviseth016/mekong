"""Shared pytest fixtures for Mekong backend test suite."""

from __future__ import annotations

import io
from decimal import Decimal

import pytest
from django.core.cache import cache
from django.core.management import call_command
from django.utils import timezone
from PIL import Image

from apps.accounts.models import User
from apps.accounts.services import AuthService
from apps.listings.models import Category, Location


@pytest.fixture(autouse=True)
def _clear_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def ref_data(db):
    call_command("seed_reference")
    return {
        "phones": Category.objects.get(slug="smartphones"),
        "cars": Category.objects.get(slug="cars"),
        "vehicles_root": Category.objects.get(slug="vehicles"),
        "general": Category.objects.get(slug="general"),
        "pp": Location.objects.get(slug="phnom-penh"),
        "toul_kork": Location.objects.get(slug="pp-toul-kork"),
        "siem_reap": Location.objects.get(slug="siem-reap"),
    }


@pytest.fixture
def make_user(db):
    def _factory(
        email: str,
        *,
        password: str = "StrongPass123!",
        display_name: str = "Test User",
        verified: bool = True,
        phone: str | None = "+85512345678",
        telegram: str | None = "test_seller",
        role: str = User.Role.MEMBER,
        days_old: int = 30,
    ) -> User:
        now = timezone.now()
        user = User.objects.create_user(
            email=email,
            password=password,
            display_name=display_name,
            phone_e164=phone,
            telegram_username=telegram,
            role=role,
            email_verified_at=now if verified else None,
            is_verified_contact=verified,
            tos_accepted_at=now,
        )
        User.objects.filter(id=user.id).update(created_at=now - timezone.timedelta(days=days_old))
        user.refresh_from_db()
        return user

    return _factory


@pytest.fixture
def auth_headers():
    def _headers(user: User) -> dict[str, str]:
        session = AuthService.issue_session(user)
        return {"HTTP_AUTHORIZATION": f"Bearer {session['access_token']}"}

    return _headers


@pytest.fixture
def make_test_image_bytes():
    def _make(size=(400, 400), color=(20, 120, 110), fmt="JPEG", with_gps=False) -> bytes:
        img = Image.new("RGB", size, color)
        # Add structured horizontal gradient so dHash is non-trivial
        px = img.load()
        for y in range(size[1]):
            for x in range(size[0]):
                px[x, y] = (
                    (color[0] + (x * 120 // max(1, size[0]))) % 256,
                    (color[1] + (y * 80 // max(1, size[1]))) % 256,
                    (color[2] + ((x + y) * 60 // max(1, size[0] + size[1]))) % 256,
                )
        buf = io.BytesIO()
        kwargs: dict = {"format": fmt}
        if with_gps and fmt == "JPEG":
            exif = Image.Exif()
            exif[0x010F] = "TestCam"
            exif[0x0110] = "ModelX"
            exif[0x8825] = {
                1: "N",
                2: (11.0, 33.0, 0.0),
                3: "E",
                4: (104.0, 55.0, 0.0),
            }
            kwargs["exif"] = exif.tobytes()
        img.save(buf, **kwargs)
        return buf.getvalue()

    return _make
