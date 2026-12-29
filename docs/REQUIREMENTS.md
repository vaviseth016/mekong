# Mekong (មេគង្គ) — ឯកសារតម្រូវការផលិតផល និងប្រព័ន្ធ (PRD / SRS)

> **កំណែឯកសារ (Version):** `v1.2.0-audited`  
> **កាលបរិច្ឆេទ:** `2026-12-29`  
> **ស្ថានភាព:** Phase 1 MVP — Approved & In Development (`v1.2.0-audited` + Preset 1 `river-teal` Default Locked)  
> **ឯកសារពាក់ព័ន្ធ:** [ARCHITECTURE.md](./ARCHITECTURE.md) | [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) | [README.md](../README.md)

---

## ១. ទស្សនវិស័យ និងគោលបំណងផលិតផល (Product Vision & Objectives)

### ១.១ បញ្ហាដែលយើងដោះស្រាយ (Problem Statement)
នៅប្រទេសកម្ពុជា បច្ចុប្បន្នអ្នកទិញ-លក់អនឡាញពឹងផ្អែកលើវេទិកាធំៗ ២ ដែលនៅមានចំណុចខ្សោយសំខាន់ៗ៖
1. **Khmer24:** សម្បូរ Spam និងការបង្ហោះផលិតផលដដែលៗពីអ្នកគួកជេ (Brokers), ទំនិញលក់ដាច់ហើយមិនលុបចោល (Stale Listings), គ្មានសញ្ញាទំនុកចិត្តច្បាស់លាស់ (Low Trust), និង UX/Search លើទូរស័ព្ទយឺត មិនទាន់សម័យ។
2. **Facebook Marketplace:** គ្មានរចនាសម្ព័ន្ធទិន្នន័យច្បាស់លាស់ (Unstructured Listings), ពិបាក Filter តាមលក្ខណៈបច្ចេកទេស/តម្លៃពិត, សម្បូរតម្លៃក្លែងក្លាយ (`$1` / `$123`), និងសម្បូរការបោកប្រាស់ (Scam) ដោយគ្មានការតាមដានប្រវត្តិអ្នកលក់។

### ១.២ គោលបំណងផលិតផល (Product Vision)
**Mekong (មេគង្គ)** គឺជាវេទិកាទីផ្សារអនឡាញ **C2C Classifieds Marketplace** ទំនើបសម្រាប់ប្រជាជនកម្ពុជា ដែលសាងសង់ឡើងដោយផ្តោតលើ **ទំនុកចិត្ត សុវត្ថិភាព ល្បឿន និងភាពងាយស្រួលលើទូរស័ព្ទ** ព្រមទាំងមានស្ថាបត្យកម្មដែលអាចពង្រីក (Scale) ដល់អ្នកប្រើរាប់លាននាក់ និងងាយស្រួល Upgrade ទៅអនាគតដោយមិនបាច់សរសេរកូដឡើងវិញ។

### ១.៣ ចំណុចខ្លាំងស្នូល ៥ យ៉ាងរបស់ Mekong (5 Core Differentiators)
1. **Zero Stale & Anti-Spam Listings:** ទំនិញផុតកំណត់ស្វ័យប្រវត្តិក្រោយ 30 ថ្ងៃ, ប៊ូតុង "លក់ដាច់ហើយ (Sold)" 1-Click, កំណត់កូតាបង្ហោះប្រចាំថ្ងៃតាមកម្រិតទំនុកចិត្ត, និងទប់ស្កាត់តម្លៃក្លែងក្លាយ (`$1` Clickbait)។
2. **Fast Mobile-First UX:** រចនាបែប Modern Grid (ដូច Facebook Marketplace / Carousell) ដើរលឿនលើអ៊ីនធឺណិត 4G, រូបភាព WebP ស្រាលច្បាស់ (គាំទ្រ iPhone HEIC), និងបើកទំព័រដំបូងបានលឿន។
3. **Bilingual Khmer + English Discovery:** គាំទ្រទាំងភាសាខ្មែរ និងអង់គ្លេស ជាមួយ **Khmer Unicode / ZWSP Normalization** ដើម្បីស្វែងរកបានត្រឹមត្រូវ ទោះ Keyboard ខ្មែរផ្សេងគ្នាក៏ដោយ។
4. **Trust Signals & Anti-Scam Protection:** បង្ហាញប្រវត្តិអ្នកលក់ (ថ្ងៃចូលរួម, ចំនួនទំនិញកំពុងលក់/លក់ដាច់ហើយ, Verified Badge), លាក់លេខទូរស័ព្ទការពារ Bot Scraping, Blocklist ការពារ Scammer យកលេខ/Telegram ចាស់មកបោកបន្ត, និង Anti-Scam Safety Banner គ្រប់ទំព័រទំនិញ។
5. **Defense-in-Depth Security:** រៀបចំសុវត្ថិភាពតាំងពីស្រទាប់ Edge (Cloudflare DDoS/WAF/Turnstile), Trusted Proxy IP Rate Limiting, Server-side Revocable Sessions, Media Sanitization + `dHash`, Object-Level Authorization (Anti-IDOR), រហូតដល់ Immutable Audit Log។

---

## ២. ក្រុមអ្នកប្រើប្រាស់ និងសិទ្ធិប្រើប្រាស់ (User Roles & RBAC Matrix)

ប្រព័ន្ធប្រើគោលការណ៍ **Role-Based Access Control (RBAC)** + **Object-Level Ownership Check** គ្រប់ Endpoint ទាំងអស់។

| សកម្មភាព / សិទ្ធិ | Guest (មិនទាន់ Login) | Buyer / Member | Seller (សមាជិកដែលបង្ហោះលក់) | Moderator | Super Admin |
|---|:---:|:---:|:---:|:---:|:---:|
| មើល Feed, ស្វែងរក, Filter ទំនិញ | Yes | Yes | Yes | Yes | Yes |
| មើលប្រវត្តិរូបសាធារណៈអ្នកលក់ | Yes | Yes | Yes | Yes | Yes |
| ចុចមើលលេខទូរស័ព្ទ / Telegram (Rate-limited) | Yes (មាន Turnstile) | Yes | Yes | Yes | Yes |
| រក្សាទុកទំនិញ (Save / Favorite) | No | Yes | Yes | Yes | Yes |
| រាយការណ៍ទំនិញមិនប្រក្រតី (Report) | No | Yes | Yes | Yes | Yes |
| Upload រូបភាព Staged & បង្ហោះទំនិញថ្មី *(Verify Email ឬ Telegram Login)* | No | Yes (ក្លាយជា Seller) | Yes | Yes | Yes |
| កែប្រែ / Mark Sold / Renew / លុបទំនិញខ្លួនឯង | No | No | Yes (Owner Only) | No | Yes |
| ពិនិត្យ Queue ទំនិញដែលត្រូវបាន Report | No | No | No | Yes | Yes |
| លាក់ / លុបទំនិញអ្នកដទៃ, ផ្អាកគណនី & បន្ថែម Blocklist | No | No | No | Yes | Yes |
| គ្រប់គ្រង Categories, Locations, Feature Flags | No | No | No | No | Yes |
| មើល Audit Log ពេញលេញ & គ្រប់គ្រង Moderators | No | No | No | No | Yes |

> **កំណត់ចំណាំ:** នៅ Phase 1 សមាជិកទូទៅ (`Buyer/Member`) ម្នាក់អាចបង្ហោះលក់បានភ្លាមៗក្រោយផ្ទៀងផ្ទាត់ Email (`email_verified_at != NULL`) **ឬ** ចូលតាម **1-Tap Telegram Login** (`G-05`), យល់ព្រមលើ Terms of Service / Prohibited Items Policy, និងមានមធ្យោបាយទាក់ទងយ៉ាងហោចណាស់ ១ (`Phone` ឬ `Telegram`, `G-01`)។

---

## ៣. ផែនទីបង្ហាញផ្លូវតាមដំណាក់កាល (Phased Product Roadmap)

| ដំណាក់កាល | គោលដៅទំហំអ្នកប្រើ | មុខងារសំខាន់ៗ |
|---|---|---|
| **Phase 1: MVP (Starter Launch)** | `0 – 10,000+` នាក់ | Classifieds Core: Account/Auth + Email Verification + Password Reset + Revocable Sessions, Post/Manage Listing + Prohibited Keyword Filter, Categories + Dynamic JSONB Attributes, 25 ខេត្ត/រាជធានី, Search & Filter (`price_normalized_usd`, Khmer Normalization, Cursor Pagination), Staged WebP Image Upload (HEIC + `dHash`), Masked Contact (`+855` E.164 + Strict Telegram), Favorites, Trust Signals, Report + Auto-Hide + `blocked_identifiers` + Admin Moderation, Audit Log, Bilingual KH/EN & SEO + 1-Click Share, Security Baseline។ |
| **Phase 2: Growth** | `10,000 – 100,000+` នាក់ | Meilisearch (Typo-tolerant & Khmer Word Segmentation), Real-time In-App Chat (WebSockets), Verified Seller Badge (Phone OTP / eKYC), Boost / Featured Posts, Telegram Bot Notifications, PWA Push Notifications, Automated AI Spam/Scam Detection។ |
| **Phase 3: Scale & Regional** | `1,000,000+` នាក់ | KHQR / Bakong Escrow Payment Integration, Delivery Carrier APIs (J&T, VET, Virak Buntham), Verified Shop Subscriptions & Storefronts, Analytics Dashboard សម្រាប់អ្នកលក់, ពង្រីកទៅតំបន់មេគង្គ (Multi-country / Multi-currency)។ |

