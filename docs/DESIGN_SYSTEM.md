# Mekong (មេគង្គ) — Master Design System (`v2.0.0-pure-emerald`)

> **កំណែឯកសារ (Version):** `v2.0.0-pure-emerald`  
> **កាលបរិច្ឆេទ:** `2026-12-30`  
> **បង្កើតដោយ:** `ui-ux-pro-max` + `design-system` + `ui-styling` + `brand`  
> **ស្ថានភាព:** **USER-LOCKED Official Default** — **Mekong Signature v2 (`river-teal`, Pure Emerald `v2.0.0-pure-emerald`)** + **`Kantumruy Pro`** / `Inter` (75% Neutral `#F5F6F8`/`#FFFFFF`/`#1F2937`, 20% Deep Mekong Emerald `#065F46`, 3% Crimson Red `#CC1D1D` prices/sale/unread/destructive, 2% Angkor Gold `#FCD34D`/`#D97706` wave/stars/Top Shop — **Zero orange/amber CTAs**, `31/31` WCAG AA PASS); **Optional Alternates Preserved in `tokens.css`:** `retail-giant` & `lazada` (switchable via `data-theme`)  
> **ឯកសារពាក់ព័ន្ធ:** [REQUIREMENTS.md](./REQUIREMENTS.md) | [ARCHITECTURE.md](./ARCHITECTURE.md) | [AGENTS.md](../AGENTS.md)

---

## ១. អត្តសញ្ញាណ Brand & ទិសដៅ UI/UX (Brand Identity & Direction)

### ១.១ ទិសដៅគោល (Recommended Default): **Hybrid A+B — "Mekong River Trust + Smart JSONB Spec Chips"**
- **ពី Option A (`Mekong River Trust`):** អត្តសញ្ញាណពណ៌ **Deep Teal (`#0F766E`) + Amber-700 (`#B45309`)** ខុសប្លែកពី Facebook (Blue) និង Khmer24 (Light Blue) ផ្ដល់អារម្មណ៍ស្អាត មានទំនុកចិត្តខ្ពស់ និងកាតរូបភាព `1:1` (`aspect-square`) ស្រាលភ្លែក។
- **ពី Option B (`Structured Super-Classifieds`):** បន្ថែម **Smart JSONB Spec Chips** លើកាតទំនិញសម្រាប់តែប្រភេទដែលត្រូវប្រៀបធៀបលក្ខណៈបច្ចេកទេស (`Vehicles`: `2024 • 4,200 km`, `Phones`: `256GB • ថ្ម 96%`, `Real Estate`: `48 m² • ជាន់ទី 14`) — ដកចេញសម្រាប់ទំនិញទូទៅ ដើម្បីរក្សាភាពស្អាត និងកុំឱ្យរញ៉េរញ៉ៃ។
- **Light-First Outdoor Readability:** ប្រើ Light Theme ជាលំនាំដើម (សមបំផុតសម្រាប់អ្នកប្រើទូរស័ព្ទក្រៅពន្លឺថ្ងៃនៅកម្ពុជា) និងមាន Dark Theme (`.dark`) ដែលផ្ទៀងផ្ទាត់ Contrast `>= 4.5:1` ដាច់ដោយឡែក។

### ១.២ និមិត្តសញ្ញា Mekong Official Vector Brand Mark (SVG Spec)
- **គំនិត:** អក្សរ `M` រាងធរណីមាត្ររឹងមាំ លាយជាមួយខ្សែរលកទន្លេមេគង្គ (តំណាងឱ្យ *"ទំនិញហូរសម្បូរបែប និងទំនុកចិត្ត"*)។
- **ViewBox:** `0 0 40 40` (Vector SVG សុទ្ធ មិនប្រើ Raster PNG ឡើយ)។
- **Clear Space:** អប្បបរមា `0.25 ×` នៃកម្ពស់ Logo ជុំវិញគ្រប់ជ្រុង។
- **Variants:**
  - *Light Surface:* Rounded-square `#0F766E` (`rx="10"`), white geometric `M` + subtle wave `#99F6E4`។
  - *Dark Surface:* Rounded-square `#2DD4BF`, deep teal `M` `#042F2E` + wave `#0F766E`។

