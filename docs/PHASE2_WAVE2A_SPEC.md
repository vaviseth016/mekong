# Mekong (មេគង្គ) — Phase 2 Wave 2A Specification

> **កំណែឯកសារ:** `v2.0.0-wave2a`  
> **កាលបរិច្ឆេទ:** `2026-12-29`  
> **ប្រភពសម្រេចចិត្ត:** `/grill-me` (8/8 Decisions Locked)  
> **ឯកសារពាក់ព័ន្ធ:** [REQUIREMENTS.md](./REQUIREMENTS.md) | [ARCHITECTURE.md](./ARCHITECTURE.md) | [DEPLOY_FREE_TIER.md](./DEPLOY_FREE_TIER.md)

---

## ១. វិសាលភាព Wave 2A (Approved Scope — 8/8 Decisions)

| # | វិស័យ | ការសម្រេចចិត្ត |
|---|---|---|
| 1 | **Phased Split** | Wave 2A = PWA + Telegram Bot (`$0` Phone Verify + Notifications) + Boost/Featured (KHQR Slip) + Saved Searches + Next.js `/admin` 4-Tab Dashboard + `$0` GitHub Actions Cron។ (Wave 2B = In-App Chat + Meilisearch + AI Moderation) |
| 2 | **Hosting Budget** | ដំណើរការបានលើ **`$0/month` Free Tier** (Vercel + Render Free + Neon + Upstash + R2) តាម Telegram Webhook + GitHub Actions Cron។ |
| 3 | **Boost Packages & Cap** | `top_bump` (`$0.50`, 1-time bump), `category_featured` (`$2.00`, 7 days), `home_featured` (`$5.00`, 7 days — capped **`<= 20%`** of Home organic feed). |
| 4 | **KHQR Slip Anti-Fraud** | Unique `reference_code` (`MK-XXXXXX`), private WebP slip storage, **`sha256` duplicate slip blocking**, Telegram admin alert, 1-click Approve/Reject in `/admin`, auto-revoke boost on scam hide/remove (no refund). |
| 5 | **Telegram Bot & `$0` Phone Verify** | 1-Tap deep link (`?start=<token>`, 10m single-use) → `Share Phone Contact` (verify `contact.user_id == from.id` + blocklist check) → `Verified Phone` badge + quota **`10 → 25/day`** + Notifications (3-day expiry + Renew link, Boost Approve/Reject, Saved Search Alerts `<= 1/hour`). |
| 6 | **PWA & Offline** | `manifest.json` + Mekong SVG/PNG icons (`192/512`) + Service Worker (network-first, `/offline`, never caches `/api/` authenticated responses) + mobile Install Prompt. |
| 7 | **Next.js `/admin` UI** | RBAC-protected SSR + API (non-mod sees `404`), 4 mobile-friendly tabs: `Reports Queue`, `Boost KHQR Approvals`, `Blocklist Manager`, `Overview KPIs + Audit Log Viewer (Read-only)`. Keep Django Admin for system data. |
| 8 | **`$0` Cron & Anti-Abuse** | `POST /api/v1/internal/maintenance/run` (`MAINTENANCE_CRON_SECRET` constant-time, `404` when unset) called by `.github/workflows/maintenance-cron.yml`. Saved Search cap: **`5/account`** (`15` for Verified Phone). |

---

## ២. Data Model Additions (3NF + `UUIDv7`)

- **`users` (`apps/accounts`):** `+ phone_verified_at` (nullable DateTime) + `is_phone_verified` property.
- **`telegram_link_tokens` (`apps/accounts`):** `user` FK, `token_hash` (unique 64 hex), `expires_at`, `used_at` (nullable).
- **`listings` (`apps/listings`):** `+ featured_tier` (`"" | "category" | "home"`), `+ featured_until` (nullable DateTime), `+ expiry_reminded_at` (nullable DateTime).
- **`saved_searches` (`apps/listings`):** `user` FK, `name`, `query_params` (JSON), `is_active`, `last_notified_at` (nullable).
- **`boost_orders` (`apps/promotions`):** `listing` FK, `seller` FK, `package_type`, `amount_usd`, `reference_code` (`MK-XXXXXX` unique), `slip_storage_key` (private), `slip_sha256` (indexed), `status` (`pending | approved | rejected | expired | revoked`), `starts_at`, `expires_at`, `reviewed_by` FK, `reviewed_at`, `rejection_reason`.

---

## ៣. API Contract (`/api/v1/`)

| Module | Method | Endpoint | Auth | Description |
|---|---|---|---|---|
| **accounts** | `POST` | `/users/me/telegram-link` | User | Generate 10-min single-use Telegram deep-link token |
| **accounts** | `POST` | `/telegram/webhook` | Secret Header | Handle `/start <token>` and `message.contact` (`X-Telegram-Bot-Api-Secret-Token`) |
| **promotions** | `GET` | `/boosts/packages` | Public | 3 Boost packages + KHQR merchant info |
| **promotions** | `POST` | `/boosts/orders` | User | Upload KHQR slip (`multipart/form-data`), `sha256` dedupe, alert admin |
| **promotions** | `GET` | `/me/boosts/` | User | Current user's boost orders |
| **promotions** | `GET` | `/admin/boosts` | Mod/Admin | Filterable boost approval queue |
| **promotions** | `POST` | `/admin/boosts/{order_id}/action` | Mod/Admin | `approve` / `reject` + audit log + Telegram notify |
| **promotions** | `GET` | `/admin/boosts/{order_id}/slip` | Mod/Admin | Fetch private KHQR slip bytes / URL |
| **listings** | `GET/POST` | `/me/saved-searches/` | User | List / create saved searches (cap `5` / `15`) |
| **listings** | `DELETE` | `/me/saved-searches/{search_id}` | User | Delete own saved search |
| **moderation** | `GET` | `/admin/overview` | Mod/Admin | KPI counters (listings, reports, boosts, revenue, users) |
| **moderation** | `GET` | `/admin/audit-logs` | Mod/Admin | Latest 100 immutable audit log entries |
| **common** | `POST` | `/internal/maintenance/run` | Cron Secret | Run `hourly` / `daily` / `all` maintenance tasks |