### អ្វីដែលមិនទាន់ធ្វើក្នុង Phase 1 (Explicit Out-of-Scope for Phase 1)
- **មិនទាន់មាន** ប្រព័ន្ធទូទាត់ប្រាក់ **KHQR / Bakong / Escrow** ឬ Wallet។
- **មិនទាន់មាន** ប្រព័ន្ធ **In-App Real-time Chat** (ប្រើ Direct Telegram Deep Link និង Phone Call ជំនួសជាមុន)។
- **មិនទាន់មាន** ការភ្ជាប់ API ក្រុមហ៊ុនដឹកជញ្ជូន (J&T, VET...)។
- **មិនទាន់មាន** ប្រព័ន្ធ **SMS OTP** ដែលត្រូវបង់ថ្លៃរៀងរាល់សារ (ត្រៀម Interface សម្រាប់ Phase 2)។
- **មិនទាន់មាន** Mobile App (iOS/Android Native) — ប្រើ Responsive Mobile-First Web App ជំនួសសិន ហើយត្រៀម `/api/v1/` រួចជាស្រេចសម្រាប់ Mobile App ថ្ងៃក្រោយ។

---

## ៤. តម្រូវការមុខងារលម្អិត (Functional Requirements)

### `FR-01` — គណនី ការផ្ទៀងផ្ទាត់អត្តសញ្ញាណ និង Revocable Sessions (Account & Auth)
- **ការពិពណ៌នា:** អ្នកប្រើអាចចុះឈ្មោះ (ជាមួយ Terms of Service / Prohibited Items Checkbox), Verify Email, ចូលប្រើ (Login), ចាកចេញ (Logout), ភ្លេច/កំណត់ពាក្យសម្ងាត់ថ្មី (Forgot/Reset Password), កែប្រែប្រវត្តិរូប (Display Name, Avatar, Phone, Telegram Username, Default Province) និងប្តូរពាក្យសម្ងាត់។
- **វិធី Login (`G-05`):**
  - MVP: **Email + Password (`Argon2id` hashing)** **និង** **1-Tap Telegram Login Widget (`$0`)** ដែលផ្ទៀងផ្ទាត់ហត្ថលេខា `HMAC-SHA256` ដោយប្រើ Bot Token (`auth_date` freshness `<= 300 វិនាទី`)។ អ្នកប្រើចូលតាម Telegram ភ្ជាប់ `telegram_id` (unique nullable) ហើយអាច Publish ទំនិញបានភ្លាមៗដោយមិនចាំបាច់បើក Email inbox។
  - ត្រៀម Adapter សម្រាប់ Google OAuth (បើកតាម Feature Flag)។
- **Self-Service Account Deletion (`G-08`):**
  - Endpoint `DELETE /api/v1/users/me` (តម្រូវ Re-auth confirmation)៖ Revoke `refresh_tokens` ទាំងអស់ + បង្កើន `token_version`, ប្តូរទំនិញសកម្មទៅ `removed`, Anonymize PII (`email`, `phone_e164`, `telegram_username`, `display_name`, `telegram_id`), Schedule លុបរូបភាព, និងកត់ចូល `audit_logs`។
- **Email Verification & Password Reset (`A-03`):**
  - ផ្ញើ Link ផ្ទៀងផ្ទាត់ Email តាម `EmailAdapter` (Local Dev: Console output; Production: Transactional Email API/SMTP)។
  - តម្រូវឱ្យ Verify Email (`email_verified_at != NULL`) **មុនពេលអនុញ្ញាតឱ្យ Publish ទំនិញដំបូង** ដើម្បីទប់ស្កាត់ Bot បង្កើតគណនីក្លែងក្លាយរាប់ពាន់។
  - Forgot/Reset Password ប្រើ Single-use hashed token (អាយុ `30 នាទី`) និងបង្កើន `users.token_version` ដើម្បី Revoke Session ចាស់ទាំងអស់ភ្លាមៗ។
- **Server-Side Revocable Sessions & Cross-Origin Strategy (`A-01`):**
  - JWT Access Token អាយុខ្លី (`15 នាទី`) ដែលផ្ទុក `token_version` (ពិនិត្យផ្ទៀងផ្ទាត់ជាមួយ Redis/Cache) + Rotating Refresh Token រក្សាទុកក្នុង Table **`refresh_tokens`** (`token_hash`, `family_id`, `expires_at`, `revoked_at`, `replaced_by_id`)។
  - ពេល Logout, Password Reset, ឬ Moderator **Suspend** គណនី ប្រព័ន្ធត្រូវ Revoke `refresh_tokens` និងបង្កើន `users.token_version` ដើម្បីកាត់ផ្តាច់ Access Token ភ្លាមៗ (មិនចាំផុត 15 នាទីឡើយ)។
  - **10-Second Rotation Grace Window (Leeway):** ពេល Refresh Token ត្រូវ Rotate ប្រសិនបើមាន Request ប្រណាំងគ្នា (Concurrent 401 requests) ប្រើ Token ចាស់ក្នុងរង្វង់ **`10 វិនាទី`** ក្រោយ Rotate អាចទទួល Token ថ្មីនៃ `family_id` ដដែលបានដោយមិន Auto-Logout (បើលើស 10 វិនាទី ឬ Token ត្រូវ Reuse ខុសប្រក្រតី ត្រូវ Revoke `family_id` ទាំងមូល!)។ Frontend ក៏ត្រូវប្រើ **Refresh Singleton Lock** ផងដែរ។
  - **Cookie Delivery:** ប្រើ **Next.js BFF Auth Proxy (`/api/auth/*`)** ឬ Same-Root Subdomain (`mekong.*` + `api.mekong.*`) ដើម្បីឱ្យ `HttpOnly; Secure; SameSite=Lax` Cookie ដើរស្រួលទាំង Browser និង Next.js SSR ដោយគ្មានបញ្ហា Cross-Origin Blocking។
- **Acceptance Criteria:**
  - [ ] ពាក្យសម្ងាត់ទាំងអស់ Hash ដោយ `Argon2id` (អប្បបរមា 8 តួអក្សរ + ពិនិត្យ Common Password List)។
  - [ ] មិនអនុញ្ញាតឱ្យ Email ស្ទួន (Case-insensitive unique constraint) ឬចុះឈ្មោះដោយមិនធីក Terms of Service។
  - [ ] គណនីមិនទាន់ Verify Email (និងគ្មាន `telegram_id` ផ្ទៀងផ្ទាត់) មិនអាច Publish ទំនិញ `active` បានឡើយ (`403 IDENTITY_NOT_VERIFIED`)។
  - [ ] Telegram Login Payload ដែលមាន HMAC ខុស ឬ `auth_date` ចាស់លើស `300 វិនាទី` ត្រូវបដិសេធភ្លាមៗ (`401`)។
  - [ ] `DELETE /api/v1/users/me` លុប/Anonymize PII, Revoke sessions ភ្លាមៗ និងទម្លាក់ទំនិញសកម្មទាំងអស់។
  - [ ] Login ខុសលើស `5` ដងក្នុង 5 នាទី ជាប់ Rate Limit / Temporary Lockout (`429`)។
  - [ ] គណនីដែលត្រូវ `suspended` ឬ Logout ត្រូវបញ្ឈប់ទាំង Access Token (`token_version` check) និង Refresh Token ភ្លាមៗ។
  - [ ] Reset Password Token ប្រើបានតែ `1` ដង និងផុតកំណត់ក្រោយ `30 នាទី`។
  - [ ] គ្មាន Password Hash ឬ Token ត្រូវបញ្ជូនត្រឡប់ក្នុង API Response ឬ Log ឡើយ។

### `FR-02` — វដ្តជីវិតទំនិញ ការពារ Spam និងទំនិញហាមឃាត់ (Listing Lifecycle & Anti-Spam Engine)
- **ស្ថានភាពទំនិញ (Listing States):** `draft`, `active`, `sold`, `expired`, `hidden`, `removed`។
  - `draft` -> `active` (បង្ហោះ)
  - `active` -> `sold` (1-Click "Mark as Sold")
  - `active` -> `expired` (ស្វ័យប្រវត្តិក្រោយ **30 ថ្ងៃ**)
  - `expired` -> `active` (1-Click Free Renew, បន្តអាយុ 30 ថ្ងៃទៀត)
  - `active` -> `hidden` (ម្ចាស់លាក់បណ្តោះអាសន្ន ឬប្រព័ន្ធ Auto-hide ពេល Report ដល់កម្រិត)
  - `any` -> `removed` (ម្ចាស់លុប ឬ Moderator លុប — ប្រើ Soft Delete `deleted_at`)