```svg
<svg viewBox="0 0 40 40" width="40" height="40" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Mekong">
  <rect width="40" height="40" rx="10" fill="#0F766E"/>
  <path d="M9 28V13.5L20 23L31 13.5V28" fill="none" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M9 31.5C13 29.2 16.5 33.2 20 31C23.5 28.8 27 32.8 31 30.5" fill="none" stroke="#99F6E4" stroke-width="2.2" stroke-linecap="round"/>
</svg>
```

### ១.៣ Token Presets សម្រាប់ជម្រើសទាំងអស់ (Theme Presets — Switchable via `data-theme`)
| Preset | `data-theme` | Header / Primary | CTA / Price | Card Aspect | Nav Pattern |
|---|---|---|---|---|---|
| **Preset 1: Mekong Signature v2 — Pure Emerald** *(USER-LOCKED Official Default)* | `river-teal` *(default)* | Header `#FFFFFF` / Wordmark & Primary `#065F46` (Emerald-800) | CTA `#065F46` / Price & Sale `#CC1D1D` / Gold `#FCD34D` (`#D97706` stroke) | `1:1` + Smart Spec Chips | 5-tab Fixed Bottom Nav |
| **Preset 2: Retail Giant** *(Optional Alternate — B2C/SEA Giants)* | `retail-giant` | Header `#232F3E` (Deep Navy) | CTA `#C8371D` / Price `#C2410C` + Wave `#FF9900` | `1:1` + Smart Spec Chips | 5-tab Fixed Bottom Nav |
| **Preset 3: Lazada Signature** *(Optional Alternate)* | `lazada` | Primary `#0F146D` (Indigo) + Pink `#FF2FB8` | CTA `#F85606` / Price `#F57224` | `1:1` + Smart Spec Chips | 5-tab Fixed Bottom Nav |
| **Option B (`Structured Cobalt`)** | `cobalt` | `#1D4ED8` (Blue-700) | `#047857` (Emerald-700) | `4:3` + 8-Cat Matrix + Spec Chips | 5-tab Fixed Bottom Nav |
| **Option C (`Neo-Bazaar Minimal`)** | `obsidian` | `#0F172A` (Slate-900) | `#10B981` (Emerald-500, fg `#052E16`) | `4:5` Portrait Visual Cards | Floating Glass Pill Nav |

### ១.៤ Preset 2 Official Vector Brand Mark — Retail Giant Variant (`data-theme="retail-giant"`)
- **គំនិត:** ផ្សំ **Deep Navy (`#232F3E`)** + **Flame Red-Orange (`#C8371D`)** + **Sunrise Gold Wave (`#FF9900`)** តាមរូបមន្ត **Amazon / Shopee / Alibaba / Lazada / Carousell** ដោយរក្សាអត្តសញ្ញាណទន្លេមេគង្គ (`M` + river smile wave)។

```svg
<svg viewBox="0 0 40 40" width="40" height="40" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Mekong Retail Giant">
  <rect width="40" height="40" rx="10" fill="#C8371D"/>
  <path d="M9 28V13.5L20 23L31 13.5V28" fill="none" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M9 31.5C13 29.2 16.5 33.2 20 31C23.5 28.8 27 32.8 31 30.5" fill="none" stroke="#FF9900" stroke-width="2.4" stroke-linecap="round"/>
</svg>
```

---

## ២. Three-Layer Design Tokens & WCAG 2.1 AA Contrast Audit (`G-07`)

> **ការកែតម្រូវសំខាន់ពី `ui-ux-pro-max` Audit:** ពណ៌ Warm Amber `#D97706` ជាមួយអក្សរស `#FFFFFF` មាន Contrast ត្រឹម `3.19:1` (ធ្លាក់ WCAG AA `4.5:1` សម្រាប់អក្សរទំហំធម្មតា)។ ដូច្នេះយើងកែ CTA Primary ទៅ **`#B45309` (Amber-700)** ដែលមាន Contrast **`5.02:1` (PASS AA)** និង Hover **`#92400E` (`7.18:1` AAA)**។

