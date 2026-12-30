---
description: Persistent engineering, security, database, algorithm, and OOP rules for the Mekong (មេគង្គ) C2C marketplace.
---

# Mekong (មេគង្គ) — Workspace Engineering Memory

Cambodia's trust-first, mobile-first C2C classifieds marketplace built as a **stateless modular monolith** targeting scale to millions of users with Phase 1 kept lean (no KHQR/Escrow, no in-app chat, no shipping carrier APIs yet).

## 1. Context Pointers

- `docs/REQUIREMENTS.md` (`v1.2.0-audited`) — Read before implementing or changing auth/sessions (incl. Telegram Login & account deletion), listing lifecycle/PATCH guards, categories/JSONB attributes, Cambodia locations, search/filtering/brand aliases, media upload/WebView UX, contact reveal/toggles, moderation/blocklist/admin alerts, bilingual KH/EN design tokens & legal pages, or `/api/v1/` contracts.
- `docs/ARCHITECTURE.md` (`v1.2.0-audited`) — Read before scaffolding modules, wiring infrastructure adapters (`Storage`, `Search`, `Email`, `Captcha`, `AdminAlert`), writing migrations/indexes/seeds, configuring Next.js BFF auth cookies, editing CI/deployment configs, or checking the Normalization/Database/Algorithms/OOP reference (Section 9).
- `docs/DESIGN_SYSTEM.md` (`v2.0.0-pure-emerald`) — Read before building or modifying frontend layouts, components, design tokens, Khmer typography, SVG icons, forms, or responsive/dark-mode styles.

## 2. Stack & Environment Parity

- **Backend:** `Django>=5.2.8,<5.3` (LTS, official Python 3.14 support; Python 3.11 backup via `py -3.11`) + `django-ninja` under `/api/v1/`.
- **Frontend:** Next.js (App Router, TypeScript) + Tailwind CSS + `shadcn/ui`, with Next.js BFF Auth Proxy at `src/app/api/auth/*`.
- **Local Dev vs CI:** Local machine has no Docker, PostgreSQL, or Redis. Keep `config/settings/dev.py` runnable natively via SQLite, `LocMemCache`, `LocalDiskStorageAdapter`, `DatabaseSearchAdapter`, `NoopCaptchaAdapter`, `ConsoleEmailAdapter`, and `ConsoleAlertAdapter`. Run `.github/workflows/ci.yml` against real PostgreSQL 16 + Redis 7.
- **ORM & Seed Guardrails:** Express `JSONField` lookups via standard Django ORM (keep raw SQL confined to `SearchAdapter`). Gate PostgreSQL-only `GinIndex` and partial indexes cleanly so SQLite migrations and tests pass. Keep `seed_reference` (prod-safe) separate from `seed_demo` (hard-blocked when `DEBUG=False`, `G-08`).

## 3. Normalization (Database & Text)

- Keep a `3NF/BCNF` relational core (`users`, `refresh_tokens`, `categories`, `locations`, `listings`, `listing_images`, `favorites`, `reports`, `blocked_identifiers`, `audit_logs`) paired with Pydantic-validated `JSONB` (`listings.attributes`) and server-computed columns (`price_normalized_usd`, `normalized_title`, `search_text`, batch-flushed `view_count`).
- Normalize all Khmer/user title, description, numeric, and search inputs with `normalize_khmer_text()`: Unicode `NFC`, fold Khmer digits `០-៩` (`U+17E0..U+17E9`) to `0-9`, strip `U+200B..U+200D` and `U+FEFF`, collapse whitespace. Enrich `search_text` with bilingual KH/EN brand aliases (`Prius <-> ព្រុស`, `Honda Dream <-> ហុងដា ដ្រីម`, `iPhone <-> អាយហ្វូន`).
- Canonicalize identifiers at input boundaries: phone -> E.164 (`+855...`, 8–9 digits after `+855`); Telegram -> strip `@`/`https://t.me/` and match `^[a-zA-Z][a-zA-Z0-9_]{4,31}$`; email -> trimmed lowercase.
- Compute `price_normalized_usd` server-side on save from the reference FX rate (`1 USD = 4,100 KHR`), enforce `KHR >= 1,000` when `price_type != 'free'` (`G-03`), and use `price_normalized_usd` for all price filtering, sorting, and cursor pagination.