- **Anti-Spam & Text Normalization Rules:**
  - **Khmer Unicode & Numeral Normalization (`A-05`, `G-03`):** គ្រប់ Title, Description, Search & Numeric inputs ត្រូវឆ្លងកាត់ `normalize_khmer_text()` (`NFC` normalization + បម្លែងលេខខ្មែរ `០-៩` (`U+17E0..U+17E9`) -> `0-9` + លុប `Zero-Width Space` `U+200B..U+200D`, `U+FEFF` + collapse whitespace) មុនរក្សាទុក `normalized_title` និង `search_text`។ បញ្ចូល **Bilingual Brand/Category Aliases** (ឧ. `Prius <-> ព្រុស`, `Honda Dream <-> ហុងដា ដ្រីម`, `iPhone <-> អាយហ្វូន`) ក្នុង `search_text` ស្វ័យប្រវត្តិ។
  - **Daily Posting Quota តាម Trust Tier:** អ្នកប្រើថ្មី (`0–7 ថ្ងៃ`) បង្ហោះបាន `3` មុខ/ថ្ងៃ; សមាជិកធម្មតា `10` មុខ/ថ្ងៃ; Verified/Shop (Phase 2+) `50+` មុខ/ថ្ងៃ។
  - **Anti-Duplicate Check:** ទប់ស្កាត់ការបង្ហោះទំនិញដែលមាន `seller_id` + `normalized_title` + `category_id` ដូចគ្នា ឬរូបភាព `sha256_hash` / `dhash` ស្រដៀងគ្នាខ្លាំង (Hamming distance ទាប) ក្នុងរង្វង់ 7 ថ្ងៃ។
  - **Realistic Price Validation (`G-03`):** ទប់ស្កាត់តម្លៃក្លែងក្លាយ/Clickbait (ឧ. `<= 0` ឬ `$1` / `$123` សម្រាប់ប្រភេទទំនិញធំៗ) និងតម្រូវតម្លៃអប្បបរមា **`KHR >= 1,000 ៛`** ពេល `price_type != "free"` (ការពារច្រឡំ `$500` ជា `500 ៛`) ព្រមទាំងបង្ហាញ Warning បញ្ជាក់បើតម្លៃទាបខុសធម្មតា។
  - **Mandatory Contact Method (`G-01`):** ហាម Publish ទំនិញបើអ្នកលក់គ្មានមធ្យោបាយទាក់ទងយ៉ាងហោចណាស់ **១** (`allow_phone=True` + valid `phone_e164` **ឬ** `allow_telegram=True` + valid `telegram_username`; បដិសេធដោយ `400 CONTACT_METHOD_REQUIRED`)។
  - **Anti-Bait-and-Switch on `PATCH` (`G-02`):** រាល់ការកែប្រែ (`PATCH /api/v1/listings/{id}`) ត្រូវរត់ `normalize_khmer_text()`, Prohibited Keyword Trie Filter, Realistic Price Validation, Contact Check, និង `dhash` Check ដូច `POST` 100%; **ហាមប្តូរ Top-level `category_id` ក្រោយ Publish (`published_at != NULL`)**; កត់ចូល `audit_logs` បើកែចំណងជើង ឬតម្លៃខុសដើម `> 50%`។
  - **Prohibited Items Keyword Filter (`A-10`):** ស្កេន `normalized_title` និង `description` ទប់ស្កាត់ពាក្យគន្លឹះផ្សព្វផ្សាយ **ល្បែងស៊ីសងអនឡាញ (Online Casino/Gambling Spam), អាវុធ, គ្រឿងញៀន, អត្តសញ្ញាណប័ណ្ណ/កុងធនាគារក្លែងក្លាយ, មាតិកាអាសអាភាស, និងសត្វព្រៃហាមឃាត់**។
- **Acceptance Criteria:**
  - [ ] ម្ចាស់ទំនិញអាច Mark Sold ឬ Renew ទំនិញផុតកំណត់បានក្នុង 1 Click។
  - [ ] ទំនិញ `draft`, `sold`, `expired`, `hidden`, `removed` មិនបង្ហាញលើ Public Feed លំនាំដើមឡើយ (ទំនិញ `sold` អាចមើលតាម Direct Link ដោយមានស្លាក "លក់ដាច់ហើយ / SOLD")។
  - [ ] ការបញ្ចូល `\u200b` ក្នុងចំណងជើងមិនអាចគេចពី Anti-Duplicate Check បានឡើយ; លេខខ្មែរ `០-៩` ត្រូវបម្លែងជា `0-9` ស្វ័យប្រវត្តិ។
  - [ ] ការបង្ហោះតម្លៃ `KHR < 1,000` (លើកលែង `free`) ឬគ្មានមធ្យោបាយទាក់ទងសកម្ម ត្រូវបដិសេធដោយ `400`។
  - [ ] `PATCH` កែចំណងជើង/រូបភាពទៅជាពាក្យហាមឃាត់ ឬប្តូរ Top-level `category_id` ក្រោយ Publish ត្រូវបដិសេធ (`400/403`)។
  - [ ] ការបង្ហោះលើស Daily Quota បដិសេធដោយ `429`; ទំនិញស្ទួន/តម្លៃក្លែងក្លាយ/ពាក្យហាមឃាត់ បដិសេធដោយ `400` ឬ `409` (ឬ Hold ជា `hidden` ដើម្បីឱ្យ Moderator ពិនិត្យ)។

### `FR-03` — ប្រភេទទំនិញ និង Attributes បត់បែន (Categories & Dynamic Attributes)
- **ប្រភេទទំនិញដំបូង (8 Core Categories — អាចមាន Subcategories 2 កម្រិត):**
  1. ទូរស័ព្ទ និងថេប្លេត (`Phones & Tablets`)
  2. កុំព្យូទ័រ និងគ្រឿងអេឡិចត្រូនិក (`Computers & Electronics`)
  3. យានយន្ត — ម៉ូតូ និងរថយន្ត (`Vehicles`)
  4. អចលនទ្រព្យ (`Real Estate`)
  5. សម្លៀកបំពាក់ និងម៉ូដ (`Fashion`)
  6. ផ្ទះសម្បែង និងគ្រឿងសង្ហារិម (`Home & Furniture`)
  7. ការងារ និងសេវាកម្ម (`Jobs & Services`)
  8. ទំនិញទូទៅ (`General`)
- **Dynamic Attributes (`JSONB` / Django `JSONField`):**
  - ទូរស័ព្ទ៖ `brand`, `model`, `storage_gb`, `color`, `battery_health`, `warranty`
  - យានយន្ត៖ `brand`, `model`, `year`, `mileage_km`, `transmission`, `fuel_type`, `plate_type`
  - អចលនទ្រព្យ៖ `property_type`, `size_sqm`, `bedrooms`, `bathrooms`, `listing_purpose` (`sale`/`rent`)
- **Acceptance Criteria:**
  - [ ] រាល់ Category មាន `slug`, `name_km`, `name_en`, `icon`, `parent_id`, `attribute_schema`។
  - [ ] API ត្រូវបដិសេធ Attributes មិនត្រឹមត្រូវ ឬ Unknown Key។
  - [ ] ការបន្ថែមប្រភេទទំនិញថ្មី ឬ Field ថ្មីមិនតម្រូវឱ្យ Alter Table `listings` ឡើយ។

### `FR-04` — ឋានានុក្រមទីតាំងនៅកម្ពុជា (Cambodia Location Hierarchy)
- **រចនាសម្ព័ន្ធ ៣ កម្រិត:** (1) រាជធានី / ខេត្ត (`Province` — គ្រប់ 25), (2) ខណ្ឌ / ក្រុង / ស្រុក (`District/Khan`), (3) សង្កាត់ / ឃុំ (`Commune/Sangkat` — Optional ក្នុង Phase 1)។
- គ្រប់កម្រិតមានឈ្មោះ ២ ភាសា (`name_km`, `name_en`) និង `slug` សម្រាប់ SEO URL។
- **Acceptance Criteria:**
  - [ ] Seed Data មានគ្រប់ 25 រាជធានី/ខេត្ត និងខណ្ឌ/ក្រុង/ស្រុកសំខាន់ៗទាំងអស់។
  - [ ] API `/api/v1/locations/` គាំទ្រ Caching (Redis/LocMem)។

