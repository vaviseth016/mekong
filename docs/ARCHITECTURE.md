# Mekong (មេគង្គ) — ស្ថាបត្យកម្មបច្ចេកទេស និងផែនការ Scale (Technical Architecture)

> **កំណែឯកសារ (Version):** `v1.2.0-audited`  
> **កាលបរិច្ឆេទ:** `2026-12-29`  
> **ស្ថានភាព:** Phase 0 — Audited & Hardened (`A-01`–`A-10` + `G-01`–`G-08` integrated)  
> **ឯកសារពាក់ព័ន្ធ:** [REQUIREMENTS.md](./REQUIREMENTS.md) | [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) | [README.md](../README.md)

---

## ១. ទស្សនវិជ្ជាស្ថាបត្យកម្ម (Architectural Philosophy)

**Mekong** ជ្រើសរើស **Modular Monolith + Stateless API-First Architecture** ដែលជាគំរូជោគជ័យរបស់ Marketplace លំដាប់ពិភពលោក (ដូចជា Carousell, Vinted, Mercari, និងប្រព័ន្ធ Django ធំៗដូច Instagram/Pinterest)៖

- **សាមញ្ញសម្រាប់ Starter:** កូដ Backend តែ 1 គម្រោង ងាយ Run, ងាយ Debug, ងាយ Deploy និងចំណាយតិចបំផុត។
- **ទ្រាំទ្រអ្នកប្រើរាប់លាននាក់:** Stateless API អាច Auto-scale ផ្ដេក (Horizontal Scaling) បានភ្លាមៗ ដោយមិនជាប់ Local Session ឬ Local Disk។
- **ងាយ Upgrade / ផ្ដាច់ជា Microservices:** ព្រំដែន Module ច្បាស់លាស់ (Strict Boundaries) — ពេល `search` ឬ `chat` ធំខ្លាំង អាចផ្ដាច់ចេញជា Service ដាច់ដោយឡែកដោយមិនប៉ះ `listings` ឬ `accounts`។

---

## ២. ដ្យាក្រាមស្ថាបត្យកម្មប្រព័ន្ធ (High-Level System Architecture)

```mermaid
flowchart TD
    users["Users (Web / Mobile PWA / Future App)"] --> cf["Cloudflare Edge (DDoS / WAF / CDN / Turnstile)"]
    cf -->|"Static, SSR Pages & /api/auth/* BFF"| web["Next.js Frontend (App Router / TypeScript / BFF Proxy)"]
    cf -->|"Cached WebP Media"| r2["Cloudflare R2 (Zero-Egress Object Storage)"]
    cf -->|"REST /api/v1/ (Mobile / Direct)"| lb["Load Balancer / Reverse Proxy (Trusted CIDR)"]
    web -->|"Server-to-Server Auth & SSR /api/v1/"| lb
    lb --> api["Django 5.2.8+ LTS + Django Ninja (Stateless Modular Monolith)"]

    api --> pg["PostgreSQL (Source of Truth / JSONB / UUID / refresh_tokens)"]
    api --> redis["Redis (Cache / Rate Limit / View Buffer / Job Broker)"]
    api --> search["SearchAdapter (Phase 1: ORM DB -> Phase 2: Meilisearch)"]
    api --> storage["StorageAdapter (Dev: Local Disk -> Prod: Cloudflare R2)"]
    api --> email["EmailAdapter (Dev: Console -> Prod: Transactional SMTP/API)"]
    api --> alerts["AdminAlertAdapter (Dev: Console -> Prod: Telegram Bot Alert)"]
    redis --> worker["Background Workers (Phase 2: Celery / Async Tasks)"]
    worker --> pg
    worker --> r2
    worker --> search
```

