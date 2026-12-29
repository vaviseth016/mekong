"""Trusted proxy IP extraction, IP hashing, and O(1) sliding-window rate limiter."""

from __future__ import annotations

import hashlib
import ipaddress
import time

from django.conf import settings
from django.core.cache import cache


def _parse_cidrs(cidrs: list[str]) -> list[ipaddress.IPv4Network | ipaddress.IPv6Network]:
    networks = []
    for raw in cidrs:
        try:
            networks.append(ipaddress.ip_network(raw, strict=False))
        except ValueError:
            continue
    return networks


def _is_trusted_proxy(remote_addr: str) -> bool:
    try:
        addr = ipaddress.ip_address(remote_addr)
    except ValueError:
        return False
    networks = _parse_cidrs(getattr(settings, "TRUSTED_PROXY_CIDRS", []))
    return any(addr in net for net in networks)


def get_trusted_client_ip(request) -> str:
    """Read CF-Connecting-IP / X-Forwarded-For ONLY when REMOTE_ADDR is in TRUSTED_PROXY_CIDRS (A-08)."""
    remote_addr = (request.META.get("REMOTE_ADDR") or "127.0.0.1").strip()
    if _is_trusted_proxy(remote_addr):
        cf_ip = (request.META.get("HTTP_CF_CONNECTING_IP") or "").strip()
        if cf_ip:
            try:
                ipaddress.ip_address(cf_ip)
                return cf_ip
            except ValueError:
                pass
        xff = (request.META.get("HTTP_X_FORWARDED_FOR") or "").strip()
        if xff:
            candidate = xff.split(",")[0].strip()
            try:
                ipaddress.ip_address(candidate)
                return candidate
            except ValueError:
                pass
    return remote_addr


def hash_ip(ip_address: str) -> str:
    """Return salted SHA-256 hex digest of an IP address so raw IPs are never persisted."""
    salt = str(getattr(settings, "IP_HASH_SALT", settings.SECRET_KEY))
    return hashlib.sha256(f"{salt}:{ip_address}".encode("utf-8")).hexdigest()


def hash_token(raw_token: str) -> str:
    """Return SHA-256 hex digest of an opaque token."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


class SlidingWindowRateLimiter:
    """O(1) two-bucket sliding-window rate limiter backed by Django cache (Redis or LocMem)."""

    @staticmethod
    def allow(key: str, limit: int, window_seconds: int) -> tuple[bool, int]:
        """Check and consume 1 request token. Returns (allowed, retry_after_seconds)."""
        now = time.time()
        window_idx = int(now // window_seconds)
        elapsed_ratio = (now % window_seconds) / float(window_seconds)

        curr_key = f"rl:{key}:{window_idx}"
        prev_key = f"rl:{key}:{window_idx - 1}"
        ttl = window_seconds * 2

        prev_count = int(cache.get(prev_key) or 0)
        curr_count = int(cache.get(curr_key) or 0)
        estimated = prev_count * (1.0 - elapsed_ratio) + curr_count

        if estimated >= limit:
            retry_after = max(1, int(window_seconds - (now % window_seconds)))
            return False, retry_after

        if cache.add(curr_key, 1, timeout=ttl):
            return True, 0
        try:
            cache.incr(curr_key)
        except ValueError:
            cache.set(curr_key, curr_count + 1, timeout=ttl)
        return True, 0

    @staticmethod
    def peek_blocked(key: str, limit: int, window_seconds: int) -> tuple[bool, int]:
        """Read-only check whether a failure counter has exceeded its limit."""
        now = time.time()
        window_idx = int(now // window_seconds)
        elapsed_ratio = (now % window_seconds) / float(window_seconds)
        prev_count = int(cache.get(f"rl:{key}:{window_idx - 1}") or 0)
        curr_count = int(cache.get(f"rl:{key}:{window_idx}") or 0)
        estimated = prev_count * (1.0 - elapsed_ratio) + curr_count
        if estimated >= limit:
            return True, max(1, int(window_seconds - (now % window_seconds)))
        return False, 0

    @staticmethod
    def reset(key: str, window_seconds: int) -> None:
        now = time.time()
        window_idx = int(now // window_seconds)
        cache.delete_many([f"rl:{key}:{window_idx}", f"rl:{key}:{window_idx - 1}"])
