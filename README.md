# Mekong (មេគង្គ)

ទីផ្សារអនឡាញ C2C Classifieds Marketplace ទំនើបសម្រាប់ប្រជាជនកម្ពុជា — ផ្តោតលើ **ទំនុកចិត្ត សុវត្ថិភាព ល្បឿនលើទូរស័ព្ទ និងស្ថាបត្យកម្មងាយ Scale/Upgrade ដល់អ្នកប្រើរាប់លាននាក់**។

> **ស្ថានភាពគម្រោង:** `Phase 1 MVP — Complete (Preset 1 river-teal Default Locked)`  
> *(Spec `v1.2.0-audited` + Design System `v1.1.0-promax`: **Preset 1 `river-teal`** `#0F766E + #B45309` ជា Official Default; **Preset 2 `retail-giant`** រក្សាទុកក្នុង `tokens.css`)*

---

## ឯកសារគម្រោង (Documentation)

- [AGENTS.md](./AGENTS.md) — **Persistent Workspace Memory / Rules** *(Antigravity អានស្វ័យប្រវត្តិគ្រប់ Session)*៖ ច្បាប់ Normalization, `UUIDv7` Database, Algorithms, OOP, Security (`A-01`–`A-10`), Gap-Closure (`G-01`–`G-08`), និង Dev/CI Parity។
- [docs/REQUIREMENTS.md](./docs/REQUIREMENTS.md) — PRD / SRS (`v1.2.0-audited`): Vision, RBAC, Roadmap, `FR-01`–`FR-10`, Security Baseline (`SEC-01`–`SEC-09`), Data Model (`refresh_tokens`, `blocked_identifiers`, `price_normalized_usd`, `dhash`, `allow_phone`/`allow_telegram`), API Contract (incl. Telegram Login & Account Deletion), UI Sitemap & Legal pages, Pre-Build Sign-Off Checklist, និង Changelog (`A-01`–`A-10`, `G-01`–`G-08`)។
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — ស្ថាបត្យកម្មបច្ចេកទេស (`v1.2.0-audited`): Modular Monolith Blueprint, Next.js BFF Auth Proxy, Tech Stack (`Django>=5.2.8,<5.3`), Adapters (`Storage`, `Search`, `Captcha`, `Email`, `AdminAlert`), Design Tokens, Defense-in-Depth Flow, Zero-Downtime Playbook, និង Local Dev + PostgreSQL 16/Redis 7 CI Parity។
- [docs/DESIGN_SYSTEM.md](./docs/DESIGN_SYSTEM.md) — Master Design System (`v1.1.0-promax`): 2 Preserved `60-30-10` Presets switchable via `data-theme` (**Preset 1 `river-teal`**: `#0F766E` + `#B45309`, **Preset 2 `retail-giant`**: `#232F3E` + `#C8371D`/`#C2410C` + `#FF9900`, WCAG AA verified), Mekong SVG Logo marks, Three-Layer `tokens.css` (Light/Dark), Khmer Typography (`15–16px` / `LH 1.7`), `lucide-react` vector icons, និង `shadcn/ui` + Next.js component specs។
- [docs/DEPLOY_FREE_TIER.md](./docs/DEPLOY_FREE_TIER.md) — ការណែនាំ Deploy កម្រិតទី ១ (**`$0/ខែ` Staging/Pilot**): GitHub CI + Neon Postgres 16 + Upstash Redis 7 + Cloudflare R2/Turnstile + Render Free (`render.yaml`) + Vercel Hobby (`sin1`)។
- [docs/PHASE2_WAVE2A_SPEC.md](./docs/PHASE2_WAVE2A_SPEC.md) — Spec Phase 2 Wave 2A (`v2.0.0-wave2a`): PWA + Telegram Bot `$0` Phone Verify + Boost/Featured (KHQR Slip) + Saved Searches + Next.js `/admin` 4-Tab Dashboard + `$0` GitHub Actions Cron។

---

## ឈុតបច្ចេកវិទ្យាគោលដៅ (Target Tech Stack)

