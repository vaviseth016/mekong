# Mekong (មេគង្គ) — Tier 1 Deployment Guide (`$0/month` Free Staging & Pilot)

> **គោលដៅ:** ដាក់ **Mekong (មេគង្គ)** ឡើងអ៊ីនធឺណិតពិត (HTTPS, Region Singapore, Ping ទាបពីកម្ពុជា) ដោយចំណាយ **`$0/ខែ`** សម្រាប់ Staging, Demo និង Beta Test ដំបូង ហើយងាយស្រួល Upgrade ទៅ Production (`~$6–$10/ខែ`)។

---

## ស្ថាបត្យកម្ម Free Tier (`$0/month`)

| ផ្នែក | សេវា | Region | តម្លៃ/ខែ |
|---|---|---|---:|
| **CI/CD** | GitHub + GitHub Actions (`ci.yml`, Postgres 16 + Redis 7) | Global | `$0` |
| **Frontend (`Next.js 15`)** | Vercel Hobby ([vercel.json](../frontend/vercel.json)) | Singapore (`sin1`) | `$0` |
| **Backend (`Django 5.2 + Gunicorn`)** | Render Free Docker ([render.yaml](../render.yaml)) | Singapore | `$0` |
| **Database (`PostgreSQL 16`)** | Neon Free (0.5 GB, SSL required) | Singapore | `$0` |
| **Cache / Rate Limit (`Redis 7`)** | Upstash Redis Free (`rediss://...`) | Singapore | `$0` |
| **Media (`WebP`)** | Cloudflare R2 Free (10 GB, **0 egress fee**) | APAC | `$0` |
| **Anti-Bot / Email / Alerts** | Cloudflare Turnstile + Resend (3,000/mo) + Telegram `@BotFather` | Global | `$0` |

> **ចំណាំអំពី Render Free:** សេវា Backend នឹង Sleep ក្រោយគ្មានអ្នកចូល 15 នាទី (request ដំបូងភ្ញាក់វិញ ~30–50 វិនាទី)។ ពេលចង់ឱ្យ 24/7 គ្មាន Sleep សូម Upgrade តែ Render ទៅ Starter (`$7/ខែ`) ឬ Railway Hobby (`~$5/ខែ`)។

---

## ជំហានទី ១ — Push កូដឡើង GitHub

```powershell
cd D:\Python\mekong
git init
git branch -M main
git add .
git commit -m "chore: Mekong Phase 1 MVP complete and free-tier deploy ready"
git remote add origin https://github.com/<YOUR_USERNAME>/mekong.git
git push -u origin main
```

- ចូល GitHub → Tab **Actions** ហើយពិនិត្យថា [.github/workflows/ci.yml](../.github/workflows/ci.yml) ជាប់ពណ៌បៃតងទាំង Backend (PostgreSQL 16 + Redis 7) និង Frontend (`typecheck` + `build`)។

---

## ជំហានទី ២ — បង្កើត Database (Neon) និង Redis (Upstash)