### `FR-05` — ការរុករក ស្វែងរក ចម្រោះ និង View Counter (Discovery, Search & Filtering)
- **Keyword Search (`A-05`, `G-03`):** Query string ត្រូវឆ្លងកាត់ `normalize_khmer_text()` (រួមទាំងបម្លែងលេខខ្មែរ `០-៩ -> 0-9`), Trim, និងកំណត់ប្រវែង `<= 100` តួអក្សរ មុនស្វែងរកលើ `search_text` ដែលមាន Bilingual Brand Aliases (Phase 1: ORM `SearchAdapter`; Phase 2: Meilisearch)។
- **Multi-Currency Normalized Pricing (`A-02`):**
  - រាល់ទំនិញរក្សាទាំង `price_amount` + `currency` (`USD`/`KHR`) ដើម និង **`price_normalized_usd`** (`Decimal(12,2)`) ដែលគណនាស្វ័យប្រវត្តិពេល Save តាមអត្រាយោងកំណត់ក្នុង Config (ឧ. `1 USD = 4,100 KHR`)។
  - ការ Filter (`min_price`, `max_price`), Sort (`price_asc`, `price_desc`), និង Cursor Pagination **ត្រូវប្រើ `price_normalized_usd` ជានិច្ច** ដើម្បីកុំឱ្យ `20,000 KHR (~$5)` តម្រៀបខ្ពស់ជាង `1,200 USD`!
- **Filters & Sort:** Category (រួម Subcategories), Province / District, Price Range (`USD`/`KHR` normalized), Condition (`new`, `used`, `refurbished`), `price_negotiable`; Sort: `newest` (Default), `price_asc`, `price_desc`។
- **Cursor-Based Pagination Only:** ហាមប្រើ `OFFSET` pagination លើ Public Feed/Search។ ប្រើ Opaque Cursor (`limit` default `20`, max `40`)។
- **Buffered & Deduplicated View Counter (`A-06`):**
  - **ហាម Write Database ក្នុង `GET /api/v1/listings/{slug_or_id}`!**
  - បំបែកជា Endpoint **`POST /api/v1/listings/{id}/view`** ដែល Deduplicate តាម `(ip_hash, listing_id)` ក្នុង Cache/Redis រយៈពេល `15 នាទី` ហើយបូកសរុប Flush ចូល Database ជាដុំៗ (Batch) ការពារ PostgreSQL Row Lock Contention និង Bot F5 Inflation។
- **Acceptance Criteria:**
  - [ ] Response រួមមាន `items`, `next_cursor`, `has_more` (`limit > 40` ត្រូវ Clamp ត្រឹម `40` ឬ `400`)។
  - [ ] Sort `price_desc` ដាក់ `1,200 USD` នៅលើ `20,000 KHR` យ៉ាងត្រឹមត្រូវ។
  - [ ] `GET /api/v1/listings/{slug_or_id}` ជា Pure Read (គ្មាន `UPDATE` លើ Table `listings`)។
  - [ ] ការហៅ `POST /api/v1/listings/{id}/view` ច្រើនដងពី IP ដដែលក្នុង 15 នាទី រាប់បានតែ `1` view។

### `FR-06` — ការ Upload និងដំណើរការរូបភាពដោយសុវត្ថិភាព (Staged Safe Media Pipeline)
- **ដែនកំណត់:** អតិបរមា **8 រូបភាព/ទំនិញ**, ទំហំឯកសារដើមអតិបរមា **5 MB/រូប**, គាំទ្រ `JPEG`, `PNG`, `WebP`, និង **iPhone `HEIC/HEIF`** (`A-07`)។
- **Staged Upload Lifecycle (`A-04`):**
  1. ដើម្បីផ្គូផ្គងនឹង Step-1 Photo Upload លើទំព័រ `/sell`, អ្នកប្រើហៅ **`POST /api/v1/media/upload`** មុនបំពេញទម្រង់ទំនិញ -> បង្កើត Record ក្នុង `listing_images` ដែលមាន `uploader_id = request.user.id`, `listing_id = NULL`, `status = "staged"`។
  2. ពេលចុច Publish/Edit ទំនិញ API ទទួល `image_ids[]` រួចផ្ទៀងផ្ទាត់ថាគ្រប់ `image_id` ជារបស់ `request.user` (`Anti-IDOR`) មុនភ្ជាប់ `listing_id` និងប្តូរ `status = "attached"`។
  3. មាន Management Command **`cleanup_orphan_media`** រត់ប្រចាំថ្ងៃ ដើម្បីលុបរូប `staged` ចាស់លើស **24 ម៉ោង** ចេញពីទាំង DB និង `StorageAdapter`។
- **ដំណើរការសុវត្ថិភាព និង Anti-DoS (`A-07`, `G-04`):**
  1. Client-side conversion & pre-compress (`HEIC/JPEG -> WebP/JPEG` មុន Upload) ជាមួយ WebView-safe `<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif">` សម្រាប់ Telegram/Facebook In-App Browser។
  2. Per-user upload rate limit + **Server Concurrency Semaphore** ទប់ស្កាត់ CPU DoS ពេលមានអ្នក Upload រូបធំៗដំណាលគ្នា។
  3. Server-side **Magic Bytes Validation** (គាំទ្រ optional `pillow-heif` បើ Client មិនបាន Convert)។
  4. ពិនិត្យ Image Dimensions ការពារ **Decompression Bomb** (max `4096×4096` px)។
  5. **លុប EXIF / GPS Metadata ទាំងស្រុង** ការពារឯកជនភាពទីតាំងផ្ទះអ្នកលក់។
  6. Re-encode ដោយ `Pillow` ទៅជា **`WebP`** ចំនួន 2 ទំហំ៖ `display` (max `1280px`) និង `thumb` (max `480px`)។
  7. គណនាទាំង **`sha256_hash`** (Exact match) និង **64-bit Perceptual Hash `dhash`** (`A-07` — ចាប់រូបភាពស្ទួន/បោកប្រាស់ ទោះ Scammer Crop ឬ Re-save ក៏ដោយ)។
  8. រក្សាទុកតាម **`StorageAdapter`** (Prod: Cloudflare R2; Dev: Local Disk) ដោយប្រើ Random `UUID` filename។
- **Acceptance Criteria:**
  - [ ] File ក្លែងបន្លំ (`.php`/`.html`/`.svg` ប្តូរឈ្មោះជា `.jpg`) ត្រូវបដិសេធភ្លាមៗ (`400`)។
  - [ ] រូបភាពចេញពីប្រព័ន្ធគ្មាន EXIF/GPS Metadata នៅសល់ឡើយ។
  - [ ] អ្នកប្រើ `B` មិនអាចយក `image_id` Staged របស់អ្នកប្រើ `A` មកភ្ជាប់នឹងទំនិញខ្លួនឯងបានឡើយ (`403/404`)។
  - [ ] `cleanup_orphan_media` លុបបានតែរូប `staged` ដែលចាស់លើស `24 ម៉ោង` មិនប៉ះរូប `attached` ឡើយ។

### `FR-07` — ទំនាក់ទំនងអ្នកលក់ និងការពារ Bot Scraping (Contact Seller & Anti-Scraper Protection)
- **Strict Contact Normalization & Per-Listing Toggles (`A-08`, `G-01`, `G-03`, `G-04`):**
  - លេខទូរស័ព្ទកម្ពុជា (`012...`, `០១២...`, `+855 12...`) ត្រូវបម្លែងលេខខ្មែរ `០-៩ -> 0-9` រួចផ្ទៀងផ្ទាត់ជា **`+855` E.164** (8–9 ខ្ទង់ក្រោយ `+855`) តែមួយគត់មុន Save។
  - `telegram_username` ត្រូវកាត់ `@` ឬ `https://t.me/` ចេញស្វ័យប្រវត្តិ និងផ្ទៀងផ្ទាត់ដោយ Regex តឹងរ៉ឹង **`^[a-zA-Z][a-zA-Z0-9_]{4,31}$`** ការពារ Phishing / Open-Redirect Injection។
  - អ្នកលក់អាចបិទ/បើក **`allow_phone`** និង **`allow_telegram`** តាមទំនិញនីមួយៗ (ឧ. ទទួលតែ Telegram មិនចង់ឱ្យគេតេរំខាន) ដោយត្រូវរក្សាយ៉ាងហោចណាស់ **១** មធ្យោបាយសកម្មដែលមានទិន្នន័យពិត។
  - Deep links (`tel:`, `https://t.me/<username>`) និង Copy-Link button ត្រូវមាន Fallback សម្រាប់ Telegram / Facebook In-App WebView (`G-04`)។
  - ពិនិត្យផ្ទៀងផ្ទាត់ជាមួយ **`blocked_identifiers`** មុនអនុញ្ញាតឱ្យ Save ឬ Publish ទំនិញ (`A-03`)។
