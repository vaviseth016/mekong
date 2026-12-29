"""StorageAdapter Protocol with LocalDisk (dev) and Cloudflare R2 (prod) implementations."""

from __future__ import annotations

from pathlib import Path
from typing import Protocol

from django.conf import settings


class StorageAdapter(Protocol):
    def put(self, key: str, data: bytes, content_type: str = "image/webp") -> None: ...

    def delete(self, key: str) -> None: ...

    def get_public_url(self, key: str) -> str: ...


class LocalDiskStorageAdapter:
    """Development storage adapter writing to MEDIA_ROOT with safe path containment."""

    def __init__(self, root: Path | None = None, base_url: str | None = None) -> None:
        self.root = Path(root or settings.MEDIA_ROOT).resolve()
        self.base_url = (base_url or settings.MEDIA_URL).rstrip("/")

    def _safe_path(self, key: str) -> Path:
        clean_key = key.lstrip("/").replace("\\", "/")
        if ".." in clean_key.split("/"):
            raise ValueError("Invalid storage key.")
        target = (self.root / clean_key).resolve()
        if not str(target).startswith(str(self.root)):
            raise ValueError("Storage key escaped root directory.")
        return target

    def put(self, key: str, data: bytes, content_type: str = "image/webp") -> None:
        target = self._safe_path(key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)

    def delete(self, key: str) -> None:
        target = self._safe_path(key)
        if target.exists():
            target.unlink()

    def get_public_url(self, key: str) -> str:
        clean_key = key.lstrip("/")
        return f"{self.base_url}/{clean_key}"


class CloudflareR2StorageAdapter:
    """Production S3-compatible Cloudflare R2 storage adapter (zero egress)."""

    def __init__(self) -> None:
        import boto3

        endpoint = f"https://{settings.R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
        self.bucket = settings.R2_BUCKET_NAME
        self.public_base = settings.R2_PUBLIC_BASE_URL.rstrip("/")
        self.client = boto3.client(
            "s3",
            endpoint_url=endpoint,
            aws_access_key_id=settings.R2_ACCESS_KEY_ID,
            aws_secret_access_key=settings.R2_SECRET_ACCESS_KEY,
            region_name="auto",
        )

    def put(self, key: str, data: bytes, content_type: str = "image/webp") -> None:
        self.client.put_object(
            Bucket=self.bucket,
            Key=key.lstrip("/"),
            Body=data,
            ContentType=content_type,
            CacheControl="public, max-age=31536000, immutable",
        )

    def delete(self, key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=key.lstrip("/"))

    def get_public_url(self, key: str) -> str:
        clean_key = key.lstrip("/")
        if self.public_base:
            return f"{self.public_base}/{clean_key}"
        return clean_key


def get_storage_adapter() -> StorageAdapter:
    if getattr(settings, "STORAGE_BACKEND", "local") == "r2":
        return CloudflareR2StorageAdapter()
    return LocalDiskStorageAdapter()