### ២.០ Locked `60-30-10` Marketplace Color Rule & Von Restorff CTA
*(រូបមន្តពណ៌ទី ១ — បំផុសពី C2C leaders: Vinted `#007782`, OfferUp `#00A87E`, OLX `#002F34`)*
- **`60%` Neutral Surfaces (`#FFFFFF` cards + `#F8FAFC` background):** រក្សាផ្ទៃស/ប្រផេះភ្លឺស្អាត ដើម្បីកុំឱ្យដណ្តើមពណ៌រូបថតទំនិញរបស់អ្នកលក់។
- **`30%` Structural Typography & Borders (`#0F172A`, `#475569`, `#E2E8F0` / `#CBD5E1`):** បង្កើតភាពថ្លៃថ្នូរ ទំនុកចិត្ត និងងាយអានក្រៅពន្លឺថ្ងៃ។
- **`10%` Brand & Conversion Accents:**
  - **`#0F766E` (Mekong Teal):** Logo, តម្លៃ, Active Category/Filter chips, និង Primary Links។
  - **`#B45309` (Amber-700):** ប្រើដាច់ដោយឡែកតែលើ Primary Conversion CTAs (**`+ ដាក់លក់`** និង **`បង្ហាញលេខទាក់ទង`**) តាមគោលការណ៍ Von Restorff ដើម្បីទាក់ភ្នែកចុចភ្លាមៗ។

### ២.១ Verified Color Pairs Matrix (Light & Dark Parity)

#### Light Theme (Default — Outdoor Cambodia Readability)
| Semantic Token | Hex | Foreground / On-Color | Contrast Ratio | WCAG Status |
|---|---|---|---:|:---:|
| `--color-primary` | `#0F766E` | `#FFFFFF` | `5.49:1` | AA |
| `--color-primary-hover` | `#115E59` | `#FFFFFF` | `7.39:1` | AAA |
| `--color-cta` | `#B45309` | `#FFFFFF` | `5.02:1` | AA |
| `--color-cta-hover` | `#92400E` | `#FFFFFF` | `7.18:1` | AAA |
| `--color-verified` | `#047857` | `#FFFFFF` | `5.48:1` | AA |
| `--color-verified-soft` | `#ECFDF5` | `#065F46` | `8.35:1` | AAA |
| `--color-telegram` | `#0369A1` | `#FFFFFF` | `5.93:1` | AA |
| `--color-warning-surface` | `#FFFBEB` | `#92400E` (border `#F59E0B`) | `6.85:1` | AA |
| `--color-destructive` | `#DC2626` | `#FFFFFF` | `4.83:1` | AA |
| `--color-background` | `#F8FAFC` | `#0F172A` | `17.4:1` | AAA |
| `--color-card` | `#FFFFFF` | `#0F172A` | `21.0:1` | AAA |
| `--color-muted` | `#F1F5F9` | `#475569` | `7.05:1` | AAA |
| `--color-border` | `#CBD5E1` / `#E2E8F0` | UI boundaries | `>= 3:1` (focus/input) | AA UI |

#### Dark Theme (`.dark` Parity)
| Semantic Token | Hex | Foreground / On-Color | Contrast Ratio | WCAG Status |
|---|---|---|---:|:---:|
| `--color-background` | `#0B1120` | `#F8FAFC` | `16.8:1` | AAA |
| `--color-card` | `#111827` | `#F8FAFC` | `15.4:1` | AAA |
| `--color-muted-foreground` | `#94A3B8` (on `#111827`) | — | `6.4:1` | AA |
| `--color-primary` | `#2DD4BF` | `#042F2E` | `10.2:1` | AAA |
| `--color-cta` | `#F59E0B` | `#0F172A` | `8.9:1` | AAA |
| `--color-verified-soft` | `#064E3B` | `#A7F3D0` | `7.6:1` | AAA |
| `--color-border` | `#1E293B` | Subtle divider | Clear on `#111827` | OK |

### ២.២ Reference CSS Structure (`frontend/src/styles/tokens.css`)

