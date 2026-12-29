"""Bulk local demo seeder for realistic pagination, search, and Wave 2A testing (G-08).

HARD-BLOCKED when DEBUG=False. All synthetic users use @mekong-bulk.local and all
blocklist entries are tagged [bulk-demo] so `--clean` removes bulk data cleanly without
touching seed_demo's 12 listings or immutable AuditLog entries.
"""

from __future__ import annotations

import hashlib
import io
import random
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone
from PIL import Image, ImageDraw

from apps.accounts.models import User
from apps.common.text import (
    build_search_text,
    generate_short_code,
    make_unicode_slug,
    normalize_khmer_text,
)
from apps.common.value_objects import Money
from apps.listings.models import Category, Listing, Location, SavedSearch
from apps.media.models import ListingImage
from apps.media.storage import LocalDiskStorageAdapter, get_storage_adapter
from apps.moderation.models import BlockedIdentifier, Report
from apps.promotions.models import BoostOrder

BULK_EMAIL_DOMAIN = "@mekong-bulk.local"
BULK_BLOCK_PREFIX = "[bulk-demo]"
BULK_SLIP_COUNT = 6

SELLER_NAMES: list[tuple[str, str]] = [
    ("រតនា វិសាល", "ratana_visal"),
    ("ស្រីនិច្ច កញ្ញា", "sreynich_shop"),
    ("វិបុល សុខហេង", "vibol_khmer"),
    ("ចាន់ដារ៉ា ពិសិដ្ឋ", "chandara_auto"),
    ("ម៉ាលីស សុវណ្ណ", "malis_home"),
    ("សំណាង វុទ្ធី", "samnang_tech"),
    ("កែវ នីតា", "keo_nita_store"),
    ("ភារម្យ តុលា", "phearum_moto"),
    ("ធីតា មុនីរ័ត្ន", "thida_fashion"),
    ("រិទ្ធី សុភា", "rithy_property"),
    ("ចំរើន ប៊ុនណា", "chamroeun_biz"),
    ("សុវណ្ណារី លីដា", "sovannary_lida"),
    ("វណ្ណៈ រក្សា", "vannak_raksa"),
    ("សុជាតា ហេង", "socheata_heng"),
    ("ពិសាល កុសល", "pisal_kosal"),
    ("ណារី បញ្ញា", "nary_panha"),
    ("សុខលី មេសា", "sokly_mesa"),
    ("ប៊ុនថន វិចិត្រ", "bunthorn_vc"),
    ("គន្ធា រស្មី", "kunthea_raksmei"),
    ("ដាវីត សុខម៉េង", "david_sokmeng"),
]

# Palette (bg_rgb, accent_rgb, secondary_rgb) per leaf category slug
CATEGORY_PALETTES: dict[str, tuple[tuple[int, int, int], tuple[int, int, int], tuple[int, int, int]]] = {
    "cars": ((254, 243, 199), (180, 83, 9), (120, 53, 15)),
    "motorcycles": ((204, 251, 241), (15, 118, 110), (19, 78, 74)),
    "bicycles": ((220, 252, 231), (22, 163, 74), (20, 83, 45)),
    "smartphones": ((241, 245, 249), (51, 65, 85), (15, 23, 42)),
    "tablets": ((224, 242, 254), (2, 132, 199), (12, 74, 110)),
    "phone-accessories": ((238, 242, 255), (79, 70, 229), (49, 46, 129)),
    "laptops": ((237, 233, 254), (109, 40, 217), (76, 29, 149)),
    "desktops": ((226, 232, 240), (30, 64, 175), (30, 58, 138)),
    "cameras": ((244, 244, 245), (63, 63, 70), (24, 24, 27)),
    "condos-apartments": ((209, 250, 229), (4, 120, 87), (6, 78, 59)),
    "houses-villas": ((254, 249, 195), (161, 98, 7), (113, 63, 18)),
    "land": ((236, 253, 245), (5, 150, 105), (6, 95, 70)),
    "mens-fashion": ((219, 234, 254), (37, 99, 235), (30, 58, 138)),
    "womens-fashion": ((252, 231, 243), (219, 39, 119), (131, 24, 67)),
    "shoes-bags": ((255, 237, 213), (234, 88, 12), (124, 45, 18)),
    "furniture": ((254, 242, 242), (154, 52, 18), (124, 45, 18)),
    "home-appliances": ((207, 250, 254), (8, 145, 178), (22, 78, 99)),
    "services": ((236, 254, 255), (15, 118, 110), (14, 116, 144)),
    "jobs": ((224, 231, 255), (67, 56, 202), (49, 46, 129)),
    "general": ((243, 244, 246), (75, 85, 99), (31, 41, 55)),
}