### យុទ្ធសាស្ត្រ Auth Cookie & BFF (`A-01`)
- **បញ្ហាដែលដោះស្រាយ:** បើ Next.js (Vercel) និង Django (Railway/Fly) ស្ថិតលើ Domain ខុសគ្នា Cross-Origin `SameSite=Lax` cookies នឹងត្រូវ Block ហើយ Next.js SSR មិនអាចអាន Cookie បាន។
- **ដំណោះស្រាយស្តង់ដារ:**
  - ប្រើ **Next.js BFF Route Handlers (`/api/auth/*`)** ដើម្បី Forward `login / refresh / logout` Server-to-Server ទៅ Django ហើយកំណត់ `HttpOnly; Secure; SameSite=Lax` Cookie លើ Domain របស់ Next.js តែមួយ *(ឬ Host លើ Same-Root Subdomain `mekong.*` + `api.mekong.*`)*។
  - ប្រើ Server-side **`refresh_tokens`** table + **`users.token_version`** (Cached) ដើម្បី Revoke Session បានភ្លាមៗពេល Logout/Suspend/Password Reset ព្រមទាំង **`10-second` Rotation Grace Window** + Frontend **Refresh Singleton Lock** ការពារ Race-Condition Auto-Logout។

---

## ៣. ឈុតបច្ចេកវិទ្យា (Selected Tech Stack)

| ស្រទាប់ (Layer) | បច្ចេកវិទ្យា | ហេតុផលជ្រើសរើស |
|---|---|---|
| **Backend API** | **`Django>=5.2.8,<5.3` (LTS) + `django-ninja`** (Python) | Django 5.2.8+ LTS គាំទ្រ **Python 3.14 ជាផ្លូវការ** (`A-09`), បាន Security defaults, Admin Panel, ORM & Migrations បូក Pydantic/OpenAPI របស់ Django Ninja។ |
| **Frontend Web** | **Next.js (App Router + TypeScript) + Tailwind CSS + shadcn/ui** | SSR/ISR ខ្លាំងសម្រាប់ SEO ភាសាខ្មែរ, OpenGraph, និង BFF `/api/auth/*` Proxy។ |
| **Database** | **PostgreSQL 16+** (Prod/CI) / SQLite (Local Dev Fallback) | ACID ខ្លាំង, `JSONB` (Dynamic Attributes), Conditional `GIN` index (`A-09`), Read Replicas & Partitioning។ |
| **Cache & Rate Limit** | **Redis 7+** (Prod/CI) / LocMemCache (Local Dev Fallback) | Rate limiting, Cache (`categories`, `locations`, `token_version`), Buffered View Counter (`A-06`), Queue Broker។ |
| **Search Engine** | **SearchAdapter** (`ORM DB` -> `Meilisearch` Phase 2) | Upgrade ទៅ Typo-tolerant Khmer search ដោយប្តូរត្រឹម Adapter Config។ |
| **Media Storage** | **StorageAdapter** (`Local` -> `Cloudflare R2`) + **Pillow** (`+ optional pillow-heif`) | HEIC handling, Strip EXIF/GPS, Re-encode WebP, `sha256` + `dhash` (`A-07`), Zero Egress Fees លើ R2។ |
| **Email Service** | **EmailAdapter** (`Console` -> `Transactional API/SMTP`) | Email Verification & Forgot/Reset Password (`A-03`) ដោយមិនប៉ះ Business Logic។ |
| **Admin Alerts** | **AdminAlertAdapter** (`Console` -> `TelegramBotAlertAdapter`) | Solo-Founder instant ops alerts សម្រាប់ Report Auto-Hide (`>= 5`), Keyword Hold, & Security spikes (`G-06`)។ |
| **Edge Security** | **Cloudflare (DNS / DDoS / WAF / Turnstile)** | ការពារ DDoS & AI/Bot Scraping ពីស្រទាប់ក្រៅបំផុត។ |
| **CI Parity** | **GitHub Actions (`PostgreSQL 16` + `Redis 7`)** (`A-09`) | តេស្តស្វ័យប្រវត្តិលើ Real Postgres/Redis រាល់ពេល Push ទោះ Local Dev ប្រើ SQLite ក៏ដោយ។ |
| **Background Jobs** | Management Commands / Cron (Phase 1) -> **Celery** (Phase 2) | Auto-expire listings, `cleanup_orphan_media` (`A-04`), view-count batch flush (`A-06`), notifications។ |

---

## ៤. រចនាសម្ព័ន្ធគម្រោង Modular Monolith (Planned Repository Layout)