```css
/* Layer 1: Primitive Tokens (raw values — never referenced directly in components) */
:root {
  --primitive-teal-700: #0f766e;
  --primitive-teal-800: #115e59;
  --primitive-teal-300: #2dd4bf;
  --primitive-teal-950: #042f2e;
  --primitive-amber-50: #fffbeb;
  --primitive-amber-500: #f59e0b;
  --primitive-amber-700: #b45309;
  --primitive-amber-800: #92400e;
  --primitive-emerald-50: #ecfdf5;
  --primitive-emerald-700: #047857;
  --primitive-emerald-800: #065f46;
  --primitive-sky-700: #0369a1;
  --primitive-red-600: #dc2626;
  --primitive-slate-50: #f8fafc;
  --primitive-slate-100: #f1f5f9;
  --primitive-slate-200: #e2e8f0;
  --primitive-slate-300: #cbd5e1;
  --primitive-slate-600: #475569;
  --primitive-slate-900: #0f172a;
  --primitive-navy-950: #0b1120;
  --primitive-navy-900: #111827;
  --primitive-navy-800: #1e293b;
  --primitive-white: #ffffff;

  /* Spacing (4/8px rhythm) */
  --space-1: 0.25rem;   /* 4px */
  --space-2: 0.5rem;    /* 8px */
  --space-3: 0.75rem;   /* 12px */
  --space-4: 1rem;      /* 16px */
  --space-6: 1.5rem;    /* 24px */
  --space-8: 2rem;      /* 32px */
  --space-12: 3rem;     /* 48px */

  /* Layer 2: Semantic Tokens (Light-first default) */
  --color-background: var(--primitive-slate-50);
  --color-foreground: var(--primitive-slate-900);
  --color-card: var(--primitive-white);
  --color-card-foreground: var(--primitive-slate-900);
  --color-muted: var(--primitive-slate-100);
  --color-muted-foreground: var(--primitive-slate-600);
  --color-border: var(--primitive-slate-200);
  --color-border-strong: var(--primitive-slate-300);
  --color-primary: var(--primitive-teal-700);
  --color-primary-hover: var(--primitive-teal-800);
  --color-primary-foreground: var(--primitive-white);
  --color-cta: var(--primitive-amber-700);
  --color-cta-hover: var(--primitive-amber-800);
  --color-cta-foreground: var(--primitive-white);
  --color-verified: var(--primitive-emerald-700);
  --color-verified-soft: var(--primitive-emerald-50);
  --color-verified-soft-fg: var(--primitive-emerald-800);
  --color-telegram: var(--primitive-sky-700);
  --color-warning-bg: var(--primitive-amber-50);
  --color-warning-border: var(--primitive-amber-500);
  --color-warning-fg: var(--primitive-amber-800);
  --color-destructive: var(--primitive-red-600);
  --color-destructive-foreground: var(--primitive-white);
  --color-ring: var(--primitive-teal-700);

  /* Layer 3: Component Tokens */
  --card-bg: var(--color-card);
  --card-border: var(--color-border);
  --card-radius: 0.875rem;         /* 14px */
  --card-padding: 0.75rem;         /* 12px mobile */
  --btn-height-touch: 2.75rem;     /* 44px minimum touch target */
  --btn-radius: 0.75rem;           /* 12px */
  --chip-radius: 9999px;
  --chip-padding-y: 0.375rem;      /* extra vertical padding avoids Khmer clipping */
  --nav-height: 4rem;              /* 64px + env(safe-area-inset-bottom) */
  --shadow-card: 0 1px 2px rgb(15 23 42 / 0.06);
  --shadow-card-hover: 0 8px 20px -8px rgb(15 23 42 / 0.14);
  --motion-fast: 150ms;
  --motion-base: 220ms;
  --ease-standard: cubic-bezier(0.2, 0, 0, 1);
}

.dark {
  --color-background: var(--primitive-navy-950);
  --color-foreground: var(--primitive-slate-50);
  --color-card: var(--primitive-navy-900);
  --color-card-foreground: var(--primitive-slate-50);
  --color-muted: var(--primitive-navy-800);
  --color-muted-foreground: #94a3b8;
  --color-border: var(--primitive-navy-800);
  --color-border-strong: #334155;
  --color-primary: var(--primitive-teal-300);
  --color-primary-hover: #5eead4;
  --color-primary-foreground: var(--primitive-teal-950);
  --color-cta: var(--primitive-amber-500);
  --color-cta-hover: #fbbf24;
  --color-cta-foreground: var(--primitive-slate-900);
  --color-verified-soft: #064e3b;
  --color-verified-soft-fg: #a7f3d0;
  --color-ring: var(--primitive-teal-300);
}

/* =====================================================================
 * Preset 2: Retail Giant (`data-theme="retail-giant"`)
 * Inspired by Amazon (#232F3E / #FF9900), Shopee (#EE4D2D -> AA #C8371D),
 * Lazada/Alibaba (#C2410C), & Carousell (clean white C2C photo canvas).
 * Raw Shopee #EE4D2D on #FFFFFF is 3.66:1 (FAIL AA) — harmonized to
 * #C8371D (5.22:1 AA) and #C2410C (5.18:1 AA).
 * ===================================================================== */
[data-theme="retail-giant"] {
  --primitive-navy-amazon: #232f3e;
  --primitive-navy-deep: #172554;
  --primitive-flame-cta: #c8371d;
  --primitive-flame-hover: #9a3412;
  --primitive-tangerine-price: #c2410c;
  --primitive-gold-wave: #ff9900;
  --primitive-peach-soft: #fff7ed;
  --primitive-navy-soft: #eff6ff;

  --color-header-bg: var(--primitive-navy-amazon);
  --color-header-fg: var(--primitive-white);
  --color-primary: var(--primitive-navy-amazon);
  --color-primary-hover: var(--primitive-navy-deep);
  --color-primary-foreground: var(--primitive-white);
  --color-price: var(--primitive-tangerine-price);
  --color-cta: var(--primitive-flame-cta);
  --color-cta-hover: var(--primitive-flame-hover);
  --color-cta-foreground: var(--primitive-white);
  --color-accent-gold: var(--primitive-gold-wave);
  --color-chip-bg: var(--primitive-navy-soft);
  --color-chip-fg: #1e3a8a;
  --color-promo-soft: var(--primitive-peach-soft);
  --color-promo-soft-fg: #9a3412;
  --color-ring: var(--primitive-flame-cta);
}

.dark[data-theme="retail-giant"] {
  --color-header-bg: #172554;
  --color-header-fg: var(--primitive-slate-50);
  --color-primary: #38bdf8;
  --color-primary-hover: #7dd3fc;
  --color-primary-foreground: var(--primitive-slate-900);
  --color-price: #fb923c;
  --color-cta: #fb923c;
  --color-cta-hover: #fdba74;
  --color-cta-foreground: var(--primitive-slate-900);
  --color-chip-bg: #1e293b;
  --color-chip-fg: #cbd5e1;
  --color-promo-soft: #431407;
  --color-promo-soft-fg: #fdba74;
  --color-ring: #fb923c;
}
```