- លេខទូរស័ព្ទ និង Telegram Username **មិនត្រូវបញ្ជូនជា Plain Text** ក្នុង Public Feed ឬ Initial HTML Source ឡើយ។
- អ្នកទិញចុចប៊ូតុង **"បង្ហាញលេខទូរស័ព្ទ / Telegram"** (`POST /api/v1/listings/{id}/reveal-contact`) ការពារដោយ **Rate Limit** (`10`/នាទី/IP, `30`/ម៉ោង/IP) + **Cloudflare Turnstile** (Guest / Traffic ខុសប្រក្រតី)។
- **Acceptance Criteria:**
  - [ ] Public `GET /api/v1/listings/` និង `GET /api/v1/listings/{slug_or_id}` មិនមាន Plain Phone ឬ Telegram Handle ឡើយ។
  - [ ] Invalid phone format ឬ Telegram URL ក្លែងក្លាយ (ឧ. `javascript:...` ឬ domain ផ្សេង) ត្រូវបដិសេធដោយ `400`។
  - [ ] លើស Rate Limit ត្រូវ Return `429`; ទំនិញ `removed`/`hidden` មិនអនុញ្ញាតឱ្យ Reveal Contact ឡើយ។

### `FR-08` — សញ្ញាទំនុកចិត្ត និងសុវត្ថិភាពអ្នកទិញ (Trust Signals & Buyer Safety)
- លើ **Public Seller Profile** និង **Listing Detail** បង្ហាញ៖ ឈ្មោះ, Avatar, ខេត្ត/រាជធានី, **ថ្ងៃចូលរួម** (`Joined since`), **ចំនួនទំនិញកំពុងលក់**, **ចំនួនទំនិញលក់ដាច់ហើយ**, និងស្លាក **`Verified Contact`**។
- **Anti-Scam Safety Tips Banner** ថេរលើគ្រប់ទំព័រទំនិញ (`km`/`en`)៖
  - *"កុំផ្ញើប្រាក់កក់មុនពេលពិនិត្យទំនិញផ្ទាល់ • ជួបគ្នានៅទីកន្លែងសាធារណៈដែលមានសុវត្ថិភាព • ប្រយ័ត្នតម្លៃថោកខុសធម្មតា"*។
- **Acceptance Criteria:**
  - [ ] ទំព័រ Listing Detail ទាំងអស់បង្ហាញ Seller Trust Card និង Anti-Scam Safety Banner ដោយគ្មាន Private PII (Email, IP, Notes)។

### `FR-09` — ការរាយការណ៍ ការត្រួតពិនិត្យ Scammer Blocklist និង Audit Log (Moderation & Blocklist)
- **ប្រភេទ Report (Reasons):** `scam`, `fake_price`, `already_sold`, `duplicate_spam`, `prohibited_item`, `other`។
- **Auto-Hide Threshold:** ទំនិញទទួល Report ពី **អ្នកប្រើផ្សេងគ្នា >= 5 នាក់** (Unique Reporters) -> ប្តូរទៅ `hidden` (Pending Review) ស្វ័យប្រវត្តិ និងដាក់ចូល Moderation Queue។
- **Scammer Identifier Blocklist (`A-03`):**
  - ពេល Moderator/Admin Suspend Scammer អាចជ្រើស Add លេខទូរស័ព្ទ (`phone_e164`), `telegram_username`, ឬ `email_domain` ចូល Table **`blocked_identifiers`** ដើម្បីកុំឱ្យ Scammer បង្កើតគណនីថ្មីយកលេខ/Telegram ដដែលមកបោកបន្តបាន។
- **Solo-Founder Ops Alerts (`G-06`):** បញ្ជូនសារជូនដំណឹង Non-blocking តាម **`AdminAlertAdapter`** (`ConsoleAlertAdapter` ពេល Dev, `TelegramBotAlertAdapter` ពេល Prod) រាល់ពេលទំនិញឈានដល់ Report Auto-Hide (`>= 5`), ជាប់ Prohibited Keyword Hold, ឬមាន Security/Rate-limit Anomaly។
- **Immutable Audit Log:** រាល់សកម្មភាព Moderation, Status Change ដោយ Admin, ការកែ Title/Price `> 50%` លើ Active Listing (`G-02`), Account Suspension/Deletion (`G-08`), Blocklist Changes, និង Security Events ត្រូវកត់ត្រាទុក (Append-only)។
- **Acceptance Criteria:**
  - [ ] `UNIQUE(listing_id, reporter_id)` និងមិនអាច Report ទំនិញខ្លួនឯងបាន។
  - [ ] លេខទូរស័ព្ទ/Telegram/Email domain ដែលស្ថិតក្នុង `blocked_identifiers` ត្រូវបដិសេធមិនឱ្យចុះឈ្មោះ ឬ Publish ទំនិញថ្មី។
  - [ ] គ្រប់ Moderation/Blocklist Action បង្កើត Record ថ្មីក្នុង `audit_logs`។

### `FR-10` — បទពិសោធន៍ ២ ភាសា (KH/EN), SEO និង 1-Click Social Share
- ភាសាលំនាំដើម: **ភាសាខ្មែរ (`km`)**, ប្តូរទៅ **English (`en`)** បានភ្លាមៗ (`Noto Sans Khmer` + `Inter`, Mobile Body Font **`15px–16px`**, **`line-height: 1.7`**, unclipped padding សម្រាប់ស្រៈ/ជើងអក្សរខ្មែរ, `G-07`)។
- **Three-Layer Design Tokens (`G-07`):** ប្រើ Token Architecture 3 ស្រទាប់ (`Primitive -> Semantic -> Component`) ក្នុង Light-first high-contrast surfaces ងាយអានក្រៅពន្លឺថ្ងៃ។
- **Canonical URL Slug & Khmer Support (`A-05`):**
  - URL ប្រើទម្រង់ **`/l/[slug]-[short_code]`** (ឧ. `/l/iphone-15-pro-256gb-k8m2x9` ឬ `/l/ដីលក់បន្ទាន់-k8m2x9` — Unicode-safe slug)។
  - ប្រព័ន្ធស្វែងរកទំនិញតាម **`short_code`** ជាគោលជានិច្ច; បើ Slug មិនត្រូវនឹង Canonical Slug បច្ចុប្បន្ន ត្រូវ Return `301 Redirect` ទៅ Canonical URL។
- **SEO & 1-Click Share (`A-10`):**
  - SSR + OpenGraph/Twitter Card Meta Tags (Telegram/Facebook link preview) + JSON-LD (`Product`/`Offer`) + `sitemap.xml`/`robots.txt`។
  - **1-Click Post-Publish Share Card:** ក្រោយអ្នកលក់ Publish ទំនិញជោគជ័យ បង្ហាញប៊ូតុង **Share to Telegram**, **Share to Facebook**, និង **Copy Link** ភ្លាមៗ។
- **Acceptance Criteria:**
  - [ ] ចំណងជើងខ្មែរសុទ្ធបង្កើត URL ដើរបានត្រឹមត្រូវមិនមាន Broken/Empty Slug។
  - [ ] Listing Detail Page render HTML ពេញលេញពី Server (SSR) ជាមួយ OpenGraph + JSON-LD។

---

## ៥. តម្រូវការមិនមែនមុខងារ និងសុវត្ថិភាព (Non-Functional & Security Requirements)

### ៥.១ ល្បឿន និងសមត្ថភាព (Performance & Latency SLAs)
- **TTFB:** `< 300ms` ពីកម្ពុជា (Deploy តំបន់ Singapore `sin1` + Cloudflare Edge)។
- **LCP:** `< 2.0s` លើបណ្តាញ 4G ទូរស័ព្ទ។
- **API Latency (P95):** `< 150ms` សម្រាប់ Read Endpoints (`Feed`, `Detail`, `Categories`, `Locations`)។
- **Image Payload:** Thumbnail `< 40KB`, Display image `< 180KB` (WebP)។

### ៥.២ សមត្ថភាពពង្រីក (Scalability Targets)
| កម្រិត | អ្នកប្រើ (MAU) | ទំនិញសកម្ម | គោលដៅស្ថាបត្យកម្ម |
|---|---:|---:|---|
| Starter | `1,000 – 10,000` | `5,000 – 20,000` | Single App + Managed DB + Cloudflare Free/Pro |
| Growth | `100,000+` | `200,000+` | Stateless App Horizontal Scale + Redis + Meilisearch + Worker |
| Scale | `1,000,000+` | `2,000,000+` | Auto-scaled Containers + Postgres Read Replicas/Partitioning + CDN/R2 + Extracted Search/Chat Services |

### ៥.៣ ភាពងាយស្រួល Upgrade & Maintenance
- **Modular Monolith Boundaries:** បំបែក Module ដាច់ពីគ្នា (`accounts`, `listings`, `media`, `moderation`, `search`) — ហាម Write ឆ្លង Table ផ្ទាល់។
- **API Versioning:** គ្រប់ Endpoint ស្ថិតក្រោម `/api/v1/` (Breaking changes -> `/api/v2/`)។
- **Zero-Downtime Migrations:** **Expand-Contract Pattern**។
- **Feature Flags & OpenAPI Contract Tests:** Sync OpenAPI (`/api/v1/openapi.json`) ជាមួយ TypeScript Types របស់ Next.js និង CI Parity លើ Real PostgreSQL 16 + Redis 7 (`A-09`)។