```text
mekong/
├── AGENTS.md                    # Always-on workspace engineering memory & rules
├── README.md
├── .github/
│   └── workflows/
│       └── ci.yml               # Automated tests on Real PostgreSQL 16 + Redis 7 (A-09)
├── docs/
│   ├── REQUIREMENTS.md          # PRD / SRS v1.2.0-audited
│   ├── ARCHITECTURE.md          # ឯកសារនេះ v1.2.0-audited
│   └── DESIGN_SYSTEM.md         # Master Design System v1.0.0-promax
├── backend/                     # Django>=5.2.8,<5.3 LTS + Django Ninja
│   ├── config/
│   │   ├── settings/
│   │   │   ├── base.py          # Shared settings, TRUSTED_PROXY_CIDRS, FX reference rate
│   │   │   ├── dev.py           # Local dev (SQLite/Postgres, LocMem/Redis, Local media, Console email/alert)
│   │   │   └── prod.py          # Hardened prod (Strict CORS/CSP/HSTS, R2, Redis, Postgres, Email API, TG Alert)
│   │   ├── api.py               # Root NinjaAPI (/api/v1/) + Global Exception Handlers
│   │   └── urls.py
│   ├── apps/
│   │   ├── common/              # UUID base model, normalize_khmer_text(), cursor, trusted IP, feature flags, seed_reference/seed_demo
│   │   ├── accounts/            # Users, Telegram HMAC-SHA256 login (G-05), refresh_tokens, token_version, verify/reset/delete (G-08)
│   │   ├── listings/            # Categories, Locations, Listings (price_normalized_usd, allow_phone/telegram), PATCH checks (G-02)
│   │   ├── media/               # Staged upload, HEIC, Magic bytes, Semaphore, EXIF strip, WebP, dHash, StorageAdapter
│   │   ├── moderation/          # Reports, Auto-hide, AdminAlertAdapter (G-06), blocked_identifiers, keyword filter, AuditLog
│   │   └── search/              # SearchAdapter interface (ORM DB adapter + Meilisearch ready)
│   └── tests/                   # Unit, API Contract, RBAC/IDOR, Security, Media, Multi-currency tests
├── frontend/                    # Next.js (App Router + TypeScript + Tailwind + shadcn/ui)
│   └── src/
│       ├── app/
│       │   └── api/auth/        # BFF Auth Proxy routes (login/telegram/refresh/logout) (A-01, G-05)
│       ├── styles/
│       │   └── tokens.css       # Three-layer design tokens (Primitive -> Semantic -> Component, G-07)
│       ├── components/          # Cards, Filters, Safety Banner, Share Card, Nav (WebView-safe, G-04)
│       ├── lib/api/             # Type-safe API client + Refresh Singleton Lock (A-01)
│       └── messages/            # i18n dictionaries (km.json, en.json)
└── docker-compose.yml           # Optional containerized stack (Postgres 16 + Redis 7 + Backend + Frontend)
```

### ច្បាប់ព្រំដែន Module តឹងរ៉ឹង (Strict Module Boundary Rules)
1. **No Cross-Module Direct Writes:** Module មួយមិនត្រូវ `create/update/delete` Table របស់ Module ផ្សេងដោយផ្ទាល់ឡើយ — ត្រូវហៅតាម `services.py` របស់ Module ម្ចាស់។
2. **Thin Routers, Rich Services:** `api.py` (Routes) ទទួល/ផ្ទៀងផ្ទាត់ Input (Pydantic) និង Auth ប៉ុណ្ណោះ; Business Logic ទាំងអស់ត្រូវនៅក្នុង `services.py`។
3. **Adapter Pattern សម្រាប់ Infrastructure:**
   - `StorageAdapter`: `LocalDiskStorageAdapter` (Dev) vs `CloudflareR2StorageAdapter` (Prod)។
   - `SearchAdapter`: `DatabaseSearchAdapter` (Phase 1) vs `MeilisearchAdapter` (Phase 2)។
   - `CaptchaAdapter`: `NoopCaptchaAdapter` (Dev) vs `CloudflareTurnstileAdapter` (Prod)។
   - `EmailAdapter`: `ConsoleEmailAdapter` (Dev) vs `TransactionalEmailAdapter` (Prod) (`A-03`)។
   - `AdminAlertAdapter`: `ConsoleAlertAdapter` (Dev) vs `TelegramBotAlertAdapter` (Prod) (`G-06`)។
