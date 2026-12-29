"""Local development settings — runs natively without Docker, Postgres, or Redis."""

from __future__ import annotations

import os

from .base import *  # noqa: F403,F401
from .base import BASE_DIR, parse_database_url

DEBUG = True
ALLOWED_HOSTS = ["localhost", "127.0.0.1", "testserver"]

_db_url = os.environ.get("DATABASE_URL", "")
if _db_url:
    DATABASES = {"default": parse_database_url(_db_url)}
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }

_redis_url = os.environ.get("REDIS_URL", "")
if _redis_url:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.redis.RedisCache",
            "LOCATION": _redis_url,
        }
    }
else:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "mekong-dev-cache",
        }
    }

AUTH_COOKIE_SECURE = False
STORAGE_BACKEND = os.environ.get("STORAGE_BACKEND", "local").lower()
CAPTCHA_BACKEND = os.environ.get("CAPTCHA_BACKEND", "noop").lower()
EMAIL_ADAPTER_BACKEND = os.environ.get("EMAIL_BACKEND", "console").lower()
ADMIN_ALERT_BACKEND = os.environ.get("ADMIN_ALERT_BACKEND", "console").lower()
EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