### ៥.៤ មូលដ្ឋានសុវត្ថិភាព ៩ ស្រទាប់ (Security Baseline: `SEC-01` to `SEC-09`)

| កូដ | វិស័យសុវត្ថិភាព | វិធានការតម្រូវ (Mandatory Controls) |
|---|---|---|
| `SEC-01` | **DDoS / WAF / Bot Guard** | Cloudflare Edge Proxy (DDoS L3/4/7, WAF) + **Cloudflare Turnstile** លើ Sign-up, Login, Forgot Password, Post Listing, និង Reveal Contact ពេលមានហានិភ័យ។ |
| `SEC-02` | **Anti-AI / Scraping, Rate Limit & Proxy IP (`A-08`)** | Redis Sliding Window Rate Limiting តាម Trusted Client IP + User ID (**ទុកចិត្ត `CF-Connecting-IP` / `X-Forwarded-For` តែពី `TRUSTED_PROXY_CIDRS` ប៉ុណ្ណោះ**); Clamp `limit <= 40`; Mask contact details; Deduplicate view counts។ |
| `SEC-03` | **Auth & Revocable Session Hardening (`A-01`, `A-03`)** | `Argon2id`; Short-lived Access Token + `token_version` check; Server-side `refresh_tokens` table + `10s` rotation leeway + reuse family revocation; Email Verification & Password Reset; BFF/Same-Root `HttpOnly; Secure; SameSite=Lax` cookie។ |
| `SEC-04` | **Anti-IDOR & Object-Level Auth** | គ្រប់ Mutation (រួមទាំង Attach `image_ids` Staged Media!) ត្រូវពិនិត្យ Ownership នៅ Server-side ជានិច្ច; ប្រើ `UUID` PKs។ |
| `SEC-05` | **Media Upload Sanitization (`A-07`)** | Magic Bytes check, HEIC safe handling, Decompression bomb limit, **Server Concurrency Semaphore**, **EXIF/GPS strip**, Pillow re-encode ជា `WebP`, `sha256` + `dhash`, Random UUID filename, Serve ពី R2/Separate origin (`X-Content-Type-Options: nosniff`)។ |
| `SEC-06` | **Injection / XSS / CSRF / Headers (`A-08`)** | ORM Parameterized Queries 100%, Strict Pydantic validation, `+855` E.164 phone & Telegram regex validation, Prohibited keywords check, React auto-escaping, CSRF protection (BFF/SameSite), Strict Headers (`CSP`, `HSTS`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`)។ |
| `SEC-07` | **Secrets & Config Management** | Zero secrets in Git; Env vars / Secret Manager; `.env.example`; Separate settings (`dev`, `staging`, `prod`); `DEBUG=False` & strict `ALLOWED_HOSTS`/`CORS`/`TRUSTED_PROXY_CIDRS` ក្នុង Prod។ |
| `SEC-08` | **Privacy & PII Protection** | Mask Phone/Telegram លើ public APIs; Strip GPS/EXIF ពីរូបភាព; មិនបង្ហាញ Email/IP ក្នុង Public Response; Log scrubbing (redact passwords, tokens, cookies, full phone numbers)។ |
| `SEC-09` | **Immutable Audit Log & Blocklist (`A-03`)** | Append-only `audit_logs` table + `blocked_identifiers` table; Structured JSON logging + Sentry ready + Suspicious spike alerts។ |

### ៥.៥ ភាពជឿជាក់ និង Health Checks (Reliability)
- Endpoints: `GET /api/v1/health/live` និង `GET /api/v1/health/ready` (DB/Cache check ដោយគ្មាន Credential/Stack Trace)។
- Automated daily database backups + PITR ក្នុង Production។
- Graceful degradation៖ បើ Redis Cache ដាច់ ប្រព័ន្ធ Fallback ទៅ Database ដោយមិនគាំង Feed។

---

## ៦. គំរូទិន្នន័យស្នូល (Core Data Model Overview — `v1.2.0-audited`)

| Model / Table | Primary Key | តួនាទី និង Columns សំខាន់ៗ |
|---|---|---|
| `users` | `UUID` | `email` (nullable unique for TG-only), `telegram_id` (nullable unique, `G-05`), `password_hash`, `role` (`member`/`moderator`/`admin`), `token_version` (int, `A-01`), `email_verified_at` (nullable, `A-03`), `tos_accepted_at` (`A-10`), `display_name`, `avatar_url`, `phone_e164` (private, `A-08`), `telegram_username` (private, `A-08`), `default_province_id`, `is_verified_contact`, `status` (`active`/`suspended`/`deleted`), `created_at` |
| `refresh_tokens` (`A-01`) | `UUID` | `user_id` (FK), `token_hash` (unique), `family_id` (UUID), `replaced_by_id` (nullable FK), `expires_at`, `revoked_at` (nullable), `created_at` |
| `categories` | `UUID` | `parent_id` (nullable FK), `slug` (unique), `name_km`, `name_en`, `icon`, `sort_order`, `attribute_schema` (JSONB), `is_active` |
| `locations` | `UUID` | `parent_id` (nullable FK), `level` (`province`/`district`/`commune`), `slug`, `name_km`, `name_en`, `sort_order` |
| `listings` | `UUID` | `short_code` (unique canonical URL id, `A-05`), `seller_id` (FK), `category_id` (FK), `location_id` (FK), `title`, `normalized_title` (`A-05`), `slug`, `description`, `search_text` (`A-05`, `G-03`), `price_amount` (Decimal), `currency` (`USD`/`KHR`), **`price_normalized_usd`** (`Decimal(12,2)`, `A-02`), `price_type` (`fixed`/`negotiable`/`free`), `allow_phone` (bool, `G-01`), `allow_telegram` (bool, `G-01`), `condition` (`new`/`used`/`refurbished`), `attributes` (JSONB), `status`, `view_count` (batch-updated, `A-06`), `contact_reveal_count`, `expires_at`, `published_at`, `sold_at`, `deleted_at` (soft delete), `created_at`, `updated_at` |
| `listing_images` | `UUID` | `uploader_id` (FK, `A-04`), `listing_id` (nullable FK, `A-04`), `status` (`staged`/`attached`, `A-04`), `storage_key_display`, `storage_key_thumb`, `sha256_hash`, **`dhash`** (64-bit hex, `A-07`), `width`, `height`, `size_bytes`, `sort_order`, `created_at` |
| `favorites` | `UUID` | `user_id` (FK), `listing_id` (FK), `created_at` — `UNIQUE(user_id, listing_id)` |
| `reports` | `UUID` | `listing_id` (FK), `reporter_id` (FK), `reason`, `details`, `status` (`open`/`reviewed`/`dismissed`), `reviewed_by_id` (nullable FK), `reviewed_at`, `created_at` — `UNIQUE(listing_id, reporter_id)` |
| `blocked_identifiers` (`A-03`) | `UUID` | `identifier_type` (`phone_e164`/`telegram_username`/`email_domain`), `value_normalized`, `value_hash` (unique per type), `reason`, `blocked_by_id` (FK), `expires_at` (nullable), `created_at` |
| `audit_logs` | `UUID` | `actor_id` (nullable FK), `action`, `target_type`, `target_id`, `reason`, `metadata` (JSONB), `ip_hash`, `created_at` (Append-only) |

> **Database Indexes សំខាន់ៗ:** Composite index `(status, published_at DESC, id DESC)` សម្រាប់ Cursor Feed; **`(status, category_id, location_id, price_normalized_usd, id DESC)`** សម្រាប់ Multi-Currency Filter/Sort (`A-02`); `GIN` index លើ `listings.attributes` (ដាក់ Conditional សម្រាប់ PostgreSQL តែប៉ុណ្ណោះ, `A-09`); `(status, created_at)` លើ `listing_images` សម្រាប់ Orphan Cleanup (`A-04`); `(seller_id, status, created_at DESC)` សម្រាប់ Seller Dashboard; `(dhash)` លើ `listing_images` (`A-07`); `(family_id)` លើ `refresh_tokens` (`A-01`)។

```mermaid
erDiagram
    USERS ||--o{ REFRESH_TOKENS : "owns"
    USERS ||--o{ LISTINGS : "posts"
    USERS ||--o{ LISTING_IMAGES : "uploads"
    USERS ||--o{ FAVORITES : "saves"
    USERS ||--o{ REPORTS : "submits"
    USERS ||--o{ BLOCKED_IDENTIFIERS : "blocks"
    USERS ||--o{ AUDIT_LOGS : "triggers"
    CATEGORIES ||--o{ CATEGORIES : "parent of"
    CATEGORIES ||--o{ LISTINGS : "classifies"
    LOCATIONS ||--o{ LOCATIONS : "parent of"
    LOCATIONS ||--o{ LISTINGS : "locates"
    LISTINGS ||--o{ LISTING_IMAGES : "has"
    LISTINGS ||--o{ FAVORITES : "saved in"
    LISTINGS ||--o{ REPORTS : "flagged by"
```

---

## ៧. សង្ខេប API Contract (`/api/v1/`)

| Module | Method | Endpoint | Auth | ការពិពណ៌នា |
|---|---|---|---|---|
| **auth** | `POST` | `/api/v1/auth/register` | Public | ចុះឈ្មោះសមាជិកថ្មី (ToS + Turnstile + Blocklist + Send verify email) |
| **auth** | `POST` | `/api/v1/auth/verify-email` | Public | ផ្ទៀងផ្ទាត់ Email Token (`A-03`) |
| **auth** | `POST` | `/api/v1/auth/resend-verification` | User/Public | ផ្ញើ Email ផ្ទៀងផ្ទាត់ឡើងវិញ (Rate limited, `A-03`) |
| **auth** | `POST` | `/api/v1/auth/forgot-password` | Public | ស្នើសុំ Reset Password Link (`A-03`, always `200` anti-enumeration) |
| **auth** | `POST` | `/api/v1/auth/reset-password` | Public | កំណត់ពាក្យសម្ងាត់ថ្មី & Revoke sessions (`A-01`, `A-03`) |
| **auth** | `POST` | `/api/v1/auth/telegram` | Public | 1-Tap Telegram Login (`HMAC-SHA256`, `auth_date <= 300s`, `G-05`) |
| **auth** | `POST` | `/api/v1/auth/login` | Public | ចូលប្រើ (Issue Access + DB-backed Rotating Refresh Cookie) |
| **auth** | `POST` | `/api/v1/auth/refresh` | Cookie | Rotate Refresh Token (`10s` Grace Window, `A-01`) |
| **auth** | `POST` | `/api/v1/auth/logout` | User | Revoke Refresh Token + Increment `token_version` (`A-01`) |
| **auth** | `GET/PATCH/DELETE` | `/api/v1/users/me` | User | មើល / កែប្រែប្រវត្តិរូប / លុបគណនី Anonymize PII (`G-08`) |
| **auth** | `GET` | `/api/v1/sellers/{id}` | Public | ប្រវត្តិរូបសាធារណៈ & Trust Signals អ្នកលក់ |
| **categories** | `GET` | `/api/v1/categories/` | Public | បញ្ជី Categories + Subcategories + Attribute Schema |
| **locations** | `GET` | `/api/v1/locations/` | Public | បញ្ជី 25 រាជធានី/ខេត្ត និងស្រុក/ខណ្ឌ |
| **listings** | `GET` | `/api/v1/listings/` | Public | Feed / Search / Filter (`price_normalized_usd`, Cursor, limit `<= 40`) |
| **listings** | `GET` | `/api/v1/listings/{short_code_or_id}` | Public | Pure Read ព័ត៌មានលម្អិតទំនិញ (គ្មាន DB Write, គ្មាន Plain Contact PII) |
| **listings** | `POST` | `/api/v1/listings/{id}/view` | Public | Buffered View Counter (15-min IP-hash dedupe, `A-06`) |
| **listings** | `POST` | `/api/v1/listings/` | Verified User | បង្កើតទំនិញ + Attach staged `image_ids` + Anti-spam/Keyword check |
| **listings** | `PATCH` | `/api/v1/listings/{id}` | Owner | កែប្រែទំនិញ (Object-level auth) |
| **listings** | `DELETE` | `/api/v1/listings/{id}` | Owner/Mod | Soft Delete ទំនិញ |
| **listings** | `POST` | `/api/v1/listings/{id}/mark-sold` | Owner | 1-Click Mark as Sold |
| **listings** | `POST` | `/api/v1/listings/{id}/renew` | Owner | 1-Click Renew ទំនិញផុតកំណត់ |
| **listings** | `POST` | `/api/v1/listings/{id}/reveal-contact` | Public* | បង្ហាញ Phone/Telegram (*Rate limit + optional Turnstile) |
| **listings** | `GET` | `/api/v1/me/listings/` | User | ទំនិញទាំងអស់របស់ខ្ញុំ (Filter តាម status) |
| **media** | `POST` | `/api/v1/media/upload` | User | Staged Upload (HEIC/Magic bytes/EXIF strip/WebP/`dHash`, `A-04`, `A-07`) |
| **media** | `PATCH` | `/api/v1/listings/{id}/images/reorder` | Owner | ប្តូរលំដាប់រូបភាព និង Cover |
| **media** | `DELETE` | `/api/v1/media/{image_id}` | Owner | លុបរូបភាព (`staged` ឬ `attached` របស់ខ្លួន) |
| **favorites** | `GET` | `/api/v1/me/favorites/` | User | បញ្ជីទំនិញដែលបានរក្សាទុក |
| **favorites** | `POST/DELETE` | `/api/v1/listings/{id}/favorite` | User | Save / Unsave ទំនិញ |
| **reports** | `POST` | `/api/v1/listings/{id}/report` | User | រាយការណ៍ទំនិញមិនប្រក្រតី (Unique per user) |
| **moderation** | `GET` | `/api/v1/admin/reports` | Mod/Admin | Queue ទំនិញត្រូវ Report |
| **moderation** | `POST` | `/api/v1/admin/listings/{id}/action` | Mod/Admin | Restore / Hide / Remove + Audit Log |
| **moderation** | `GET/POST/DELETE` | `/api/v1/admin/blocklist` | Mod/Admin | គ្រប់គ្រង `blocked_identifiers` (`A-03`) + Audit Log |
| **health** | `GET` | `/api/v1/health/live` | Public | Liveness check |
| **health** | `GET` | `/api/v1/health/ready` | Public | Readiness check (DB/Cache) |

---

## ៨. ទំព័រសំខាន់ៗ និងលំហូរអ្នកប្រើប្រាស់ (UI/UX Sitemap & Core User Flows)

### ៨.១ Sitemap
1. **Home Feed (`/`):** Search bar + Category strip + Location filter + Infinite/Load-more Product Grid (2 columns លើ Mobile, 4–5 columns លើ Desktop)។
2. **Search & Category (`/search`, `/c/[slug]`):** Filter Drawer (Mobile) / Sidebar (Desktop), Sort selector (`price_normalized_usd`), Active filter chips។
3. **Listing Detail (`/l/[slug]-[short_code]`):** Image Gallery Swipeable, Price (USD + optional KHR ref) + Condition + Location, Attributes table, Masked Contact Reveal (Phone + Telegram), Seller Trust Card, Anti-Scam Safety Banner, Report button, Related Listings, Fire `POST /view` async។
4. **Post / Edit Listing (`/sell`, `/listings/[id]/edit`):** Step-by-step Mobile-friendly Form (1. Staged Photo Upload via `POST /api/v1/media/upload` + client HEIC/WebP compress -> 2. Category & Dynamic Fields -> 3. Title/Price/Description -> 4. Location & Publish) -> **Post-Publish 1-Click Share Card** (`Telegram / Facebook / Copy Link`, `A-10`)។
5. **Seller Dashboard (`/me/listings`):** Tabs (`Active`, `Sold`, `Expired`, `Draft/Hidden`) ជាមួយ Quick Actions (`Mark Sold`, `Renew`, `Edit`, `Delete`, `Share`)។
6. **Saved Items (`/me/favorites`):** ទំនិញដែលបានរក្សាទុក។
7. **Public Seller Profile (`/u/[id]`):** Trust Card, Active & Sold Listings របស់អ្នកលក់។
8. **Auth (`/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`):** Form ស្អាត រហ័ស គាំទ្រ KH/EN + ToS checkbox + Verify email banner។
9. **Admin / Moderation (`/admin/`):** Django Admin (Hardened URL path ក្នុង Production) សម្រាប់ Moderation Queue, `blocked_identifiers`, Categories, Locations, Users, Audit Logs។
10. **Legal & Safety (`/terms`, `/privacy`, `/safety`, `G-08`):** ទំព័រ ២ ភាសាបញ្ជាក់ **Cambodia E-Commerce Intermediary Disclaimer** (Mekong ភ្ជាប់អ្នកទិញ-អ្នកលក់ដោយផ្ទាល់ មិនទទួលប្រាក់កក់នៅ Phase 1 និងព្រមានពីការបន្លំជាបុគ្គលិក Mekong)។

### ៨.២ គោលការណ៍ Mobile-First UX & Data Seeding (`G-04`, `G-07`, `G-08`)
- Bottom Navigation Bar លើ Mobile (`Home`, `Search`, `+ Sell`, `Saved`, `Profile`)។
- Touch targets អប្បបរមា `44×44px` និង Khmer Body Font `15px–16px` (`line-height: 1.7`, unclipped padding សម្រាប់ស្រៈ/ជើងអក្សរខ្មែរ, `G-07`)។
- **In-App WebView Compatibility (`G-04`):** `<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif">`, progressive Copy-Link fallback, និង resilient Telegram/Phone deep links។
- Skeleton loading states, Optimistic UI សម្រាប់ Save/Favorite, និង Empty/Error states ជាភាសាខ្មែរច្បាស់លាស់។
- **Separated Seed Commands (`G-08`):** `seed_reference` (25 ខេត្ត/រាជធានី + 8 Categories — សុវត្ថិភាពសម្រាប់ Production) ដាច់ពី `seed_demo` (ទំនិញគំរូ KH/EN 30–50 មុខសម្រាប់តេស្ត UI លើ Local — **Hard-blocked ពេល `DEBUG=False`**)។

---

## ៩. ចំណុចត្រូវបញ្ជាក់មុនចាប់ផ្តើមសរសេរកូដ (Pre-Build Sign-Off Checklist)

សូមពិនិត្យ និងបញ្ជាក់ចំណុចទាំង ៥ ខាងក្រោមមុនពេលយើងចាប់ផ្តើមសាងសង់ **Phase 1 MVP**៖

1. **រូបិយប័ណ្ណលំនាំដើម (Currency Display):**
   - ជម្រើស A *(ណែនាំ)*: គាំទ្រ **USD (`$`)** ជាលំនាំដើម + អាចប្តូរ/បង្ហាញ **KHR (`៛`)** តាមអត្រាយោង (`1 USD = 4,100 KHR`, Sort/Filter លើ `price_normalized_usd`)។
   - ជម្រើស B: USD តែមួយគត់ក្នុង Phase 1។
2. **វិធី Login សម្រាប់ Phase 1 MVP:**
   - ជម្រើស A *(ណែនាំ)*: **Email + Password + Email Verification + Reset Password** (ConsoleEmailAdapter ពេល Dev) + ត្រៀម Slot សម្រាប់ **Telegram Login / Google OAuth**។
   - ជម្រើស B: បង្ខំឱ្យមាន Google/Telegram OAuth តាំងពីថ្ងៃដំបូង។
3. **វិសាលភាពប្រភេទទំនិញដំបូង (Launch Niche vs General):**
   - ជម្រើស A *(ណែនាំ)*: ដាក់ **8 Core Categories** ក្នុងប្រព័ន្ធស្រាប់ ប៉ុន្តែពេលធ្វើ Marketing ដំបូងផ្តោត 1–2 វិស័យខ្លាំង។
   - ជម្រើស B: បើកតែ 1–2 Categories ប៉ុណ្ណោះក្នុង Phase 1។
4. **មធ្យោបាយទំនាក់ទំនងអ្នកលក់ (Contact Channels):**
   - ជម្រើស A *(ណែនាំ)*: **Phone Call (`+855`) + Telegram Deep Link** (Masked behind Click-to-Reveal)។
   - ជម្រើស B: បន្ថែម Facebook Messenger Link ផងដែរ។
5. **អត្រា Auto-Expire & Report Auto-Hide:**
   - តើ **30 ថ្ងៃ** Auto-Expire (Free 1-Click Renew) និង **5 Unique Reports** Auto-Hide សមស្របហើយឬនៅ?
6. **ទិសដៅ UI/UX Design (`G-07`):**
   - **[LOCKED DEFAULT]** **Preset 1 (`river-teal`: `#0F766E + #B45309`)** ជា Official Default Theme សម្រាប់ Phase 1 MVP, ដោយរក្សាទុក **Preset 2 (`retail-giant`: `#232F3E + #C8371D / #C2410C + #FF9900`)** ក្នុង `tokens.css` សម្រាប់ប្តូរតាម `data-theme="retail-giant"` ភ្លាមៗ — ទាំងពីរប្រើ `60-30-10` Rule & **`Hybrid A+B`** (`1:1` cards + Smart Spec Chips) ក្នុង [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) (`v1.1.0-promax`)។

---

## ១០. កំណត់ត្រាកែប្រែ Audit & Gap-Closure (`v1.0.0` -> `v1.2.0-audited`)

### `v1.0.0` -> `v1.1.0-audited` (`A-01`–`A-10`)
| កូដ | កម្រិត | ការកែលម្អដែលបានបញ្ចូល |
|---|---|---|
| `A-01` | Critical/High | បន្ថែម `refresh_tokens`, `users.token_version`, `10s` rotation grace window, និង Next.js BFF Auth Proxy / Same-Root cookie strategy។ |
| `A-02` | Critical/High | បន្ថែម `price_normalized_usd` និង Index សម្រាប់ Sort/Filter/Cursor ត្រឹមត្រូវរវាង `USD` និង `KHR`។ |
| `A-03` | Critical/High | បន្ថែម Email Verification, Forgot/Reset Password (`EmailAdapter`), និង Table `blocked_identifiers` ទប់ស្កាត់ Scammer ប្រើលេខ/Telegram ដដែល។ |
| `A-04` | Critical/High | ប្តូរ Upload API ទៅ Staged Upload (`POST /api/v1/media/upload`) ផ្គូផ្គង Step-1 Photo UI + Daily `cleanup_orphan_media` job។ |
| `A-05` | Medium | បន្ថែម `normalize_khmer_text()` (NFC + strip `U+200B..U+200D`, `U+FEFF`) និង Canonical URL `/l/[slug]-[short_code]`។ |
| `A-06` | Medium | ហាម DB Write ក្នុង `GET` listing; បន្ថែម `POST /api/v1/listings/{id}/view` deduplicated 15-min & batch flush។ |
| `A-07` | Medium | គាំទ្រ iPhone `HEIC/HEIF`, Server Concurrency Semaphore, និង 64-bit Perceptual Hash `dhash` លើ `listing_images`។ |
| `A-08` | Medium | `+855` E.164 normalization, Strict Telegram Regex, និង Trusted Proxy CIDR enforcement សម្រាប់ `CF-Connecting-IP`។ |
| `A-09` | Medium | Pin `Django>=5.2.8,<5.3` (Python 3.14 support), ORM-only `JSONField` queries, Conditional `GinIndex`, និង PostgreSQL 16 + Redis 7 CI Parity (មើល `ARCHITECTURE.md`)។ |
| `A-10` | Medium | ToS checkbox, Prohibited Items Keyword Filter (Gambling/Casino/Illegal), និង 1-Click Post-Publish Share Card (`Telegram / Facebook / Copy Link`)។ |

### `v1.1.0-audited` -> `v1.2.0-audited` (`G-01`–`G-08`)
| កូដ | វិស័យ | ការកែលម្អដែលបានបញ្ចូល |
|---|---|---|
| `G-01` | Logic / UX | បង្ខំយ៉ាងហោចណាស់ ១ មធ្យោបាយទាក់ទងមុន Publish + Per-listing `allow_phone` / `allow_telegram` toggles។ |
| `G-02` | Security | Anti-Bait-and-Switch៖ រត់ Keyword/Price/Contact/`dHash` check លើ `PATCH`, Lock top-level `category_id` ក្រោយ Publish, Audit log ពេលកែ Title ឬ Price `> 50%`។ |
| `G-03` | Khmer / Search | បម្លែងលេខខ្មែរ `០-៩ -> 0-9`, កំណត់ `KHR >= 1,000 ៛`, និង Bilingual Brand Aliases (`Prius <-> ព្រុស`, `iPhone <-> អាយហ្វូន`) ក្នុង `search_text`។ |
| `G-04` | WebView UX | WebView-safe file picker (`accept` MIME types), Copy-Link fallback, និង resilient Telegram/Phone deep links សម្រាប់ Facebook/Telegram In-App Browser។ |
| `G-05` | Auth / Growth | បើក **1-Tap Telegram Login Widget** (`$0`, `HMAC-SHA256`, `auth_date <= 300s`, `telegram_id`) តាំងពី Phase 1 រួមជាមួយ Email Verification។ |
| `G-06` | Ops | បន្ថែម `AdminAlertAdapter` (`ConsoleAlertAdapter` / `TelegramBotAlertAdapter`) ជូនដំណឹង Solo-Founder ភ្លាមៗពេលមាន Report Auto-Hide ឬ Security Alert។ |
| `G-07` | UI / Design | Three-Layer Design Tokens (`Primitive -> Semantic -> Component`), Light-first outdoor readability, និង Khmer Body `15–16px` / `line-height: 1.7`។ |
| `G-08` | Legal / Dev | ទំព័រ `/terms`, `/privacy`, `/safety` (Intermediary Disclaimer), Self-service `DELETE /api/v1/users/me` (PII Anonymization), និងបំបែក `seed_reference` ពី prod-blocked `seed_demo`។ |