### ២.៣ Preset 2 (`Retail Giant: Deep Navy + Flame Red-Orange`) — `60-30-10` & WCAG 2.1 AA Matrix
- **`60%` Crisp White / Slate-50 Canvas (`#FFFFFF` / `#F8FAFC`):** ការពារភាពធុញភ្នែកពីផ្ទៃទឹកក្រូចពេញអេក្រង់ ដើម្បីឱ្យរូបថតទំនិញ C2C ស្អាតច្បាស់ដូច Amazon និង Carousell។
- **`30%` Deep Navy Structural Authority (`#232F3E` Top Header + `#0F172A` Ink):** បង្កើតទំនុកចិត្ត និងអារម្មណ៍ស្ថាប័នធំលំដាប់អន្តរជាតិ។
- **`10%` High-Energy Conversion Accents:**
  - **`#C8371D` (Flame Red-Orange CTA):** ប៊ូតុង `+ ដាក់លក់`, `បង្ហាញលេខទាក់ទង`, និង Search button ក្នុងប្រអប់ស្វែងរក (Amazon/Lazada signature)។
  - **`#C2410C` (Deep Tangerine Price):** តម្លៃផលិតផលទាក់ភ្នែកភ្លាមៗដូច Shopee/Taobao/Carousell។
  - **`#FF9900` (Sunrise Gold Wave):** ខ្សែរលកលើ Logo Mekong និង Highlight តូចៗលើផ្ទៃងងឹត។