## 4. Database & Concurrency

- Use native Python 3.14 `uuid.uuid7()` primary keys via abstract `UUIDv7TimestampedModel` (sequential B-Tree locality + non-enumerable Anti-IDOR IDs).
- Soft-delete listings via `SoftDeletableModel` and default `ActiveQuerySet` (`deleted_at__isnull=True`).
- Index cursor feeds on `(status, published_at DESC, id DESC)` and price filters on `(status, category_id, location_id, price_normalized_usd, id DESC)` (PostgreSQL partial index `WHERE status = 'active' AND deleted_at IS NULL`).
- Wrap race-sensitive mutations (refresh-token rotation with `10s` leeway, daily posting quota check, report `>= 5` auto-hide) in `transaction.atomic()` with `select_for_update()`.

## 5. Required Algorithms & Complexity

- **Pagination:** Keyset/seek cursor `(sort_value, uuid7)` (`O(log N + K)`), clamped to `limit <= 40`, used on all public feeds and searches.
- **Image Dedupe:** 64-bit perceptual difference hash (`dhash`) + XOR Hamming distance (`O(1)` per pair) stored alongside `sha256_hash`.
- **Prohibited Keywords:** Pre-compiled prefix trie / alternation automaton (`O(L)`) over normalized text (online casino/gambling spam, weapons, drugs, fake IDs/bank accounts, adult content, wildlife).
- **Rate Limiting & Views:** Sliding-window rate limiter (`O(1)`). Keep listing `GET` pure read; count views via `POST /api/v1/listings/{id}/view` deduplicated per `(ip_hash, listing_id)` for `15 min` and batch-flush to DB.
- **Hierarchy Filtering:** Cached adjacency descendant map (`parent_id -> set[descendant_ids]`, `O(1)` lookup) for Categories and Cambodia 25 Provinces/Districts.

## 6. OOP & Modular Monolith Boundaries

- Modules: `apps/{common,accounts,listings,media,moderation,search}`. Mutate another module's data exclusively through that module's `services.py`.
- Layering: thin `api.py` routers (HTTP, auth, Pydantic) -> rich `services.py` domain services (`ListingLifecycleService` explicit state machine + automatic `AuditLogService` logging) -> `models.py`. Favor composition over deep inheritance.
- Define external seams via `typing.Protocol` / `ABC`: `StorageAdapter`, `SearchAdapter`, `EmailAdapter`, `CaptchaAdapter`, `AdminAlertAdapter` (`G-06`).
- Model domain primitives (`Money`, `KhmerPhoneE164`, `TelegramHandle`, `PaginationCursor`) as immutable value objects (`@dataclass(frozen=True)` or Pydantic v2 types).

## 7. Security, UX & Legal Baseline (`A-01`–`A-10`, `G-01`–`G-08`)

