"""Safe media pipeline: magic-bytes, HEIC, decompression-bomb cap, EXIF strip, WebP, dHash."""

from __future__ import annotations

import hashlib
import io
import threading
from dataclasses import dataclass

from django.conf import settings
from PIL import Image, ImageOps

from apps.common.exceptions import ValidationDomainError

try:
    from pillow_heif import register_heif_opener

    register_heif_opener()
    HEIF_SUPPORTED = True
except Exception:
    HEIF_SUPPORTED = False

_PROCESSING_SEMAPHORE = threading.Semaphore(int(getattr(settings, "MEDIA_PROCESSING_CONCURRENCY", 4)))

_HEIF_BRANDS = {b"heic", b"heix", b"hevc", b"hevx", b"mif1", b"msf1", b"heif"}


@dataclass(frozen=True)
class ProcessedImage:
    display_bytes: bytes
    thumb_bytes: bytes
    sha256_hash: str
    dhash: str
    width: int
    height: int


def detect_allowed_image_format(data: bytes) -> str | None:
    """Validate true image format via magic bytes (never trust filename/Content-Type)."""
    if len(data) < 12:
        return None
    if data.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[4:8] == b"ftyp" and data[8:12] in _HEIF_BRANDS:
        return "heif" if HEIF_SUPPORTED else None
    return None


def compute_dhash(image: Image.Image, hash_size: int = 8) -> str:
    """Compute 64-bit perceptual difference hash (dHash) as a 16-char lowercase hex string."""
    gray = image.convert("L").resize((hash_size + 1, hash_size), Image.Resampling.LANCZOS)
    pixels = list(gray.tobytes())
    stride = hash_size + 1
    bits = 0
    for row in range(hash_size):
        row_start = row * stride
        for col in range(hash_size):
            bits = (bits << 1) | (1 if pixels[row_start + col] > pixels[row_start + col + 1] else 0)
    return f"{bits:016x}"


def dhash_hamming_distance(hash_a: str, hash_b: str) -> int:
    """O(1) Hamming distance between two 64-bit hex dHashes."""
    try:
        return (int(hash_a, 16) ^ int(hash_b, 16)).bit_count()
    except (TypeError, ValueError):
        return 64


def _strip_exif_via_pixel_copy(img: Image.Image) -> Image.Image:
    """Rebuild a clean Image from raw pixel bytes so zero EXIF/GPS/XMP metadata survives."""
    mode = "RGBA" if img.mode in ("RGBA", "LA") else "RGB"
    converted = img.convert(mode)
    clean = Image.frombytes(mode, converted.size, converted.tobytes())
    return clean


def _encode_webp(img: Image.Image, max_dim: int, quality: int) -> tuple[bytes, int, int]:
    copy = img.copy()
    copy.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    copy.save(buf, format="WEBP", quality=quality, method=4)
    return buf.getvalue(), copy.width, copy.height


def process_uploaded_image(raw_bytes: bytes) -> ProcessedImage:
    """Validate, sanitize, strip EXIF/GPS, compute hashes, and emit display/thumb WebP bytes."""
    max_bytes = int(getattr(settings, "MAX_UPLOAD_BYTES", 5 * 1024 * 1024))
    if not raw_bytes:
        raise ValidationDomainError("Empty image upload.", code="EMPTY_IMAGE")
    if len(raw_bytes) > max_bytes:
        raise ValidationDomainError("Image exceeds 5 MB maximum size.", code="IMAGE_TOO_LARGE")

    if detect_allowed_image_format(raw_bytes) is None:
        raise ValidationDomainError(
            "Unsupported or invalid image file. Allowed: JPEG, PNG, WebP, HEIC.",
            code="INVALID_IMAGE_FORMAT",
        )

    sha256_hash = hashlib.sha256(raw_bytes).hexdigest()
    max_dim = int(getattr(settings, "MAX_IMAGE_DIMENSION", 4096))

    with _PROCESSING_SEMAPHORE:
        try:
            with Image.open(io.BytesIO(raw_bytes)) as opened:
                w, h = opened.size
                if w <= 0 or h <= 0 or w > max_dim or h > max_dim or (w * h) > (max_dim * max_dim):
                    raise ValidationDomainError(
                        f"Image dimensions exceed {max_dim}x{max_dim} cap.",
                        code="IMAGE_TOO_LARGE",
                    )
                opened.load()
                oriented = ImageOps.exif_transpose(opened)
                clean = _strip_exif_via_pixel_copy(oriented)
        except ValidationDomainError:
            raise
        except Exception as exc:
            raise ValidationDomainError("Corrupted or unreadable image file.", code="INVALID_IMAGE_DATA") from exc

        dhash = compute_dhash(clean)
        display_bytes, out_w, out_h = _encode_webp(clean, max_dim=1280, quality=82)
        thumb_bytes, _, _ = _encode_webp(clean, max_dim=480, quality=76)

    return ProcessedImage(
        display_bytes=display_bytes,
        thumb_bytes=thumb_bytes,
        sha256_hash=sha256_hash,
        dhash=dhash,
        width=out_w,
        height=out_h,
    )