| Semantic Token (`retail-giant`) | Mode | Hex | Foreground / On-Color | Contrast Ratio | WCAG Status |
|---|---|---|---|---:|:---:|
| `--color-header-bg` / `--color-primary` | Light | `#232F3E` | `#FFFFFF` | `13.57:1` | AAA |
| `--color-primary-hover` | Light | `#172554` | `#FFFFFF` | `14.69:1` | AAA |
| `--color-cta` *(replaces raw `#EE4D2D` `3.66:1`)* | Light | `#C8371D` | `#FFFFFF` | `5.22:1` | AA |
| `--color-cta-hover` | Light | `#9A3412` | `#FFFFFF` | `7.43:1` | AAA |
| `--color-price` | Light | `#C2410C` | on `#FFFFFF` | `5.18:1` | AA |
| `--color-accent-gold` (Logo wave / badge) | Light | `#FF9900` | `#0F172A` | `8.34:1` | AAA |
| `--color-promo-soft` | Light | `#FFF7ED` | `#9A3412` | `6.88:1` | AA |
| `--color-verified` / `--color-verified-soft` | Light | `#047857` / `#ECFDF5` | `#FFFFFF` / `#065F46` | `5.48:1` / `8.35:1` | AA / AAA |
| `--color-price` & `--color-cta` | Dark | `#FB923C` | `#0F172A` | `7.89:1` | AAA |
| `--color-header-bg` | Dark | `#172554` | `#F8FAFC` | `14.1:1` | AAA |

---

## ៣. Khmer + English Typography & Vertical Rhythm (`G-07`)

- **Font Stack:** `'Noto Sans Khmer', 'Inter', system-ui, -apple-system, sans-serif` (ផ្ទុកតាម `next/font/google` ដើម្បីកាត់បន្ថយ FOIT និង `CLS`)។
- **Numeric Font:** `font-variant-numeric: tabular-nums` លើតម្លៃ `USD`/`KHR`, លេខទូរស័ព្ទ `+855`, `mileage_km`, និងកាលបរិច្ឆេទ។
- **Rule ការពារកាត់ស្រៈ និងជើងអក្សរខ្មែរ:** ហាមកំណត់ `height` តឹងពេកលើ `<input>`, `<button>`, `<Badge>`, ឬ Chip — ប្រើ `min-height` + vertical padding (`py-1.5` ដល់ `py-2.5`) និង `line-height: 1.7` សម្រាប់ Body/Description។

| Role | Mobile Size | Desktop Size | Weight | Line Height | ការប្រើប្រាស់ |
|---|---:|---:|---:|---:|---|
| Display / Detail Price | `22px` (`1.375rem`) | `28px` (`1.75rem`) | `800` | `1.3` | តម្លៃទំនិញលើទំព័រ Detail (`tabular-nums`) |
| Page Title (`h1`) | `20px` (`1.25rem`) | `26px` (`1.625rem`) | `700` | `1.5` | ចំណងជើងទំព័រ និង Listing Detail Title |
| Section Heading (`h2`) | `16px` (`1rem`) | `18px` (`1.125rem`) | `700` | `1.55` | ក្បាលផ្នែក (ឧ. "ទំនិញថ្មីៗថ្ងៃនេះ") |
| Card Price | `15px` (`0.9375rem`) | `16px` (`1rem`) | `800` | `1.35` | តម្លៃ USD លើ `ListingCard` (`tabular-nums`) |
| Body / Description | **`15px–16px`** | **`16px`** | `400` | **`1.7`** | អត្ថបទខ្មែរ, Description, Safety Banner |
| Card Title | `14px` (`0.875rem`) | `14px–15px` | `600` | `1.55` | `line-clamp-2` (reserve `min-height`) |
| Metadata / Chip / Nav | **`12px`** *(Floor)* | **`12px–13px`** | `500–600` | `1.5` | ហាមប្រើអក្សរតូចជាង `12px` ដាច់ខាត |

