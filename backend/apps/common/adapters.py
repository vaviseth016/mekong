"""Ports & Adapters protocols for Captcha, Email, and Admin Alerts."""

from __future__ import annotations

import json
import logging
import urllib.parse
import urllib.request
from typing import Protocol

from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger(__name__)


class CaptchaAdapter(Protocol):
    def verify(self, token: str | None, client_ip: str) -> bool: ...


class EmailAdapter(Protocol):
    def send(self, to_email: str, subject: str, body: str) -> None: ...


class AdminAlertAdapter(Protocol):
    def notify(self, title: str, message: str, *, metadata: dict | None = None) -> None: ...


class NoopCaptchaAdapter:
    def verify(self, token: str | None, client_ip: str) -> bool:
        return True


class CloudflareTurnstileAdapter:
    VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

    def __init__(self, secret_key: str) -> None:
        self.secret_key = secret_key

    def verify(self, token: str | None, client_ip: str) -> bool:
        if not token or not self.secret_key:
            return False
        data = urllib.parse.urlencode(
            {"secret": self.secret_key, "response": token, "remoteip": client_ip}
        ).encode("utf-8")
        try:
            req = urllib.request.Request(self.VERIFY_URL, data=data, method="POST")
            with urllib.request.urlopen(req, timeout=5) as resp:
                result = json.loads(resp.read().decode("utf-8"))
                return bool(result.get("success"))
        except Exception as exc:
            logger.warning("Turnstile verification failed: %s", type(exc).__name__)
            return False


class ConsoleEmailAdapter:
    def send(self, to_email: str, subject: str, body: str) -> None:
        logger.info("[ConsoleEmailAdapter] to=%s subject=%s body=%s", to_email, subject, body)


class SmtpEmailAdapter:
    def send(self, to_email: str, subject: str, body: str) -> None:
        send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [to_email], fail_silently=False)


class ResendEmailAdapter:
    """Transactional email adapter via Resend HTTP API (stdlib urllib, zero extra deps)."""

    API_URL = "https://api.resend.com/emails"

    def __init__(self, api_key: str, from_email: str) -> None:
        self.api_key = api_key
        self.from_email = from_email

    def send(self, to_email: str, subject: str, body: str) -> None:
        if not self.api_key:
            raise RuntimeError("RESEND_API_KEY is not configured.")
        payload = json.dumps(
            {
                "from": self.from_email,
                "to": [to_email],
                "subject": subject,
                "text": body,
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            self.API_URL,
            data=payload,
            method="POST",
            headers={
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json",
            },
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            if resp.status >= 400:
                raise RuntimeError(f"Resend API failed with status {resp.status}")


class ConsoleAlertAdapter:
    def notify(self, title: str, message: str, *, metadata: dict | None = None) -> None:
        logger.warning("[AdminAlert] %s | %s | meta=%s", title, message, metadata or {})


class TelegramBotAlertAdapter:
    """Non-blocking solo-founder ops alert via Telegram Bot API (G-06)."""

    def __init__(self, bot_token: str, chat_id: str) -> None:
        self.bot_token = bot_token
        self.chat_id = chat_id

    def notify(self, title: str, message: str, *, metadata: dict | None = None) -> None:
        if not self.bot_token or not self.chat_id:
            logger.warning("[AdminAlert fallback] %s | %s", title, message)
            return
        text = f"[Mekong Alert] {title}\n{message}"
        if metadata:
            text += f"\n{json.dumps(metadata, ensure_ascii=False)}"
        url = f"https://api.telegram.org/bot{self.bot_token}/sendMessage"
        payload = urllib.parse.urlencode({"chat_id": self.chat_id, "text": text[:3900]}).encode("utf-8")
        try:
            req = urllib.request.Request(url, data=payload, method="POST")
            with urllib.request.urlopen(req, timeout=5):
                return
        except Exception as exc:
            logger.warning("Telegram alert delivery failed: %s", type(exc).__name__)


def get_captcha_adapter() -> CaptchaAdapter:
    if getattr(settings, "CAPTCHA_BACKEND", "noop") == "turnstile":
        return CloudflareTurnstileAdapter(getattr(settings, "TURNSTILE_SECRET_KEY", ""))
    return NoopCaptchaAdapter()


def get_email_adapter() -> EmailAdapter:
    backend = getattr(settings, "EMAIL_ADAPTER_BACKEND", "console")
    if backend == "resend":
        return ResendEmailAdapter(
            getattr(settings, "RESEND_API_KEY", ""),
            getattr(settings, "DEFAULT_FROM_EMAIL", "no-reply@mekong.app"),
        )
    if backend in {"smtp", "transactional"}:
        return SmtpEmailAdapter()
    return ConsoleEmailAdapter()


def get_admin_alert_adapter() -> AdminAlertAdapter:
    if getattr(settings, "ADMIN_ALERT_BACKEND", "console") == "telegram":
        return TelegramBotAlertAdapter(
            getattr(settings, "TELEGRAM_BOT_TOKEN", ""),
            getattr(settings, "ADMIN_TELEGRAM_CHAT_ID", ""),
        )
    return ConsoleAlertAdapter()