4. **ORM Portability (`A-09`):** ប្រើ Standard Django ORM `JSONField` lookups សុទ្ធ; ហាមសរសេរ Raw SQL ជាប់ Database ណាមួយក្រៅពី `SearchAdapter`។ `GinIndex` ត្រូវដាក់លក្ខខណ្ឌ (`if connection.vendor == "postgresql"` ឬ Migration-gated) ដើម្បីកុំឱ្យ SQLite Local Dev គាំង។
5. **No Local State in Production:** មិនរក្សា Session, Uploaded Files ឬ Cache ក្នុង Local Container Memory/Disk ឡើយ។

---

## ៥. ស្រទាប់ការពារសុវត្ថិភាព (Defense-in-Depth Flow)

```mermaid
flowchart LR
    req["Incoming Request"] --> edge["1. Edge (Cloudflare DDoS / WAF / Turnstile)"]
    edge --> ip["2. Trusted Proxy IP & Rate Limit (Redis)"]
    ip --> auth["3. Auth & Revocation (token_version / refresh_tokens / IDOR)"]
    auth --> val["4. Validation (Khmer Norm / Keyword / Semaphore / dHash)"]
    val --> db["5. Data & Storage (ORM / Blocklist / UUID / R2)"]
    db --> audit["6. Audit & Monitoring (Immutable Log / Alerts)"]
```

- **Trusted Proxy IP (`A-08`):** Rate Limiter និង `view_count` dedupe អាន `CF-Connecting-IP` / `X-Forwarded-For` **តែនៅពេល `REMOTE_ADDR` ស្ថិតក្នុង `TRUSTED_PROXY_CIDRS` ប៉ុណ្ណោះ** ការពារ IP Spoofing។
- **Session Revocation (`A-01`):** Access Token check `token_version` ផ្ទៀងផ្ទាត់ជាមួយ Cache; Logout/Suspend/Reset ដាច់ភ្លាមៗ។
- **Upload CPU Protection (`A-07`):** Per-user rate limit + Server Concurrency Semaphore ការពារ CPU Exhaustion ពេលបម្លែងរូបភាព។
- **Hardened Django Admin:** នៅ Production ប្តូរ Admin Path ទៅ Environment-configured Secret Path និងការពារបន្ថែមដោយ Cloudflare Access ឬ IP Allowlist។

---

## ៦. វិធី Upgrade និង Deploy ដោយគ្មាន Downtime (Zero-Downtime Playbook)

1. **Expand-Contract Database Migrations:**
   - *Step 1 (Expand):* បន្ថែម Column/Table ថ្មីជា `NULL` / Default។
   - *Step 2 (Migrate/Backfill):* Deploy កូដថ្មីដែលសរសេរទាំងចាស់និងថ្មី រួច Backfill (ឧ. `price_normalized_usd`, `normalized_title`)។
   - *Step 3 (Contract):* Deploy កូដប្រើតែ Column ថ្មី រួចទើបលុប Column ចាស់នៅ Release បន្ទាប់។
2. **API Versioning & Contract Sync:**
   - រក្សា `/api/v1/` ឱ្យ Compatible; Breaking changes -> `/api/v2/`។
   - ផ្ទៀងផ្ទាត់ OpenAPI (`/api/v1/openapi.json`) ជាមួយ TypeScript client ក្នុង CI។
3. **Scheduled Maintenance Jobs (Phase 1 Cron -> Phase 2 Celery Beat):**
   - `expire_listings`: ប្តូរទំនិញផុត 30 ថ្ងៃទៅ `expired`។
   - `cleanup_orphan_media` (`A-04`): លុបរូប `staged` ចាស់លើស 24 ម៉ោង។
   - `flush_view_counts` (`A-06`): Flush buffered views ពី Redis ចូល PostgreSQL ជាដុំៗ។
   - **Data Seeding (`G-08`):** `seed_reference` (25 ខេត្ត/រាជធានី + 8 Categories, safe for Prod) បំបែកដាច់ពី `seed_demo` (demo KH/EN listings, **hard-blocked ពេល `DEBUG=False`**)។
4. **Feature Flags & Safe Rollback:** បិទ/បើកមុខងារថ្មីភ្លាមៗដោយមិនបាច់ Redeploy; Keep immutable container image tags។

---

