"""Khmer Unicode, numeral folding, Unicode-safe slugs, and bilingual alias expansion."""

from __future__ import annotations

import re
import secrets
import unicodedata

# Khmer digits U+17E0..U+17E9 -> ASCII 0..9 (G-03)
_KHMER_DIGIT_TABLE = str.maketrans("០១២៣៤៥៦៧៨៩", "0123456789")

# Invisible zero-width characters commonly emitted differently across Khmer keyboards (A-05)
_INVISIBLE_CHARS_RE = re.compile(r"[\u200b\u200c\u200d\ufeff]")
_WHITESPACE_RE = re.compile(r"\s+")
# Keep letters/combining marks (Khmer vowels & coengs), digits, and hyphens for Unicode-safe slugs
_SLUG_STRIP_RE = re.compile(r"[^\w\u1780-\u17ff\s-]", flags=re.UNICODE)
_SHORT_CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"

# Bidirectional KH <-> EN brand & category aliases for search_text enrichment (G-03)
BILINGUAL_ALIAS_GROUPS: tuple[tuple[str, ...], ...] = (
    ("iphone", "អាយហ្វូន", "apple phone"),
    ("ipad", "អាយផែត"),
    ("macbook", "ម៉ាក់ប៊ុក", "apple laptop"),
    ("samsung", "សាមសុង", "galaxy"),
    ("prius", "ព្រុស", "toyota prius"),
    ("toyota", "តូយ៉ូតា", "តូយូតា"),
    ("camry", "កាមេរី"),
    ("corolla", "កូរ៉ូឡា"),
    ("highlander", "ហាយឡែនឌ័រ"),
    ("lexus", "ឡិចស៊ីស", "ឡិចសុីស"),
    ("honda dream", "ហុងដា ដ្រីម", "ដ្រីម", "អាគង់"),
    ("honda", "ហុងដា"),
    ("scoopy", "ស្គូពី"),
    ("pcx", "ភីស៊ីអិច"),
    ("moto", "motorcycle", "motorbike", "ម៉ូតូ"),
    ("car", "រថយន្ត", "ឡាន"),
    ("phone", "smartphone", "ទូរស័ព្ទ", "ទូរសព្ទ"),
    ("laptop", "computer", "កុំព្យូទ័រ", "ឡេបថប"),
    ("condo", "ខុនដូ", "apartment"),
    ("house", "villa", "ផ្ទះ", "វីឡា"),
    ("land", "ដី"),
    ("rent", "ជួល"),
    ("sale", "លក់"),
    ("aircon", "air conditioner", "ac", "ម៉ាស៊ីនត្រជាក់"),
    ("table", "desk", "តុ", "តុធ្វើការ"),
    ("shoes", "sneakers", "ស្បែកជើង"),
    ("furniture", "គ្រឿងសង្ហារិម"),
    ("appliance", "appliances", "ឧបករណ៍ប្រើប្រាស់"),
    ("food", "drink", "beverage", "beverages", "អាហារ", "ភេសជ្ជៈ"),
    ("beauty", "skincare", "makeup", "perfume", "សម្រស់", "គ្រឿងសម្អាង", "ទឹកអប់"),
    ("baby", "kids", "toy", "toys", "ទារក", "កុមារ", "ប្រដាប់ក្មេងលេង"),
    ("pet", "pets", "dog", "cat", "សត្វចិញ្ចឹម", "ឆ្កែ", "ឆ្មា"),
    ("sport", "sports", "gym", "កីឡា"),
)


def fold_khmer_digits(text: str) -> str:
    """Convert Khmer digits (០-៩) to ASCII digits (0-9)."""
    return text.translate(_KHMER_DIGIT_TABLE)


def normalize_khmer_text(text: str | None) -> str:
    """Normalize Khmer and Latin text per A-05 & G-03.

    1. Unicode NFC normalization
    2. Fold Khmer digits ០-៩ -> 0-9
    3. Strip U+200B..U+200D and U+FEFF
    4. Collapse consecutive whitespace and strip ends
    """
    if not text:
        return ""
    value = unicodedata.normalize("NFC", text)
    value = fold_khmer_digits(value)
    value = _INVISIBLE_CHARS_RE.sub("", value)
    value = _WHITESPACE_RE.sub(" ", value)
    return value.strip()


def expand_bilingual_aliases(normalized_text: str) -> str:
    """Return additional KH/EN alias tokens matched in normalized_text (G-03)."""
    lowered = normalize_khmer_text(normalized_text).lower()
    if not lowered:
        return ""
    extras: set[str] = set()
    for group in BILINGUAL_ALIAS_GROUPS:
        if any(term in lowered for term in group):
            for term in group:
                if term not in lowered:
                    extras.add(term)
    return " ".join(sorted(extras))


def build_search_text(
    title: str,
    description: str,
    attributes: dict | None = None,
    extra_terms: list[str] | tuple[str, ...] | None = None,
) -> str:
    """Construct normalized search_text enriched with bilingual aliases and hierarchy terms."""
    parts = [normalize_khmer_text(title), normalize_khmer_text(description)]
    if attributes:
        for val in attributes.values():
            if isinstance(val, (str, int, float)) and not isinstance(val, bool):
                parts.append(normalize_khmer_text(str(val)))
    if extra_terms:
        for term in extra_terms:
            if term:
                parts.append(normalize_khmer_text(str(term)))
    combined = " ".join(p for p in parts if p)
    aliases = expand_bilingual_aliases(combined)
    return f"{combined} {aliases}".strip().lower()


def make_unicode_slug(title: str, max_length: int = 60) -> str:
    """Build a Unicode-safe URL slug preserving Khmer characters on clean word boundaries (A-05)."""
    normalized = normalize_khmer_text(title).lower()
    cleaned = _SLUG_STRIP_RE.sub(" ", normalized)
    slug = re.sub(r"[\s_-]+", "-", cleaned).strip("-")
    if not slug:
        return "item"
    if len(slug) > max_length:
        cut = slug.rfind("-", 0, max_length + 1)
        if cut >= max_length // 2:
            slug = slug[:cut]
        else:
            slug = slug[:max_length]
    slug = slug.rstrip("-\u17d2").strip("-")
    return slug or "item"


def generate_short_code(length: int = 8) -> str:
    """Generate an unambiguous lowercase alphanumeric short_code for canonical URLs."""
    return "".join(secrets.choice(_SHORT_CODE_ALPHABET) for _ in range(length))