### ២.១ Neon PostgreSQL 16 (Singapore)
1. ចូល [neon.tech](https://neon.tech) → Create Project → Region: **AWS Asia Pacific (Singapore)** → PostgreSQL **16**។
2. Copy Connection String (ត្រូវមាន `?sslmode=require` នៅចុង)៖
   ```text
   postgresql://USER:PASSWORD@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```
   *(ប្រព័ន្ធ [base.py](../backend/config/settings/base.py) បានគាំទ្រ `?sslmode=require` រួចស្រេច)*

### ២.២ Upstash Redis 7 (Singapore)
1. ចូល [upstash.com](https://upstash.com) → Create Database → Region: **Singapore (`ap-southeast-1`)**។
2. Copy Redis URL (`rediss://...` — TLS)៖
   ```text
   rediss://default:PASSWORD@xxxx.upstash.io:6379
   ```

---

## ជំហានទី ៣ — បង្កើត Cloudflare R2 Bucket សម្រាប់រូបភាព WebP

1. ចូល [dash.cloudflare.com](https://dash.cloudflare.com) → **R2 Object Storage** *(តម្រូវភ្ជាប់កាត verify ប៉ុន្តែមិនកាត់លុយក្នុង Free 10 GB)*។
2. Create bucket ឈ្មោះ **`mekong-media`** (Location: APAC)។
3. ចូល Bucket **Settings** → បើក **Public Access (`R2.dev subdomain`)** រួច Copy URL (`https://pub-xxxx.r2.dev`)។
4. ចូល **Manage R2 API Tokens** → Create API Token (Object Read & Write សម្រាប់ `mekong-media`) រួចកត់ទុក៖
   - `R2_ACCOUNT_ID`
   - `R2_ACCESS_KEY_ID`
   - `R2_SECRET_ACCESS_KEY`
   - `R2_PUBLIC_BASE_URL` (`https://pub-xxxx.r2.dev`)

---

## ជំហានទី ៤ — Deploy Backend លើ Render Free (Singapore)

1. ចូល [render.com](https://render.com) → **New** → **Blueprint** → ភ្ជាប់ GitHub repo `mekong` *(Render នឹងអាន [render.yaml](../render.yaml) ស្វ័យប្រវត្តិ)*។
2. បំពេញ Environment Variables ដែលមាន `sync: false`៖

| Variable | តម្លៃគំរូ |
|---|---|
| `DATABASE_URL` | Neon URL (`postgresql://...?sslmode=require`) |
| `REDIS_URL` | Upstash URL (`rediss://default:...@...upstash.io:6379`) |
| `ALLOWED_HOSTS` | `mekong-api.onrender.com` *(ដក `https://` ចេញ)* |
| `CORS_ALLOWED_ORIGINS` | `https://mekong.vercel.app` *(Update ក្រោយ Deploy Vercel)* |
| `CSRF_TRUSTED_ORIGINS` | `https://mekong-api.onrender.com,https://mekong.vercel.app` |
| `NEXT_PUBLIC_SITE_URL` | `https://mekong.vercel.app` |
| `R2_ACCOUNT_ID` | Account ID ពី Cloudflare |
| `R2_ACCESS_KEY_ID` | Access Key ពី Cloudflare R2 |
| `R2_SECRET_ACCESS_KEY` | Secret Key ពី Cloudflare R2 |
| `R2_PUBLIC_BASE_URL` | `https://pub-xxxx.r2.dev` |

3. រង់ចាំ Deploy ចប់ (`entrypoint.sh` នឹងរត់ `migrate` + `seed_reference` + `gunicorn` ស្វ័យប្រវត្តិ)។
4. ផ្ទៀងផ្ទាត់ Health Check ៖
   - `https://<YOUR-RENDER-URL>/api/v1/health/ready` → ត្រូវឆ្លើយ `200 {"status": "ready"}`
5. បង្កើត Production Super Admin (តាម Render Dashboard → **Shell** ឬ local CLI ភ្ជាប់ `DATABASE_URL`)៖
   ```bash
   python manage.py createsuperuser
   ```
   *(កុំរត់ `seed_demo` ក្នុង Production — ប្រព័ន្ធបាន Hard-block ពេល `DEBUG=False` តាម `G-08`)*

---

## ជំហានទី ៥ — Deploy Frontend លើ Vercel Hobby (`sin1`)

1. ចូល [vercel.com](https://vercel.com) → **Add New Project** → Import GitHub repo `mekong`។
2. កំណត់ **Root Directory = `frontend`** (Vercel នឹងរកឃើញ [vercel.json](../frontend/vercel.json) `sin1` ស្វ័យប្រវត្តិ)។
3. បន្ថែម Environment Variables៖

| Variable | តម្លៃគំរូ |
|---|---|
| `INTERNAL_API_ORIGIN` | `https://mekong-api.onrender.com` *(គ្មាន `/api/v1` និងគ្មាន `/` ខាងចុង)* |
| `NEXT_PUBLIC_API_URL` | `https://mekong-api.onrender.com/api/v1` |
| `NEXT_PUBLIC_SITE_URL` | `https://mekong.vercel.app` |
| `NEXT_PUBLIC_THEME` | `river-teal` *(ឬ `retail-giant`)* |
| `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` | *(Optional — ឈ្មោះ Bot គ្មាន `@` ពី `@BotFather`)* |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | *(Optional — បើបើក `CAPTCHA_BACKEND=turnstile`)* |

4. ចុច **Deploy** → យក URL ពិតរបស់ Vercel (ឧ. `https://mekong-xxx.vercel.app`) ទៅ Update `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, និង `NEXT_PUBLIC_SITE_URL` លើ Render រួច Redeploy Render។

---

## ជំហានទី ៦ — Post-Deploy Smoke Test Checklist

- [ ] បើក `https://<vercel-url>` → ផ្ទុក Homepage ស្អាត (`river-teal`), គ្មាន error ក្នុង Console
- [ ] ប្តូរភាសា **KM ↔ EN** និង **Light ↔ Dark** Mode → Refresh ហើយនៅដដែល
- [ ] ចូល Django Admin `https://<render-url>/admin/` → Login បានដោយគ្មាន CSRF 403
- [ ] ចុះឈ្មោះគណនី / Verify (ពិនិត្យ Render logs បើប្រើ `EMAIL_BACKEND=console`) ឬប្រើ Telegram Login
- [ ] Upload រូបភាពក្នុង `/sell` → ផ្ទៀងផ្ទាត់ URL រូបភាពមកពី `https://pub-xxxx.r2.dev/...webp`
- [ ] តេស្ត **`បង្ហាញលេខទាក់ទង`** លើ `/l/[slug]` និងស្វែងរក `ព្រុស` / `iPhone`
- [ ] បើក `/robots.txt` និង `/sitemap.xml` → ឆ្លើយ HTTP `200`

---

## ជំហានទី ៧ — Upgrade Path ទៅ Production ពេញលេញ (`~$6–$10/ខែ`)
- Upgrade Render `plan: free` → `starter` (`$7/ខែ`) ឬផ្លាស់ Backend ទៅ Railway Hobby (`~$5/ខែ`) ដើម្បីកុំឱ្យ Sleep 15 នាទី។
- ទិញ Domain ផ្ទាល់ខ្លួន (`mekong.app` / `mekong.com` `~$10–$15/ឆ្នាំ`) → ភ្ជាប់តាម Cloudflare DNS + Custom Domain (`api.mekong.app` & `mekong.app`)។
- បើក `CAPTCHA_BACKEND=turnstile`, `EMAIL_BACKEND=smtp` (Resend), និង `ADMIN_ALERT_BACKEND=telegram`។
- កំណត់ GitHub Actions/External cron ហៅប្រចាំថ្ងៃ៖ `expire_listings`, `flush_view_counts`, និង `cleanup_orphan_media`។