# Realistic Cambodian listing templates:
# (cat_slug, titles, descriptions, currency, min_price, max_price, conditions, attr_builder)
TEMPLATES: list[dict] = [
    {
        "cat": "cars",
        "titles": [
            "Toyota Prius 2010 Option 4 ពណ៌{color}",
            "Toyota Prius 2012 Touring Edition",
            "Lexus RX350 2014 Full Option ទឹកថ្នាំដើម",
            "Toyota Camry 2018 XLE ឡានស្អាត",
            "Honda CR-V 2019 AWD ផ្លាកលេខភ្នំពេញ",
            "Ford Ranger Wildtrak 2021 4x4",
            "Hyundai Starex 2017 CVX ស្អាត",
            "Toyota Highlander 2008 Limited ពណ៌{color}",
        ],
        "descs": [
            "ឡានម្ចាស់ដើមប្រើថែ ទឹកថ្នាំដើម 95% ម៉ាស៊ីនស្ងាត់ ឯកសារគ្រប់អាចកាត់ឈ្មោះបានភ្លាម។",
            "Clean Cambodia plate car, strong A/C, hybrid battery healthy, ready to drive. Test drive available.",
            "ធានាឡានមិនបុក មិនកាត់ត ប្រើសាំងតិច អាចមកមើលផ្ទាល់បានរាល់ថ្ងៃ។",
        ],
        "currency": "USD",
        "price_range": (7500, 42000),
        "weight": 18,
    },
    {
        "cat": "motorcycles",
        "titles": [
            "Honda Dream 2023 នៅថ្មី 98%",
            "Honda Dream 2024 ផ្លាកលេខភ្នំពេញ",
            "Honda Scoopy 2022 ពណ៌{color}",
            "Honda PCX 160 2023 ABS",
            "Yamaha NMAX 155 2022 ស្អាតណាស់",
            "Honda Click 125i 2021 ក្រដាសពន្ធ",
            "Suzuki Nex 2023 ជិះតិច",
        ],
        "descs": [
            "ម៉ូតូស្អាត ឯកសារគ្រប់ មិនធ្លាប់ជួសជុល សំបកកង់នៅថ្មី ម៉ាស៊ីនស្ទុះល្អ។",
            "Low mileage daily commuter, regularly serviced with genuine parts, smooth engine.",
            "ទិញមកប្រើផ្ទាល់ខ្លួន លក់បន្ទាន់ព្រោះប្តូរម៉ូតូថ្មី ចរចាបានតិចតួច។",
        ],
        "currency": "USD",
        "price_range": (950, 3800),
        "weight": 18,
    },
    {
        "cat": "bicycles",
        "titles": [
            "កង់ភ្នំ Giant ATX 27.5 ពណ៌{color}",
            "Trek Marlin 5 Mountain Bike",
            "កង់ហាត់ប្រាណ Road Bike Shimano",
            "កង់អគ្គិសនី Folding E-Bike ថ្មល្អ",
        ],
        "descs": [
            "កង់ជិះហាត់ប្រាណតិចតួច ហ្វ្រាំងឌីសរឹងមាំ មិនមានបញ្ហា។",
            "Well-maintained bicycle with smooth gears, great for city commute or exercise.",
        ],
        "currency": "USD",
        "price_range": (90, 650),
        "weight": 6,
    },
    {
        "cat": "smartphones",
        "titles": [
            "iPhone 15 Pro Max 256GB ពណ៌{color}",
            "iPhone 14 Pro 128GB ថ្ម 94%",
            "iPhone 13 128GB ស្អាតដូចថ្មី",
            "Samsung Galaxy S24 Ultra 512GB",
            "Samsung Galaxy S23+ 256GB",
            "Xiaomi 14 5G 256GB ប្រអប់ដើម",
            "Oppo Reno 11 Pro 256GB",
        ],
        "descs": [
            "ទូរស័ព្ទនៅស្អាត 98% មិនធ្លាប់ជួសជុល ថែមស្រោមនិងកញ្ចក់ការពារ តេស្តបានផ្ទាល់។",
            "Original screen and battery, Face ID / fingerprint working 100%, unlocked for all SIMs.",
            "មានធានាហាង 1 ខែ អាចផ្ញើទៅតាមខេត្តបាន។",
        ],
        "currency": "USD",
        "price_range": (180, 1290),
        "weight": 20,
    },
    {
        "cat": "tablets",
        "titles": [
            "iPad Pro 11 M2 128GB WiFi",
            "iPad Air 5 64GB ពណ៌{color}",
            "Samsung Galaxy Tab S9 FE 128GB",
            "iPad Gen 10 64GB ស្អាតដូចថ្មី",
        ],
        "descs": [
            "សាកសមសម្រាប់រៀន ធ្វើការ និង Design ថ្មប្រើបានពេញមួយថ្ងៃ។",
            "Clean screen with zero scratches, includes charger and protective case.",
        ],
        "currency": "USD",
        "price_range": (240, 880),
        "weight": 8,
    },
    {
        "cat": "phone-accessories",
        "titles": [
            "AirPods Pro 2 USB-C ដើម",
            "ឆ្នាំងសាកលឿន Anker 65W GaN",
            "ខ្សែសាក & ស្រោមការពារ MagSafe",
            "Power Bank 20000mAh Fast Charge",
        ],
        "descs": [
            "ផលិតផលសុទ្ធ 100% នៅប្រើល្អ មានធានា។",
            "Genuine accessory in excellent condition, fast delivery in Phnom Penh.",
        ],
        "currency": "KHR",
        "price_range": (45000, 380000),
        "weight": 8,
    },
    {
        "cat": "laptops",
        "titles": [
            "MacBook Pro 14 M3 16GB/512GB",
            "MacBook Air M2 8GB/256GB ពណ៌{color}",
            "Dell XPS 13 Core i7 16GB/512GB",
            "Lenovo ThinkPad X1 Carbon Gen 10",
            "ASUS ROG Zephyrus G14 RTX 4060",
            "HP Pavilion 15 Core i5 16GB",
        ],
        "descs": [
            "កុំព្យូទ័រលឿន ថ្មកាន់ល្អ សាកសមសម្រាប់សិស្ស និស្សិត អ្នកសរសេរកូដ និង Design។",
            "Lightly used laptop, original charger included, clean keyboard and bright screen.",
        ],
        "currency": "USD",
        "price_range": (350, 1850),
        "weight": 14,
    },
    {
        "cat": "desktops",
        "titles": [
            "Gaming PC i5-13400F RTX 3060 16GB",
            "Office Desktop Set Core i5 + Monitor 24",
            "Mac mini M2 8GB/256GB",
            "Workstation PC Ryzen 7 32GB RAM",
        ],
        "descs": [
            "ដំណើរការលឿន ស្ងាត់ លេងហ្គេម និងកាត់តវីដេអូបានស្រួល តេស្តផ្ទាល់បាន។",
            "Ready-to-use desktop setup, clean internal airflow, warranty included.",
        ],
        "currency": "USD",
        "price_range": (280, 1350),
        "weight": 7,
    },
    {
        "cat": "cameras",
        "titles": [
            "Sony A7 III Body + Lens 28-70mm",
            "Canon EOS R10 Mirrorless 18-45mm",
            "Fujifilm X-S20 ស្អាត 99%",
            "GoPro Hero 12 Black គ្រឿងពេញ",
        ],
        "descs": [
            "Shutter count តិច រក្សាទុកក្នុងទូស្ងួត មិនមានផ្សិតលើ Lens។",
            "Sharp photo and 4K video camera, comes with battery, charger, and strap.",
        ],
        "currency": "USD",
        "price_range": (290, 1950),
        "weight": 7,
    },
    {
        "cat": "condos-apartments",
        "titles": [
            "ខុនដូ 1 បន្ទប់គេង បឹងកេងកង១ ជួល",
            "Condo 2BR ជាន់ខ្ពស់ ទេសភាពទន្លេ",
            "អាផាតមិន Studio ទួលគោក គ្រឿងពេញ",
            "ខុនដូ 1BR សែនសុខ ជិត Aeon 2",
        ],
        "descs": [
            "បន្ទប់ធំទូលាយ មានអាងហែលទឹក កន្លែងហាត់ប្រាណ សុវត្ថិភាព 24 ម៉ោង ជិតផ្សារនិងសាលារៀន។",
            "Modern furnished unit with balcony, fast WiFi ready, parking and 24/7 security.",
        ],
        "currency": "USD",
        "price_range": (280, 1200),
        "weight": 12,
    },
    {
        "cat": "houses-villas",
        "titles": [
            "ផ្ទះល្វែង E0+E1 បុរី លក់បន្ទាន់",
            "វីឡាភ្លោះ 4 បន្ទប់គេង ផ្លូវធំ",
            "ផ្ទះអាជីវកម្ម Shophouse ទីតាំងល្អ",
            "ផ្ទះទោលមានសួនច្បារ តាខ្មៅ",
        ],
        "descs": [
            "ផ្ទះស្អាត រស់នៅស្រួល ប្លង់រឹងស្របច្បាប់ ផ្លូវបេតុងធំ មិនលិចទឹក។",
            "Spacious family home in a secure residential area, hard title ready for transfer.",
        ],
        "currency": "USD",
        "price_range": (65000, 290000),
        "weight": 10,
    },
    {
        "cat": "land",
        "titles": [
            "ដីឡូតិ៍ 10m x 20m ប្លង់រឹង",
            "ដីចម្ការ 50m x 100m ជិតផ្លូវជាតិ",
            "ដីលំនៅដ្ឋាន 5m x 25m ទីតាំងអភិវឌ្ឍន៍",
            "ដីមាត់ព្រែក ទេសភាពស្អាត កំពត",
        ],
        "descs": [
            "ដីស្មើស្អាត មានភ្លើងទឹកដល់ដី ប្លង់រឹង 100% សាកសមទិញទុកចំណេញ ឬសង់ផ្ទះ។",
            "Flat land plot with concrete road access, hard title deed, great investment.",
        ],
        "currency": "USD",
        "price_range": (12000, 185000),
        "weight": 10,
    },
    {
        "cat": "mens-fashion",
        "titles": [
            "អាវយឺត Polo ពណ៌{color} Size L",
            "ខោ Jean Levi's 501 ដើម Size 32",
            "អាវសាច់ក្រណាត់ការិយាល័យ Slim Fit",
            "អាវក្រៅ Jacket កីឡាធន់នឹងភ្លៀង",
        ],
        "descs": [
            "សាច់ក្រណាត់ត្រជាក់ ពាក់ស្រួល នៅស្អាតខ្លាំង អាចដឹកជូនបាន។",
            "Authentic casual wear, clean condition, fits true to size.",
        ],
        "currency": "KHR",
        "price_range": (35000, 220000),
        "weight": 9,
    },
    {
        "cat": "womens-fashion",
        "titles": [
            "រ៉ូបសូត្រប្រណិត ពណ៌{color} Size M",
            "អាវប្លូសការិយាល័យ ម៉ូដថ្មី",
            "ឈុតសម្លៀកបំពាក់ហាត់យូហ្គា 2 ឈុត",
            "កាបូបស្ពាយខ្នាតតូច ម៉ូដកូរ៉េ",
        ],
        "descs": [
            "ម៉ូដស្អាត សាច់ក្រណាត់ល្អ ពាក់ទៅកម្មវិធី ឬធ្វើការបានស្អាត។",
            "Stylish women's fashion piece, barely worn, neat stitching.",
        ],
        "currency": "KHR",
        "price_range": (30000, 250000),
        "weight": 9,
    },
    {
        "cat": "shoes-bags",
        "titles": [
            "ស្បែកជើងរត់ Nike Pegasus Size 42",
            "Adidas Ultraboost ពណ៌{color} Size 41",
            "កាបូបដាក់កុំព្យូទ័រ 15.6 inch ការពារទឹក",
            "ស្បែកជើងស្បែកបុរស ធ្វើការ Size 43",
        ],
        "descs": [
            "ស្បែកជើងនៅស្អាត ប្រអប់ដើមនៅគ្រប់ ស្រាលជើងពាក់ស្រួល។",
            "Comfortable shoes/bag in great condition, ready for pickup or delivery.",
        ],
        "currency": "KHR",
        "price_range": (65000, 390000),
        "weight": 9,
    },
    {
        "cat": "furniture",
        "titles": [
            "តុធ្វើការឈើធម្មជាតិ 140cm",
            "កៅអី Ergonomic សម្រាប់អង្គុយធ្វើការ",
            "សាឡុងក្រណាត់ 3 កៅអី ពណ៌{color}",
            "ទូរសម្លៀកបំពាក់ 3 ទ្វារ ស្អាតរឹងមាំ",
        ],
        "descs": [
            "គ្រឿងសង្ហារិមរឹងមាំ មិនមានស្នាមឆ្កូត លក់ដោយសារផ្លាស់ប្តូរទីតាំង។",
            "Sturdy modern furniture, gently used in smoke-free home.",
        ],
        "currency": "USD",
        "price_range": (35, 420),
        "weight": 10,
    },
    {
        "cat": "home-appliances",
        "titles": [
            "ម៉ាស៊ីនត្រជាក់ Inverter 1.5HP Panasonic",
            "ទូរទឹកកក 2 ទ្វារ Samsung 300L",
            "ម៉ាស៊ីនបោកគក់ Front Load 8kg LG",
            "ម៉ាស៊ីនឆុងកាហ្វេ Espresso ខ្នាតតូច",
            "កង្ហារបញ្ឈរ Inverter ស្ងាត់ល្អ",
        ],
        "descs": [
            "ប្រើប្រាស់ថែ ដំណើរការល្អ 100% សន្សំភ្លើង អាចមកតេស្តផ្ទាល់បាន។",
            "Clean working appliance, energy saving inverter motor, pickup in city.",
        ],
        "currency": "USD",
        "price_range": (28, 390),
        "weight": 10,
    },
    {
        "cat": "services",
        "titles": [
            "សេវាកម្មដឹកជញ្ជូន & រើផ្ទះ 24h",
            "ជួសជុល និងលាងម៉ាស៊ីនត្រជាក់ដល់ផ្ទះ",
            "សេវា Design Logo & Social Media",
            "បង្រៀនភាសាអង់គ្លេស Online / ផ្ទាល់",
        ],
        "descs": [
            "ក្រុមការងារមានបទពិសោធន៍ តម្លៃសមរម្យ ទំនុកចិត្តខ្ពស់ ទាក់ទងបានគ្រប់ពេល។",
            "Reliable professional service in Phnom Penh and nearby provinces.",
        ],
        "currency": "USD",
        "price_range": (15, 180),
        "weight": 6,
    },
    {
        "cat": "jobs",
        "titles": [
            "ជ្រើសរើសបុគ្គលិកលក់ & ទីផ្សារ (Sale)",
            "Full-stack Developer (Django / Next.js)",
            "អ្នករចនាក្រាហ្វិក Graphic Designer",
            "គណនេយ្យករ Accountant ពេញម៉ោង",
        ],
        "descs": [
            "ប្រាក់ខែសមរម្យ បរិយាកាសការងារល្អ មានប្រាក់លើកទឹកចិត្ត និងធានារ៉ាប់រង។",
            "Hiring motivated full-time candidate. Send CV via Telegram for interview.",
        ],
        "currency": "USD",
        "price_range": (250, 1400),
        "weight": 5,
    },
    {
        "cat": "general",
        "titles": [
            "ឈុតសៀវភៅអភិវឌ្ឍន៍ខ្លួន 5 ក្បាល",
            "តង់បោះជំរុំ Camping 4 នាក់ ការពារទឹក",
            "ម៉ាស៊ីនព្រីន Epson EcoTank WiFi",
            "ឧបករណ៍ហាត់ប្រាណ Dumbbell Set 20kg",
        ],
        "descs": [
            "ទំនិញនៅថ្មី ប្រើបានល្អ តម្លៃពិសេសសម្រាប់អ្នកទិញផ្ទាល់។",
            "Great value everyday item in clean working condition.",
        ],
        "currency": "KHR",
        "price_range": (20000, 320000),
        "weight": 6,
    },
]