---

## ៤. វិន័យ Vector Iconography (`ui-ux-pro-max` Pro Rules)

- **ZERO EMOJIS:** ហាមដាច់ខាតមិនឱ្យប្រើ Emoji (`🔍`, `📍`, `📞`, `✈`, `🛡`, `♡`, `🏠`, `👤`, ។ល។) ជា UI Icon ក្នុង Navigation, Buttons, Badges, ឬ Cards។
- **Library:** **`lucide-react`** (`strokeWidth={1.75}` ស្មើគ្នាគ្រប់ស្រទាប់, Outline style ជាលំនាំដើម, Fill/Tinted background តែសម្រាប់ Active/Saved state)។
- **Tokenized Icon Sizes:** `--icon-xs: 14px` (inline verified badge), `--icon-sm: 16px` (metadata/chips), `--icon-md: 20px` (buttons/nav), `--icon-lg: 24px` (empty states/headers)។
- **Accessibility Semantics:**
  - Icon លម្អដែលនៅជាប់អក្សរ (ឧ. `<Search aria-hidden="true" /> ស្វែងរក`) -> ដាក់ `aria-hidden="true"`។
  - ប៊ូតុងមានតែ Icon (ឧ. Save heart, Back button) -> ត្រូវមាន `aria-label` ច្បាស់លាស់ + `aria-pressed` / `aria-expanded` តាមស្ថានភាព។
  - Non-text contrast របស់ Icon ដែលបង្ហាញអត្ថន័យ ត្រូវមាន **`>= 3:1`** ទល់នឹងផ្ទៃជុំវិញ។

---

## ៥. `shadcn/ui` + Next.js Component Specifications (`ui-styling`)

### ៥.១ `ListingCard`
- **Structure:** Compound `shadcn/ui` `<Card>` (`CardContent` + media wrapper)។
- **Image (Zero CLS):** `<div className="relative aspect-square w-full overflow-hidden rounded-t-[var(--card-radius)]">` + Next.js `<Image src={thumbUrl} alt={title} fill sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" className="object-cover" />` (`CLS < 0.1`)។
- **Content Order:** (1) USD bold + KHR reference (`tabular-nums`), (2) Title (`line-clamp-2`), (3) **Smart JSONB Spec Chips** (`flex flex-wrap gap-1.5` — Reflow-safe, មិនកាត់ចេញក្រៅ), (4) Location + Verified SVG badge (`ShieldCheck` / `BadgeCheck`)។
- **Save Toggle:** Touch area **`44×44px`** (`min-w-11 min-h-11`), transition `color`/`opacity` `150ms` (គ្មាន layout-shifting scale jitter)។

### ៥.២ Navigation (`BottomNav` & `TopHeader`)
- **Mobile `BottomNav`:** អតិបរមា **5 items** (`Home`, `Search`, `+ Sell`, `Saved`, `Profile`) + `padding-bottom: env(safe-area-inset-bottom)` + `gap-2` (`>= 8px` រវាង touch targets `>= 44×44px`)។ ដាក់ `pb-24` លើ main content ដើម្បីកុំឱ្យកាតខាងក្រោមត្រូវបាំង។
- **Desktop `TopHeader`:** Logo SVG + Search bar + Location selector + Language toggle (`KM`/`EN`) + CTA `+ ដាក់លក់` (`--color-cta`)។

### ៥.៣ `FilterSheet` (`shadcn/ui` Sheet Discipline)
- ប្រើ **`<Sheet>`** (`side="bottom"` លើ Mobile, `side="left"` ឬ persistent Sidebar លើ Desktop) — **ហាមប្រើ `<Dialog>` សម្រាប់ Side/Bottom Drawers**។
- Active filter chips ប្រើ `flex-wrap` (មិនបង្ខំឱ្យដាក់ 1 ជួរកាត់ចោលឡើយ)។