- **Auth & Revocation:** `Argon2id` password hashing; short-lived JWT access token (`token_version` verified via cache) + DB-backed `refresh_tokens` rotation (`10s` grace window; reuse outside window revokes `family_id`) delivered through Next.js BFF `HttpOnly; Secure; SameSite=Lax` cookies + client Refresh Singleton Lock. Support both verified Email and Phase 1 1-Tap Telegram Login (`HMAC-SHA256`, `auth_date <= 300s`, `G-05`), plus self-service `DELETE /api/v1/users/me` PII anonymization (`G-08`).
- **Verification, Contact & Blocklist:** Require verified identity (`email_verified_at` or `telegram_id`), accepted ToS, and at least one non-null enabled contact toggle (`allow_phone` / `allow_telegram`, `G-01`) before publishing active listings; enforce `blocked_identifiers` on registration, profile edits, and listing publish/edit.
- **Anti-Bait-and-Switch (`G-02`):** Run full `normalize_khmer_text()`, keyword trie, price validation, contact check, and `dhash` check on `PATCH`; lock top-level `category_id` after `published_at`; audit-log active title edits or price changes `> 50%`.
- **Staged Media Pipeline:** `POST /api/v1/media/upload` creates staged images owned by `uploader_id` (purged after 24h by `cleanup_orphan_media`). Enforce upload concurrency semaphore, magic-byte check, HEIC support, `4096x4096` decompression-bomb cap, full EXIF/GPS strip, Pillow WebP re-encode (`display` + `thumb`), random UUID storage keys, and strict ownership check when attaching `image_ids`.
- **Contact Privacy, Proxy IP & Alerts:** Mask phone/Telegram on public `GET` endpoints; reveal only via rate-limited `POST /api/v1/listings/{id}/reveal-contact`. Read `CF-Connecting-IP` / `X-Forwarded-For` only when `REMOTE_ADDR` matches `TRUSTED_PROXY_CIDRS`. Keep `audit_logs` append-only and trigger non-blocking ops alerts via `AdminAlertAdapter` (`G-06`).
- **Canonical URLs, WebView & Design System:** Resolve `/l/[slug]-[short_code]` strictly by `short_code` with Unicode-safe slugs and `301` redirect to canonical URL. Keep file upload (`accept` MIME types), clipboard copy fallback, and Telegram/Phone deep links safe inside Telegram/Facebook In-App WebViews (`G-04`). Ship bilingual `/terms`, `/privacy`, `/safety` intermediary disclaimer pages (`G-08`). UI uses **Mekong Signature v2 — Pure Emerald (`v2.0.0-pure-emerald`, `river-teal`, USER-LOCKED — DO NOT CHANGE OR RE-INTRODUCE ORANGE)** in `frontend/src/styles/tokens.css` (WCAG AA `>= 4.5:1`, `31/31` Light/Dark parity):
  - **Neutral (75%):** `#F5F6F8` canvas / `#FFFFFF` cards / `#1F2937` Ink (Dark: `#0B1120` / `#111827` / `#F8FAFC`); header utility icons stay Neutral Ink while ONLY the `មេគង្គ` wordmark uses `.header-brand-text` Deep Mekong Emerald.
  - **Brand Primary (20%):** Deep Mekong Emerald `#065F46` (Hover `#044E3A`, Dark `#34D399`) for Logo, Search Button, `+ ដាក់លក់` CTA, Primary Links, Category Icons, Chips, and Chat bubbles. **Zero orange/amber CTAs.**
  - **Commerce & Alert (3%):** Crimson Red `#CC1D1D` (Dark `#F87171`) exclusively for Prices, `-X%` sale badges, `on_sale` chip, Unread badges, and Destructive actions.
  - **Prestige (2%):** Angkor Gold `#FCD34D` / `#D97706` (stroke `3.19:1` AA) exclusively for Logo wave, Rating stars (`.star-filled`), and Top Shop / prestige badges (`.gold-badge-surface`, `.gold-icon-accent`).
  - **Preserved Optional Alternates:** `data-theme="retail-giant"` and `data-theme="lazada"` remain in `frontend/src/styles/tokens.css` (keep `:root`/`.dark` before alternate `[data-theme=...]` blocks so CSS cascade never overrides alternates).
  - **Typography & Craft:** Khmer font **`Kantumruy Pro`** paired with **`Inter`**, body `15–16px` / `line-height: 1.7` (`G-07`), `lucide-react` SVG icons only (zero emoji icons), `>= 44×44px` touch targets with `>= 8px` gap, `shadcn/ui` compound components (`<Sheet>` for filter drawers), Next.js `<Image>` explicit dimensions/`fill` (`CLS < 0.1`), and `prefers-reduced-motion`.
