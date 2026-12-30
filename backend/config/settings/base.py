"""Shared base settings for Mekong (មេគង្គ) modular monolith."""

from __future__ import annotations

import os
from decimal import Decimal
from pathlib import Path
from urllib.parse import parse_qs, urlparse

BASE_DIR = Path(__file__).resolve().parent.parent.parent


def env_bool(name: str, default: bool = False) -> bool:
    raw = os.environ.get(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def env_list(name: str, default: list[str] | None = None) -> list[str]:
    raw = os.environ.get(name)
    if not raw:
        return list(default or [])
    return [item.strip() for item in raw.split(",") if item.strip()]


def parse_database_url(url: str) -> dict:
    parsed = urlparse(url)
    scheme = parsed.scheme.lower()
    if scheme in {"postgres", "postgresql"}:
        db_config: dict = {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": (parsed.path or "/").lstrip("/") or "mekong",
            "USER": parsed.username or "",
            "PASSWORD": parsed.password or "",
            "HOST": parsed.hostname or "localhost",
            "PORT": str(parsed.port or 5432),
            "CONN_MAX_AGE": int(os.environ.get("DB_CONN_MAX_AGE", "60")),
        }
        qs = parse_qs(parsed.query)
        options: dict = {}
        if "sslmode" in qs and qs["sslmode"]:
            options["sslmode"] = qs["sslmode"][0]
        if "channel_binding" in qs and qs["channel_binding"]:
            options["channel_binding"] = qs["channel_binding"][0]
        if options:
            db_config["OPTIONS"] = options
        return db_config
    if scheme == "sqlite":
        db_path = parsed.path or "/db.sqlite3"
        if db_path.startswith("//"):
            db_path = db_path[1:]
        return {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": db_path,
        }
    raise ValueError(f"Unsupported DATABASE_URL scheme: {scheme}")


SECRET_KEY = os.environ.get(
    "DJANGO_SECRET_KEY",
    "dev-only-insecure-secret-key-change-in-production-mekong-2026",
)
DEBUG = env_bool("DEBUG", default=False)
ALLOWED_HOSTS = env_list("ALLOWED_HOSTS", ["localhost", "127.0.0.1"])

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "corsheaders",
    "apps.common.apps.CommonConfig",
    "apps.accounts.apps.AccountsConfig",
    "apps.moderation.apps.ModerationConfig",
    "apps.media.apps.MediaConfig",
    "apps.listings.apps.ListingsConfig",
    "apps.search.apps.SearchConfig",
    "apps.promotions.apps.PromotionsConfig",
    "apps.chat.apps.ChatConfig",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "apps.common.middleware.SecurityHeadersMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

AUTH_USER_MODEL = "accounts.User"

PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
]

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 8}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Phnom_Penh"
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

STORAGES = {
    "default": {
        "BACKEND": "django.core.files.storage.FileSystemStorage",
    },
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedStaticFilesStorage",
    },
}

MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media_local"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# CORS
CORS_ALLOWED_ORIGINS = env_list(
    "CORS_ALLOWED_ORIGINS",
    ["http://localhost:3000", "http://127.0.0.1:3000"],
)
CORS_ALLOW_CREDENTIALS = True
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS", CORS_ALLOWED_ORIGINS)

# Security defaults
X_FRAME_OPTIONS = "DENY"
SECURE_CONTENT_TYPE_NOSNIFF = True
REFERRER_POLICY = "strict-origin-when-cross-origin"
DJANGO_ADMIN_PATH = os.environ.get("DJANGO_ADMIN_PATH", "admin/").lstrip("/")
if not DJANGO_ADMIN_PATH.endswith("/"):
    DJANGO_ADMIN_PATH += "/"

# Mekong domain config
FX_KHR_PER_USD = Decimal(os.environ.get("FX_KHR_PER_USD", "4100"))
LISTING_EXPIRE_DAYS = int(os.environ.get("LISTING_EXPIRE_DAYS", "30"))
REPORT_AUTO_HIDE_THRESHOLD = int(os.environ.get("REPORT_AUTO_HIDE_THRESHOLD", "5"))
MAX_IMAGES_PER_LISTING = 8
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
MAX_IMAGE_DIMENSION = 4096
MEDIA_PROCESSING_CONCURRENCY = int(os.environ.get("MEDIA_PROCESSING_CONCURRENCY", "4"))
VIEW_DEDUPE_TTL_SECONDS = 15 * 60
VIEW_AUTO_FLUSH_THRESHOLD = int(os.environ.get("VIEW_AUTO_FLUSH_THRESHOLD", "1"))
ORPHAN_MEDIA_MAX_AGE_HOURS = 24
NEW_USER_QUOTA_DAYS = 7
NEW_USER_DAILY_QUOTA = 3
REGULAR_USER_DAILY_QUOTA = 10
VERIFIED_PHONE_DAILY_QUOTA = 25
SAVED_SEARCH_LIMIT_MEMBER = 5
SAVED_SEARCH_LIMIT_VERIFIED = 15