### ៥.៤ `ListingDetail` & `ContactRevealBar`
- Swipeable gallery (`aspect-[4/3]` ឬ `aspect-square`) + Back button (`44×44px`)។
- Spec table (JSONB key-value cards), Seller Trust Card (join date, active/sold count, Verified badge), **Anti-Scam `<Alert>`** (`ShieldAlert` icon + `border-warning-border` + `bg-warning-bg` + `text-warning-fg`)។
- **Masked Contact Reveal Bar:** Sticky bottom CTA (`bg-[var(--color-cta)]`) -> ចុចប្តូរទៅ `tel:` (Primary Teal) + `https://t.me/` (Telegram `#0369A1`), គាំទ្រ `allow_phone`/`allow_telegram` toggles (`G-01`) និង WebView-safe fallbacks (`G-04`)។

### ៥.៥ `PostListingWizard` (4-Step / ~45s Flow)
- **Step 1:** Staged Photo Upload (`POST /api/v1/media/upload`, `<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif">`, reorder cover photo)។
- **Step 2:** Category + Dynamic JSONB Fields (Visible `<Label>` + helper text + inline `<FormMessage>` errors ក្រោម Field ផ្ទាល់ — ហាមប្រើ Placeholder ជំនួស Label)។
- **Step 3:** Title / Description / Price (`USD`/`KHR` live converter, auto-fold Khmer digits `០-៩ -> 0-9`, warn if `KHR < 1,000`)។
- **Step 4:** Location + Contact `<Switch>` toggles (`allow_phone`, `allow_telegram`) + Publish -> **Post-Publish 1-Click Share Card** (`Telegram`, `Facebook`, `Copy Link` fallback)។

### ៥.៦ Search, Empty States & SSR SEO
- **Search Autocomplete:** Debounced suggestions (`250ms`), clear button, recent searches។
- **No Results State:** ហាមទុកទំព័រទទេ — បង្ហាញ Illustration/SVG + "សាកល្បងស្វែងរក..." chips + Reset Filters button។
- **Next.js App Router SEO:** ប្រើ `export async function generateMetadata()` សម្រាប់ Listing Detail (`title`, `og:image`, `og:title`, `og:description`) និង JSON-LD (`Product` / `Offer`)។

---

## ៦. Canonical Pre-Delivery UI/UX Checklist

- [ ] **Visual & Brand:** គ្មាន Emoji ជា UI Icon (100% `lucide-react` SVG, uniform `strokeWidth={1.75}`), ប្រើ Mekong Official SVG Brand Mark។
- [ ] **Tokens Only:** គ្មាន hardcoded hex ក្នុង Components — ប្រើ semantic tokens ពី `tokens.css` ទាំងអស់។
- [ ] **Contrast (Light & Dark):** Normal text `>= 4.5:1` (`#0F766E` `5.49:1`, `#B45309` `5.02:1`), non-text icons/borders `>= 3:1`, Dark mode verified ដាច់ដោយឡែក។
- [ ] **Khmer Typography:** Body `15–16px`, `line-height: 1.7`, `tabular-nums`, គ្មានស្រៈ/ជើងអក្សរខ្មែរដាច់លើ Badges/Buttons/Inputs។
- [ ] **Touch & Spacing:** Touch targets `>= 44×44px`, `gap-2` (`>= 8px`), Bottom Nav `<= 5` items, Safe-area insets respected។
- [ ] **Performance & Motion:** Next.js `<Image>` មាន explicit dimensions/`fill` (`CLS < 0.1`), `prefers-reduced-motion: reduce` respected, transition `150–220ms` មិនប៉ះ width/height។
- [ ] **Responsive & WebView:** Tested លើ `375px`, `768px`, `1024px`, `1440px`, គ្មាន horizontal scroll, File picker & Copy-Link ដើរស្រួលក្នុង Telegram/Facebook WebView។
- [ ] **Accessibility:** Visible `:focus-visible` ring, semantic `<button>`/`<label>`, `aria-hidden="true"` លើ decorative icons, `aria-label` លើ icon-only controls។