COLOR_PAIRS: list[tuple[str, str]] = [
    ("ស", "White"),
    ("ខ្មៅ", "Black"),
    ("ខៀវ", "Blue"),
    ("ប្រាក់", "Silver"),
    ("ប្រផេះ", "Gray"),
    ("បៃតង", "Green"),
    ("ក្រហម", "Red"),
]


def _render_category_webp(cat_slug: str, seed_idx: int) -> tuple[bytes, bytes]:
    """Generate a clean, distinct WebP display (800x800) + thumb (320x320) pair."""
    bg, ac, sec = CATEGORY_PALETTES.get(cat_slug, ((241, 245, 249), (15, 118, 110), (15, 23, 42)))
    rng = random.Random(seed_idx * 3571 + hash(cat_slug) % 997)

    img = Image.new("RGB", (800, 800), bg)
    draw = ImageDraw.Draw(img)

    # Soft layered background shapes
    for _ in range(10):
        x0 = rng.randint(0, 560)
        y0 = rng.randint(0, 560)
        x1 = x0 + rng.randint(120, 280)
        y1 = y0 + rng.randint(120, 280)
        c = ac if rng.random() > 0.4 else sec
        shade = tuple(max(0, min(255, int(ch * 0.45 + bg[i] * 0.55) + rng.randint(-15, 15))) for i, ch in enumerate(c))
        if rng.random() > 0.5:
            draw.ellipse([x0, y0, x1, y1], fill=shade)
        else:
            draw.rounded_rectangle([x0, y0, x1, y1], radius=36, fill=shade)

    # Central crisp badge silhouette
    draw.rounded_rectangle([180, 180, 620, 620], radius=64, fill=(255, 255, 255))
    draw.ellipse([260, 260, 540, 540], fill=ac)
    draw.ellipse([330, 330, 470, 470], fill=bg)
    # Minimal category bar indicator
    draw.rounded_rectangle([240, 560, 560, 588], radius=14, fill=sec)

    disp_buf = io.BytesIO()
    img.save(disp_buf, format="WEBP", quality=78, method=4)

    thumb = img.copy()
    thumb.thumbnail((320, 320), Image.Resampling.LANCZOS)
    thumb_buf = io.BytesIO()
    thumb.save(thumb_buf, format="WEBP", quality=75, method=4)

    return disp_buf.getvalue(), thumb_buf.getvalue()