## ៧. ការវិវត្តន៍ Infrastructure & ប៉ាន់ស្មានថ្លៃចំណាយ (Infrastructure Evolution)

| ដំណាក់កាល | អ្នកប្រើ (MAU) | Architecture Deployment | ប៉ាន់ស្មានថ្លៃ/ខែ |
|---|---|---|---|
| **Phase 1: Starter MVP** | `0 – 10,000` | Cloudflare Free + Vercel (Next.js, `sin1`) + 1× Backend Container (Railway/Fly/Render/VPS `sin`) + Managed PostgreSQL + Cloudflare R2 (Free 10GB) + Upstash Redis Free + Free-tier Transactional Email (Resend/Brevo) | **`$0 – $25`** |
| **Phase 2: Growth** | `10,000 – 100,000+` | Cloudflare Pro + Next.js + 2–3× Stateless Backend Instances + Managed Postgres (Primary + Pooler/PgBouncer) + Managed Redis + Meilisearch Instance + Celery Worker | **`$50 – $150`** |
| **Phase 3: Scale** | `1,000,000+` | Multi-zone Auto-scaled Containers (ECS/GKE/K8s) + Postgres Primary + Read Replicas + Partitioned Tables (`listings`, `audit_logs`) + Meilisearch Cluster + Separate Chat/Notification Service + R2 + CDN | **Scale តាមចំណូល** |

---

## ៨. ស្ថានភាពបរិស្ថាន Local Development & Parity (`A-09`)

ការត្រួតពិនិត្យបរិស្ថានម៉ាស៊ីនជាក់ស្តែង (`2026-12-29`)៖
- **Python:** `3.14.7` (Primary) + `3.11` (Backup via `py -3.11`)
- **Node.js / npm:** `v24.20.0` / `11.19.0` (មានស្រាប់)
- **Git:** `2.55.0.windows.5` (មានស្រាប់)
- **Docker / PostgreSQL (`psql`) / Redis (`redis-server`):** `មិនទាន់ដំឡើង (NOT_FOUND)`

> **យុទ្ធសាស្ត្រ Local Dev & CI Parity:**
> - **Dependency Pin:** ប្រើ **`Django>=5.2.8,<5.3`** (កំណែ LTS ដែលគាំទ្រ **Python 3.14** ជាផ្លូវការ) + `django-ninja` ជំនាន់ចុងក្រោយ។
> - **Local Dev Fallback:** `config/settings/dev.py` Run បានភ្លាមៗដោយ Native Python venv + Node.js (`SQLite`, `LocMemCache`, `LocalDiskStorageAdapter`, `DatabaseSearchAdapter`, `NoopCaptchaAdapter`, `ConsoleEmailAdapter`)។
> - **Production Parity Guarantee:** រក្សា GitHub Actions `.github/workflows/ci.yml` តេស្តលើ **Real PostgreSQL 16 + Redis 7** ដោយឥតគិតថ្លៃ រាល់ពេល Push និងរក្សា `docker-compose.yml` សម្រាប់ពេលដំឡើង Docker ថ្ងៃក្រោយ។

---

## ៩. ស្តង់ដារវិស្វកម្មកូដ — Normalization, Database (`UUIDv7`), Algorithms & OOP

*(សេចក្តីយោងលម្អិតនៃច្បាប់ដែលបានរក្សាទុកជាអចិន្ត្រៃយ៍ក្នុង [AGENTS.md](../AGENTS.md))*

### ៩.១ Normalization (Database & Text)
- **Relational `3NF/BCNF` Core:** រក្សាទិន្នន័យស្នូលគ្មានភាពស្ទួន (`users`, `refresh_tokens`, `categories`, `locations`, `listings`, `listing_images`, `favorites`, `reports`, `blocked_identifiers`, `audit_logs`) — មិនដាក់ព័ត៌មានអ្នកលក់/ខេត្តស្ទួន ឬ `image_1..image_8` ក្នុង `listings` ឡើយ។
- **Controlled `JSONB` & System-Computed Columns:** ទុក Dynamic Category Attributes ក្នុង `listings.attributes` (`JSONB` ផ្ទៀងផ្ទាត់ដោយ Pydantic) ចៀសវាង EAV `JOIN` ច្រើនតារាង; រក្សា Columns គណនាដោយ Server (`price_normalized_usd`, `normalized_title`, `search_text`, `view_count`)។
- **Khmer & Identifier Normalization:** ឆ្លងកាត់ `normalize_khmer_text()` (`NFC` + បម្លែងលេខខ្មែរ `០-៩ -> 0-9` + strip `U+200B..U+200D`, `U+FEFF` + collapse spaces, `G-03`), បន្ថែម Bilingual Brand Aliases (`Prius <-> ព្រុស`, `iPhone <-> អាយហ្វូន`) ក្នុង `search_text`, ទូរស័ព្ទ `E.164` (`+855...`), Telegram strict regex, និង Email lowercase។