# Auth / JWT / Cookie settings (A-01, G-05)
JWT_ALGORITHM = "HS256"
JWT_ACCESS_TTL_SECONDS = int(os.environ.get("JWT_ACCESS_TTL_SECONDS", "900"))
JWT_REFRESH_TTL_DAYS = int(os.environ.get("JWT_REFRESH_TTL_DAYS", "30"))
REFRESH_ROTATION_GRACE_SECONDS = int(os.environ.get("REFRESH_ROTATION_GRACE_SECONDS", "10"))
AUTH_ACCESS_COOKIE_NAME = "mekong_access"
AUTH_REFRESH_COOKIE_NAME = "mekong_refresh"
AUTH_COOKIE_SECURE = env_bool("AUTH_COOKIE_SECURE", default=True)
AUTH_COOKIE_SAMESITE = os.environ.get("AUTH_COOKIE_SAMESITE", "Lax")

# Trusted proxies for CF-Connecting-IP / X-Forwarded-For (A-08)
TRUSTED_PROXY_CIDRS = env_list("TRUSTED_PROXY_CIDRS", ["127.0.0.1/32", "::1/128"])
IP_HASH_SALT = os.environ.get("IP_HASH_SALT", SECRET_KEY)

# Pluggable Infrastructure Adapters
STORAGE_BACKEND = os.environ.get("STORAGE_BACKEND", "local").lower()
R2_ACCOUNT_ID = os.environ.get("R2_ACCOUNT_ID", "")
R2_ACCESS_KEY_ID = os.environ.get("R2_ACCESS_KEY_ID", "")
R2_SECRET_ACCESS_KEY = os.environ.get("R2_SECRET_ACCESS_KEY", "")
R2_BUCKET_NAME = os.environ.get("R2_BUCKET_NAME", "mekong-media")
R2_PUBLIC_BASE_URL = os.environ.get("R2_PUBLIC_BASE_URL", "").rstrip("/")

SEARCH_BACKEND = os.environ.get("SEARCH_BACKEND", "database").lower()
CAPTCHA_BACKEND = os.environ.get("CAPTCHA_BACKEND", "noop").lower()
TURNSTILE_SECRET_KEY = os.environ.get("TURNSTILE_SECRET_KEY", "")

EMAIL_ADAPTER_BACKEND = os.environ.get("EMAIL_BACKEND", "console").lower()
EMAIL_BACKEND = (
    "django.core.mail.backends.smtp.EmailBackend"
    if EMAIL_ADAPTER_BACKEND in {"smtp", "transactional"}
    else "django.core.mail.backends.console.EmailBackend"
)
EMAIL_HOST = os.environ.get("EMAIL_HOST", "")
EMAIL_PORT = int(os.environ.get("EMAIL_PORT", "587"))
EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "")
EMAIL_USE_TLS = env_bool("EMAIL_USE_TLS", default=True)
EMAIL_USE_SSL = env_bool("EMAIL_USE_SSL", default=False)
EMAIL_TIMEOUT = int(os.environ.get("EMAIL_TIMEOUT", "10"))
RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "")
DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", "no-reply@mekong.app")
FRONTEND_BASE_URL = os.environ.get("NEXT_PUBLIC_SITE_URL", "http://localhost:3000").rstrip("/")

ADMIN_ALERT_BACKEND = os.environ.get("ADMIN_ALERT_BACKEND", "console").lower()
TELEGRAM_BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "")
TELEGRAM_BOT_USERNAME = os.environ.get("TELEGRAM_BOT_USERNAME", "").lstrip("@")
TELEGRAM_WEBHOOK_SECRET = os.environ.get("TELEGRAM_WEBHOOK_SECRET", "")
ADMIN_TELEGRAM_CHAT_ID = os.environ.get("ADMIN_TELEGRAM_CHAT_ID", "")
TELEGRAM_AUTH_MAX_AGE_SECONDS = 300

# WebAuthn / Passkey (FIDO2) passwordless login settings
WEBAUTHN_RP_NAME = os.environ.get("WEBAUTHN_RP_NAME", "Mekong (មេគង្គ)")
WEBAUTHN_RP_ID = os.environ.get("WEBAUTHN_RP_ID", urlparse(FRONTEND_BASE_URL).hostname or "localhost")
WEBAUTHN_EXPECTED_ORIGINS = env_list(
    "WEBAUTHN_EXPECTED_ORIGINS",
    list(dict.fromkeys([FRONTEND_BASE_URL, *CORS_ALLOWED_ORIGINS])),
)
WEBAUTHN_CHALLENGE_TTL_SECONDS = 300

# Wave 2A: Maintenance cron & KHQR Boost metadata
MAINTENANCE_CRON_SECRET = os.environ.get("MAINTENANCE_CRON_SECRET", "")
KHQR_MERCHANT_NAME = os.environ.get("KHQR_MERCHANT_NAME", "Mekong Marketplace")
KHQR_ACCOUNT_HINT = os.environ.get("KHQR_ACCOUNT_HINT", "ABA / Bakong KHQR")
KHQR_IMAGE_URL = os.environ.get("KHQR_IMAGE_URL", "")

# Security Headers Middleware Config
CONTENT_SECURITY_POLICY = os.environ.get(
    "CONTENT_SECURITY_POLICY",
    "default-src 'self'; img-src 'self' data: https:; frame-ancestors 'none'; base-uri 'self'",
)
PERMISSIONS_POLICY = "camera=(), microphone=(), geolocation=()"

# Logging (scrubbing sensitive data happens in callers / formatters)
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "simple": {"format": "[{levelname}] {name}: {message}", "style": "{"},
    },
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "simple"},
    },
    "root": {"handlers": ["console"], "level": "INFO"},
}