def _render_mock_slip_webp(ref_code: str, amount_usd: str, idx: int) -> bytes:
    """Render a clean mock KHQR receipt slip WebP for testing /admin boost approvals."""
    img = Image.new("RGB", (600, 820), (248, 250, 252))
    draw = ImageDraw.Draw(img)
    # Header bar (Mekong Teal)
    draw.rectangle([0, 0, 600, 110], fill=(15, 118, 110))
    draw.text((40, 38), "MOCK KHQR TRANSFER RECEIPT", fill=(255, 255, 255))
    draw.rounded_rectangle([40, 145, 560, 740], radius=24, fill=(255, 255, 255), outline=(203, 213, 225), width=2)
    draw.ellipse([250, 185, 350, 285], fill=(220, 252, 231), outline=(4, 120, 87), width=4)
    draw.text((285, 228), "OK", fill=(4, 120, 87))
    draw.text((70, 325), f"Amount:   USD {amount_usd}", fill=(15, 23, 42))
    draw.text((70, 375), f"Ref Code: {ref_code}", fill=(15, 118, 110))
    draw.text((70, 425), "To:       Mekong Marketplace (DEMO)", fill=(51, 65, 85))
    draw.text((70, 475), f"Txn ID:   KHQR-DEMO-2026-{idx:04d}", fill=(100, 116, 139))
    draw.line([(70, 540), (530, 540)], fill=(226, 232, 240), width=2)
    draw.text((70, 580), "LOCAL TEST SLIP ONLY - NOT REAL MONEY", fill=(180, 83, 9))
    buf = io.BytesIO()
    img.save(buf, format="WEBP", quality=82, method=4)
    return buf.getvalue()