### ៩.២ Database Engineering (`UUIDv7`, Indexes & Concurrency)
- **`UUIDv7` Primary Keys (`Python 3.14 stdlib uuid.uuid7()`):** 48-bit ដំបូងតម្រៀបតាមពេលវេលា (Insert ចូល B-Tree Index បន្តកន្ទុយគ្នាលឿន គ្មាន Index Fragmentation ដូច `UUIDv4`), ឯផ្នែកក្រោយចៃដន្យ (ការពារ Scraping/IDOR Enumeration ដូច `INT`)។
- **Indexing:** Composite B-Tree `(status, published_at DESC, id DESC)` និង `(status, category_id, location_id, price_normalized_usd, id DESC)`; PostgreSQL **Partial Index** (`WHERE status = 'active' AND deleted_at IS NULL`); Conditional **`GIN` Index** លើ `listings.attributes` (បើកលើ PostgreSQL, មិនគាំង SQLite)។
- **ACID Concurrency:** ប្រើ `transaction.atomic()` + `select_for_update()` សម្រាប់ Refresh Token Rotation (`10s` leeway), Daily Posting Quota Check, និង Report Auto-Hide (`>= 5`)។

### ៩.៣ Core Algorithms & Data Structures

| មុខងារ | Algorithm / Data Structure | Complexity | គោលបំណង |
|---|---|---|---|
| Public Feed / Search Pagination | Keyset / Seek Cursor `(sort_value, uuid7)` | `O(log N + K)` | ល្បឿនថេរទោះទិន្នន័យរាប់លាន Rows (ហាម `OFFSET`) |
| Duplicate / Scam Image Check | 64-bit `dHash` + XOR Hamming Distance | `O(1)` / pair | ចាប់រូបភាពបោកប្រាស់ ទោះ Crop ឬ Re-encode |
| Prohibited Keyword Filter | Compiled Prefix Trie / Alternation Automaton | `O(L)` | ស្កេនពាក្យហាមឃាត់ (Casino/Illegal) តែ 1 ជុំ |
| Rate Limit & View Dedupe | Sliding Window Counter + 15m TTL Set + Batch Flush | `O(1)` | ទប់ Burst Attack & លុបបំបាត់ DB Write លើ `GET` |
| Category / Location Subtree | Cached Adjacency Descendant Map (`parent_id -> set`) | `O(1)` lookup | ចម្រោះ Category/Province/District មិនបាច់ Recursive CTE |

### ៩.៤ OOP & Clean Architecture Standards (Pragmatic SOLID)
- **Ports & Adapters (`typing.Protocol` / `ABC` — SOLID `O` & `D`):** `StorageAdapter`, `SearchAdapter`, `EmailAdapter`, `CaptchaAdapter` — ប្តូរ Infrastructure ដោយមិនប៉ះ Core Business Logic។
- **Abstract Base Models & Composition:** `UUIDv7TimestampedModel` + `SoftDeletableModel` (`ActiveQuerySet`), ប្រើ Composition ក្នុង Service Layer ជំនួស Deep Inheritance។
- **Immutable Value Objects:** `@dataclass(frozen=True)` / Pydantic v2 សម្រាប់ `Money`, `KhmerPhoneE164`, `TelegramHandle`, `PaginationCursor`។
- **Domain Services & State Machine (`SOLID S`):** Thin `api.py` -> Rich `services.py` (`ListingLifecycleService` គ្រប់គ្រងការប្តូរ Status ទាំងអស់ + បាញ់ចូល `AuditLogService` ស្វ័យប្រវត្តិ) -> `models.py`។