- **Backend:** `Django>=5.2.8,<5.3` (LTS, Python 3.14 supported) + `django-ninja` (Modular Monolith, `/api/v1/`)
- **Frontend:** Next.js (App Router + TypeScript + BFF `/api/auth/*`) + Tailwind CSS + shadcn/ui (Bilingual KH/EN, SSR SEO)
- **Database:** PostgreSQL 16+ (`JSONB`, `UUID`, `price_normalized_usd`, Cursor Pagination) — *SQLite fallback for quick local dev*
- **Cache / Rate Limit / Queue:** Redis 7+ — *LocMem fallback for local dev*
- **Media, Email & Edge Security:** Cloudflare (DDoS/WAF/CDN/Turnstile) + Cloudflare R2 (WebP, HEIC-ready, EXIF-stripped, `dHash`) + `EmailAdapter`
- **Search:** Pluggable `SearchAdapter` (ORM DB Phase 1 → Meilisearch Phase 2)

---

## ផែនទីរចនាសម្ព័ន្ធគម្រោង (Planned Structure)

```text
mekong/
├── AGENTS.md            # Always-on workspace engineering memory & rules
├── README.md
├── .github/workflows/   # Phase 1: CI Parity (PostgreSQL 16 + Redis 7)
├── docs/
│   ├── REQUIREMENTS.md  # v1.2.0-audited
│   ├── ARCHITECTURE.md  # v1.2.0-audited
│   └── DESIGN_SYSTEM.md # v1.1.0-promax (dual presets)
├── backend/             # Phase 1: Django 5.2.8+ LTS + Django Ninja
├── frontend/            # Phase 1: Next.js + TypeScript + Tailwind CSS
└── docker-compose.yml   # Phase 1: Optional containerized stack
```

---

## ការដំណើរការលើម៉ាស៊ីនផ្ទាល់ (Local Quickstart — No Docker Required)

> **1-Click Windows Scripts:** អ្នកអាចចុចពីរដង (double-click) នៅ Root folder ផ្ទាល់៖
> - [start-local.bat](./start-local.bat) — បើក Backend (`8000`) + Frontend (`3000`) ជា minimized windows (ការពារបើកស្ទួន, រង់ចាំរហូត server រួចរាល់ទើបបើក `http://localhost:3000`, Auto-close)
> - [stop-local.bat](./stop-local.bat) — បិទ Backend (`8000`) និង Frontend (`3000`) ព្រមទាំងផ្ទៀងផ្ទាត់ port រួចបិទផ្ទាំងស្វ័យប្រវត្តិ

ឬប្រើ **២ Terminals** ដាច់ដោយឡែក (Windows PowerShell)៖

### Terminal 1 — Backend (`Django 5.2 LTS` + `django-ninja`, SQLite)
```powershell
cd D:\Python\mekong\backend
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py seed_reference
.\.venv\Scripts\python.exe manage.py seed_demo
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```
- API Docs (OpenAPI): `http://127.0.0.1:8000/api/v1/docs`
- Health Check: `http://127.0.0.1:8000/api/v1/health/ready`
- Backend Tests: `.\.venv\Scripts\pytest.exe -v`

### Terminal 2 — Frontend (`Next.js App Router` + BFF Auth Proxy)
```powershell
cd D:\Python\mekong\frontend
npm install
npm run dev
```
- Web App: `http://localhost:3000`
- Typecheck & Production Build: `npm run typecheck; npm run build`

### Headless E2E Tests (Playwright)
```powershell
cd D:\Python\mekong\frontend
npm run test:e2e         # Headless Chromium (auto-starts/reuses Backend & Frontend)
npm run test:e2e:headed  # Watch the browser run live
npm run test:e2e:ui      # Interactive Playwright UI Mode
```

### គណនីសាកល្បង (Demo Accounts — Local Dev Only, blocked when `DEBUG=False`)
- **Super Admin (`http://127.0.0.1:8000/admin/`):** `admin@mekong-demo.local` / `AdminPass123!`
- **Demo Sellers:**
  - `sokha@mekong-demo.local` / `DemoPass123!`
  - `dara@mekong-demo.local` / `DemoPass123!`
  - `bopha@mekong-demo.local` / `DemoPass123!`

### ការប្តូរ Theme Preset (`data-theme`)
- លំនាំដើម (Official Phase 1 Default): `NEXT_PUBLIC_THEME=river-teal` (`#0F766E` Mekong Teal + `#B45309` Amber-700 CTAs)
- ជម្រើសបម្រុង (Preserved Alternate): `NEXT_PUBLIC_THEME=retail-giant` (`#232F3E` Deep Navy header + `#C8371D` Flame Red-Orange CTAs / `#C2410C` prices + `#FF9900` gold wave)

កំណត់ `NEXT_PUBLIC_THEME=retail-giant` ក្នុង `frontend/.env.local` ហើយ Restart `npm run dev` ដើម្បីសាកល្បង Preset 2 ភ្លាមៗ។