def _build_attributes(cat_slug: str, color_en: str, rng: random.Random) -> dict:
    if cat_slug == "cars":
        return {
            "brand": rng.choice(["Toyota", "Lexus", "Honda", "Ford", "Hyundai"]),
            "year": rng.randint(2008, 2023),
            "mileage_km": rng.randint(15000, 140000),
            "transmission": rng.choice(["automatic", "manual"]),
            "fuel_type": rng.choice(["hybrid", "gasoline", "diesel"]),
            "plate_type": rng.choice(["plate_number", "tax_paper"]),
        }
    if cat_slug == "motorcycles":
        return {
            "brand": rng.choice(["Honda", "Yamaha", "Suzuki"]),
            "year": rng.randint(2019, 2025),
            "mileage_km": rng.randint(1200, 32000),
            "plate_type": rng.choice(["plate_number", "tax_paper"]),
        }
    if cat_slug in ("smartphones", "tablets"):
        return {
            "brand": rng.choice(["Apple", "Samsung", "Xiaomi", "Oppo"]),
            "storage_gb": rng.choice([64, 128, 256, 512]),
            "battery_health": rng.randint(84, 100),
            "warranty": rng.choice(["none", "store", "official"]),
            "color": color_en,
        }
    if cat_slug in ("laptops", "desktops"):
        return {
            "brand": rng.choice(["Apple", "Dell", "Lenovo", "ASUS", "HP"]),
            "ram_gb": rng.choice([8, 16, 32]),
            "storage_gb": rng.choice([256, 512, 1024]),
            "screen_size": rng.choice(["13 inch", "14 inch", "15.6 inch", "24 inch"]),
        }
    if cat_slug in ("condos-apartments", "houses-villas", "land"):
        prop_map = {"condos-apartments": "condo", "houses-villas": "house", "land": "land"}
        attrs: dict = {
            "property_type": prop_map[cat_slug],
            "listing_purpose": "rent" if cat_slug == "condos-apartments" else "sale",
            "size_sqm": rng.randint(35, 160) if cat_slug == "condos-apartments" else rng.randint(80, 1200),
        }
        if cat_slug != "land":
            attrs["bedrooms"] = rng.randint(1, 5)
            attrs["bathrooms"] = rng.randint(1, 4)
        return attrs
    return {"color": color_en}


def _round_price(raw_val: int, currency: str) -> Decimal:
    if currency == "KHR":
        return Decimal(max(1000, round(raw_val / 1000) * 1000))
    if raw_val >= 10000:
        return Decimal(round(raw_val / 100) * 100)
    if raw_val >= 500:
        return Decimal(round(raw_val / 10) * 10)
    return Decimal(max(1, raw_val))


def _remove_bulk_storage_files(storage) -> None:
    if isinstance(storage, LocalDiskStorageAdapter):
        bulk_dirs = [storage.root / "listings" / "bulk" / "display", storage.root / "listings" / "bulk" / "thumb"]
        for d in bulk_dirs:
            if d.exists():
                for p in d.glob("*.webp"):
                    p.unlink(missing_ok=True)
                try:
                    d.rmdir()
                except OSError:
                    pass
        parent = storage.root / "listings" / "bulk"
        if parent.exists():
            try:
                parent.rmdir()
            except OSError:
                pass
        slips_dir = storage.root / "boost_slips"
        if slips_dir.exists():
            for p in slips_dir.glob("bulk-slip-*.webp"):
                p.unlink(missing_ok=True)
    else:
        for slug in CATEGORY_PALETTES:
            for prefix in ("listings/bulk/display", "listings/bulk/thumb"):
                try:
                    storage.delete(f"{prefix}/{slug}.webp")
                except Exception:
                    pass
        for i in range(1, BULK_SLIP_COUNT + 1):
            try:
                storage.delete(f"boost_slips/bulk-slip-{i}.webp")
            except Exception:
                pass


def _clean_bulk_data(storage) -> tuple[int, int, int]:
    bulk_users = User.objects.filter(email__endswith=BULK_EMAIL_DOMAIN)
    user_ids = list(bulk_users.values_list("id", flat=True))
    listing_qs = Listing.all_objects.filter(seller_id__in=user_ids)
    listing_count = listing_qs.count()
    user_count = len(user_ids)

    if user_ids:
        ListingImage.objects.filter(uploader_id__in=user_ids).delete()
        BoostOrder.objects.filter(seller_id__in=user_ids).delete()
        Report.objects.filter(reporter_id__in=user_ids).delete()
        Report.objects.filter(listing__seller_id__in=user_ids).delete()
        SavedSearch.objects.filter(user_id__in=user_ids).delete()
        listing_qs.delete()
        bulk_users.delete()

    block_deleted, _ = BlockedIdentifier.objects.filter(reason__startswith=BULK_BLOCK_PREFIX).delete()
    _remove_bulk_storage_files(storage)
    return user_count, listing_count, block_deleted


class Command(BaseCommand):
    help = "Seed hundreds of realistic local Cambodia listings + Wave 2A demo data (HARD-BLOCKED when DEBUG=False)."

    def add_arguments(self, parser):
        parser.add_argument("--count", type=int, default=250, help="Number of bulk listings to create (1..2000).")
        parser.add_argument("--clean", action="store_true", help="Remove previously seeded @mekong-bulk.local data.")
        parser.add_argument("--reset", action="store_true", help="Clean bulk data first, then re-seed --count items.")

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("seed_bulk is strictly forbidden when DEBUG=False (G-08).")

        storage = get_storage_adapter()
        clean_only = bool(options["clean"]) and not bool(options["reset"])

        if options["clean"] or options["reset"]:
            u_del, l_del, b_del = _clean_bulk_data(storage)
            self.stdout.write(
                f"Cleaned bulk data: {u_del} seller(s), {l_del} listing(s), {b_del} blocklist item(s)."
            )
            if clean_only:
                return

        count = max(1, min(int(options["count"] or 250), 2000))
        if not Category.objects.exists() or not Location.objects.exists():
            call_command("seed_reference")

        admin_user = User.objects.filter(role=User.Role.ADMIN).first()
        if not admin_user:
            call_command("seed_demo")
            admin_user = User.objects.filter(role=User.Role.ADMIN).first()

        # Idempotent guard if run twice without --reset
        if User.objects.filter(email__endswith=BULK_EMAIL_DOMAIN).exists():
            u_del, l_del, b_del = _clean_bulk_data(storage)
            self.stdout.write(
                f"Replaced existing bulk data: removed {u_del} seller(s), {l_del} listing(s), {b_del} blocklist item(s)."
            )

        rng = random.Random(20260401)
        now = timezone.now()
        pw_hash = make_password("DemoPass123!")

        categories_by_slug = {c.slug: c for c in Category.objects.select_related("parent").all()}
        all_locations = list(Location.objects.select_related("parent").all())
        if not all_locations:
            raise CommandError("No locations found. Run seed_reference first.")

        # Weighted location pool: higher density in major hubs while covering all 25 provinces
        major_slugs = {
            "pp-chamkar-mon",
            "pp-bkk",
            "pp-toul-kork",
            "pp-daun-penh",
            "pp-7-makara",
            "pp-sen-sok",
            "pp-mean-chey",
            "pp-chroy-changvar",
            "sr-city",
            "btb-city",
            "shv-city",
            "kd-ta-khmau",
            "kp-city",
        }
        loc_weights = [4 if loc.slug in major_slugs else 1 for loc in all_locations]

        # 1. Create 20 bulk sellers (8 with Verified Phone badge)
        sellers_to_create: list[User] = []
        for idx, (display_name, tg_handle) in enumerate(SELLER_NAMES, start=1):
            is_phone_verified = idx <= 8
            sellers_to_create.append(
                User(
                    email=f"seller{idx:02d}{BULK_EMAIL_DOMAIN}",
                    password=pw_hash,
                    display_name=display_name,
                    phone_e164=f"+85515{idx:06d}",
                    telegram_username=f"{tg_handle}_{idx:02d}",
                    telegram_id=(910000000 + idx) if is_phone_verified else None,
                    email_verified_at=now - timedelta(days=rng.randint(10, 90)),
                    phone_verified_at=(now - timedelta(days=rng.randint(2, 45))) if is_phone_verified else None,
                    is_verified_contact=True,
                    tos_accepted_at=now - timedelta(days=rng.randint(10, 90)),
                    status=User.Status.ACTIVE,
                )
            )

        with transaction.atomic():
            sellers = User.objects.bulk_create(sellers_to_create)

            # 2. Render & upload 1 shared WebP display/thumb pair per category
            image_meta: dict[str, tuple[str, str, int, str]] = {}
            for c_idx, tpl in enumerate(TEMPLATES):
                cat_slug = tpl["cat"]
                if cat_slug not in categories_by_slug:
                    continue
                disp_bytes, thumb_bytes = _render_category_webp(cat_slug, c_idx + 1)
                disp_key = f"listings/bulk/display/{cat_slug}.webp"
                thumb_key = f"listings/bulk/thumb/{cat_slug}.webp"
                storage.put(disp_key, disp_bytes, content_type="image/webp")
                storage.put(thumb_key, thumb_bytes, content_type="image/webp")
                sha = hashlib.sha256(disp_bytes).hexdigest()
                image_meta[cat_slug] = (disp_key, thumb_key, len(disp_bytes), sha)

            valid_templates = [t for t in TEMPLATES if t["cat"] in categories_by_slug]
            tpl_weights = [int(t["weight"]) for t in valid_templates]

            # 3. Generate realistic listings
            listings_to_create: list[Listing] = []
            images_to_create: list[ListingImage] = []
            seen_codes: set[str] = set()

            for i in range(count):
                tpl = rng.choices(valid_templates, weights=tpl_weights, k=1)[0]
                cat_slug = tpl["cat"]
                cat = categories_by_slug[cat_slug]
                # Ensure all 25 provinces/districts appear at least once when count is big enough
                loc = all_locations[i] if i < len(all_locations) else rng.choices(all_locations, weights=loc_weights, k=1)[0]
                seller = sellers[i % len(sellers)]

                color_km, color_en = rng.choice(COLOR_PAIRS)
                raw_title = rng.choice(tpl["titles"]).format(color=color_km)
                # Subtle natural variant suffix so titles aren't exact duplicates
                if rng.random() < 0.35:
                    raw_title = f"{raw_title} ({loc.name_en})"
                title = normalize_khmer_text(raw_title)[:140]
                desc = normalize_khmer_text(rng.choice(tpl["descs"]))

                is_free = rng.random() < 0.04 and cat_slug in ("bicycles", "furniture", "general", "mens-fashion", "womens-fashion", "shoes-bags")
                if is_free:
                    currency = "USD"
                    price_amount = Decimal("0.00")
                    price_usd = Decimal("0.00")
                    price_type = Listing.PriceType.FREE
                else:
                    currency = tpl["currency"]
                    lo, hi = tpl["price_range"]
                    price_amount = _round_price(rng.randint(lo, hi), currency)
                    price_usd = Money.parse(price_amount, currency).to_usd()
                    price_type = rng.choices(
                        [Listing.PriceType.FIXED, Listing.PriceType.NEGOTIABLE],
                        weights=[4, 6],
                        k=1,
                    )[0]

                condition = rng.choices(
                    [Listing.Condition.NEW, Listing.Condition.USED, Listing.Condition.REFURBISHED],
                    weights=[2, 7, 1],
                    k=1,
                )[0]
                attrs = _build_attributes(cat_slug, color_en, rng)

                # Status distribution: ~88% active, ~7% sold, ~5% expired
                roll = rng.random()
                if roll < 0.88:
                    status = Listing.Status.ACTIVE
                elif roll < 0.95:
                    status = Listing.Status.SOLD
                else:
                    status = Listing.Status.EXPIRED

                age_hours = (i * 28 * 24) / max(1, count) + rng.uniform(0, 6)
                published_at = now - timedelta(hours=age_hours)
                expires_at = (published_at - timedelta(days=2)) if status == Listing.Status.EXPIRED else (published_at + timedelta(days=30))
                sold_at = (published_at + timedelta(days=rng.randint(1, 5))) if status == Listing.Status.SOLD else None

                code = generate_short_code()
                while code in seen_codes:
                    code = generate_short_code()
                seen_codes.add(code)

                extra_terms = [cat.name_km, cat.name_en, loc.name_km, loc.name_en]
                if cat.parent_id and cat.parent:
                    extra_terms.extend([cat.parent.name_km, cat.parent.name_en])
                if loc.parent_id and loc.parent:
                    extra_terms.extend([loc.parent.name_km, loc.parent.name_en])

                listing = Listing(
                    short_code=code,
                    seller=seller,
                    category=cat,
                    location=loc,
                    title=title,
                    normalized_title=title.lower(),
                    slug=make_unicode_slug(title),
                    description=desc,
                    search_text=build_search_text(title, desc, attrs, extra_terms=extra_terms),
                    price_amount=price_amount,
                    currency=currency,
                    price_normalized_usd=price_usd,
                    price_type=price_type,
                    condition=condition,
                    allow_phone=True,
                    allow_telegram=True,
                    attributes=attrs,
                    status=status,
                    view_count=rng.randint(0, 240),
                    contact_reveal_count=rng.randint(0, 18),
                    published_at=published_at,
                    expires_at=expires_at,
                    sold_at=sold_at,
                )
                listings_to_create.append(listing)

            created_listings = Listing.objects.bulk_create(listings_to_create)

            for idx, listing in enumerate(created_listings, start=1):
                cat_slug = listing.category.slug
                disp_key, thumb_key, size_bytes, sha = image_meta[cat_slug]
                images_to_create.append(
                    ListingImage(
                        uploader=listing.seller,
                        listing=listing,
                        status=ListingImage.Status.ATTACHED,
                        storage_key_display=disp_key,
                        storage_key_thumb=thumb_key,
                        sha256_hash=sha,
                        dhash=f"{idx:016x}",
                        width=800,
                        height=800,
                        size_bytes=size_bytes,
                        sort_order=0,
                    )
                )
            ListingImage.objects.bulk_create(images_to_create)

            # 4. Wave 2A demo data: Featured listings, Approved + Pending Boosts, Open Reports, Blocklist, Saved Searches
            active_bulk = [l for l in created_listings if l.status == Listing.Status.ACTIVE]
            home_featured_count = min(6, len(active_bulk))
            cat_featured_count = min(6, max(0, len(active_bulk) - home_featured_count))
            total_featured = home_featured_count + cat_featured_count
            # Pick older active listings so Boost visibly promotes them to the top <= 20% slots on page 1
            featured_pool = active_bulk[-total_featured:] if total_featured else []
            non_featured_pool = active_bulk[: len(active_bulk) - total_featured]

            featured_orders: list[BoostOrder] = []
            featured_listings_to_update: list[Listing] = []
            for idx, lst in enumerate(featured_pool, start=1):
                is_home = idx <= home_featured_count
                pkg_type = BoostOrder.PackageType.HOME_FEATURED if is_home else BoostOrder.PackageType.CATEGORY_FEATURED
                lst.featured_tier = "home" if is_home else "category"
                lst.featured_until = now + timedelta(days=7)
                featured_listings_to_update.append(lst)
                featured_orders.append(
                    BoostOrder(
                        listing=lst,
                        seller=lst.seller,
                        package_type=pkg_type,
                        amount_usd=Decimal("5.00") if is_home else Decimal("2.00"),
                        reference_code=f"MK-BKA{idx:03d}",
                        slip_storage_key="boost_slips/bulk-slip-1.webp",
                        slip_sha256=hashlib.sha256(f"bulk-approved-{idx}".encode("utf-8")).hexdigest(),
                        status=BoostOrder.Status.APPROVED,
                        starts_at=now - timedelta(hours=idx),
                        expires_at=now + timedelta(days=7),
                        reviewed_by=admin_user,
                        reviewed_at=now - timedelta(hours=idx),
                    )
                )

            if featured_listings_to_update:
                Listing.objects.bulk_update(featured_listings_to_update, ["featured_tier", "featured_until"])

            # Pending KHQR Boost orders with real mock slip images
            pending_candidates = non_featured_pool
            pending_orders: list[BoostOrder] = []
            pkg_cycle = [
                (BoostOrder.PackageType.HOME_FEATURED, Decimal("5.00")),
                (BoostOrder.PackageType.CATEGORY_FEATURED, Decimal("2.00")),
                (BoostOrder.PackageType.TOP_BUMP, Decimal("0.50")),
            ]
            for idx in range(min(BULK_SLIP_COUNT, len(pending_candidates))):
                lst = pending_candidates[idx]
                pkg, amt = pkg_cycle[idx % len(pkg_cycle)]
                ref = f"MK-BKP{idx + 1:03d}"
                slip_bytes = _render_mock_slip_webp(ref, str(amt), idx + 1)
                slip_key = f"boost_slips/bulk-slip-{idx + 1}.webp"
                storage.put(slip_key, slip_bytes, content_type="image/webp")
                pending_orders.append(
                    BoostOrder(
                        listing=lst,
                        seller=lst.seller,
                        package_type=pkg,
                        amount_usd=amt,
                        reference_code=ref,
                        slip_storage_key=slip_key,
                        slip_sha256=hashlib.sha256(slip_bytes).hexdigest(),
                        status=BoostOrder.Status.PENDING,
                    )
                )

            if featured_orders or pending_orders:
                BoostOrder.objects.bulk_create(featured_orders + pending_orders)

            # Ensure at least bulk-slip-1 exists for approved references if pending_candidates was tiny
            if not pending_orders and featured_orders:
                slip_bytes = _render_mock_slip_webp("MK-BKA001", "5.00", 1)
                storage.put("boost_slips/bulk-slip-1.webp", slip_bytes, content_type="image/webp")

            # Open Reports for /admin Reports Queue
            report_candidates = pending_candidates[len(pending_orders) : len(pending_orders) + 6]
            report_reasons = [
                (Report.Reason.SCAM, "សង្ស័យឱ្យផ្ទេរប្រាក់កក់មុនពេលជួបផ្ទាល់។"),
                (Report.Reason.FAKE_PRICE, "Price listed does not match the description."),
                (Report.Reason.ALREADY_SOLD, "អ្នកលក់ប្រាប់ថាលក់រួចហើយតែមិនទាន់បិទ។"),
                (Report.Reason.DUPLICATE_SPAM, "Duplicate listing posted multiple times."),
                (Report.Reason.PROHIBITED_ITEM, "Please review item compliance."),
                (Report.Reason.OTHER, "Suspicious contact details in description."),
            ]
            reports_to_create: list[Report] = []
            for idx, lst in enumerate(report_candidates):
                reporter = sellers[(idx + 7) % len(sellers)]
                if reporter.id == lst.seller_id:
                    reporter = sellers[(idx + 8) % len(sellers)]
                reason, details = report_reasons[idx % len(report_reasons)]
                reports_to_create.append(
                    Report(
                        listing=lst,
                        reporter=reporter,
                        reason=reason,
                        details=details,
                        status=Report.Status.OPEN,
                    )
                )
            if reports_to_create:
                Report.objects.bulk_create(reports_to_create)

            # Blocklist items for /admin Blocklist Manager
            block_specs = [
                (BlockedIdentifier.IdentifierType.PHONE_E164, "+85519999001", f"{BULK_BLOCK_PREFIX} Repeated deposit scam reports"),
                (BlockedIdentifier.IdentifierType.PHONE_E164, "+85519999002", f"{BULK_BLOCK_PREFIX} Fake phone listing scammer"),
                (BlockedIdentifier.IdentifierType.TELEGRAM_USERNAME, "scam_seller_demo", f"{BULK_BLOCK_PREFIX} Phishing Telegram handle"),
                (BlockedIdentifier.IdentifierType.EMAIL_DOMAIN, "blocked-spam.example", f"{BULK_BLOCK_PREFIX} Disposable spam domain"),
            ]
            blocks_to_create: list[BlockedIdentifier] = []
            for id_type, val, reason in block_specs:
                norm = val.lower()
                blocks_to_create.append(
                    BlockedIdentifier(
                        identifier_type=id_type,
                        value_normalized=norm,
                        value_hash=hashlib.sha256(norm.encode("utf-8")).hexdigest(),
                        reason=reason,
                        blocked_by=admin_user,
                    )
                )
            BlockedIdentifier.objects.bulk_create(blocks_to_create, ignore_conflicts=True)

            # Saved searches on bulk sellers (keeps sokha@mekong-demo.local untouched)
            saved_specs = [
                (sellers[0], "Prius Phnom Penh", {"q": "Prius", "location": "pp-toul-kork"}),
                (sellers[1], "iPhone 15 Under $1000", {"q": "iPhone", "max_price": "1000"}),
                (sellers[2], "Condo Rent BKK", {"category": "condos-apartments", "location": "pp-bkk"}),
                (sellers[3], "Honda Dream", {"q": "Honda Dream", "category": "motorcycles"}),
            ]
            SavedSearch.objects.bulk_create(
                [SavedSearch(user=u, name=name, query_params=params) for u, name, params in saved_specs]
            )

        active_count = sum(1 for l in created_listings if l.status == Listing.Status.ACTIVE)
        sold_count = sum(1 for l in created_listings if l.status == Listing.Status.SOLD)
        expired_count = sum(1 for l in created_listings if l.status == Listing.Status.EXPIRED)
        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {len(sellers)} bulk sellers (8 verified phone), {len(created_listings)} listings "
                f"(active={active_count}, sold={sold_count}, expired={expired_count}), "
                f"{len(featured_orders)} featured, {len(pending_orders)} pending boosts, "
                f"{len(reports_to_create)} open reports, {len(blocks_to_create)} blocklist items, "
                f"{len(saved_specs)} saved searches."
            )
        )
