"""Demo listing seeder for local UI testing — HARD-BLOCKED when DEBUG=False (G-08)."""

from __future__ import annotations

import io
from decimal import Decimal

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone
from PIL import Image, ImageDraw

from apps.accounts.models import User
from apps.listings.models import Category, Listing, Location
from apps.listings.services import ListingLifecycleService
from apps.media.services import MediaService


def _make_demo_image(bg_rgb: tuple[int, int, int], accent_rgb: tuple[int, int, int], seed: int) -> bytes:
    """Create a structurally distinct geometric PNG per seed so dHash dedupe passes cleanly."""
    import random

    rng = random.Random(seed * 7919 + 42)
    img = Image.new("RGB", (800, 800), bg_rgb)
    draw = ImageDraw.Draw(img)
    for _ in range(12):
        x0 = rng.randint(0, 560)
        y0 = rng.randint(0, 560)
        x1 = x0 + rng.randint(120, 280)
        y1 = y0 + rng.randint(120, 280)
        shade = tuple(max(0, min(255, c + rng.randint(-55, 55))) for c in accent_rgb)
        if rng.choice([True, False]):
            draw.ellipse([x0, y0, x1, y1], fill=shade)
        else:
            draw.rectangle([x0, y0, x1, y1], fill=shade)
    # High-contrast unique silhouette
    cx = 160 + ((seed * 113) % 480)
    cy = 160 + ((seed * 179) % 480)
    draw.ellipse([cx - 90, cy - 90, cx + 90, cy + 90], fill=(255, 255, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


DEMO_LISTINGS = [
    ("motorcycles", "pp-toul-kork", "Honda Dream 2024 នៅថ្មី 98%", "សភាពស្អាតណាស់ ឯកសារគ្រប់ មិនធ្លាប់ជួសជុល ទិញផ្ទាល់ពីក្រុមហ៊ុន។", "1950", "USD", "negotiable", "used", {"brand": "Honda", "model": "Dream", "year": 2024, "mileage_km": 4200, "plate_type": "plate_number"}, (224, 242, 254), (15, 118, 110)),
    ("smartphones", "pp-chamkar-mon", "iPhone 15 Pro Max 256GB Natural Titanium", "ថ្ម 96% ប្រអប់និងខ្សែសាកដើម ធានាមិនធ្លាប់ជួសជុល អាចតេស្តមើលផ្ទាល់បាន។", "890", "USD", "fixed", "used", {"brand": "Apple", "model": "iPhone 15 Pro Max", "storage_gb": 256, "battery_health": 96, "warranty": "store"}, (241, 245, 249), (51, 65, 85)),
    ("cars", "sr-city", "Toyota Prius 2010 Option 4 ពណ៌ស", "ឡានស្អាត ប្រព័ន្ធ Hybrid ដំណើរការល្អ ផ្លាកលេខភ្នំពេញ ស៊ីសាំងតិច។", "12800", "USD", "negotiable", "used", {"brand": "Toyota", "model": "Prius", "year": 2010, "fuel_type": "hybrid", "transmission": "automatic", "plate_type": "plate_number"}, (254, 243, 199), (180, 83, 9)),
    ("condos-apartments", "pp-bkk", "ខុនដូ 1 បន្ទប់គេង បឹងកេងកង១", "បន្ទប់ធំទូលាយ ជាន់ទី 14 មានគ្រឿងសង្ហារិមពេញ សុវត្ថិភាព 24 ម៉ោង។", "450", "USD", "negotiable", "used", {"property_type": "condo", "listing_purpose": "rent", "size_sqm": 48, "bedrooms": 1, "bathrooms": 1, "floor": 14}, (220, 252, 231), (4, 120, 87)),
    ("laptops", "pp-sen-sok", "MacBook Pro 14 M3 16GB / 512GB", "ទិញមកប្រើតិច ថ្មនៅល្អ 99% សាកសមសម្រាប់អ្នកសរសេរកូដ និង Design។", "1480", "USD", "fixed", "used", {"brand": "Apple", "model": "MacBook Pro 14 M3", "ram_gb": 16, "storage_gb": 512, "screen_size": "14 inch"}, (237, 233, 254), (76, 29, 149)),
    ("smartphones", "btb-city", "Samsung Galaxy S24 Ultra 512GB", "សភាពដូចថ្មី 99% មានធានាក្រុមហ៊ុន ថែមស្រោមការពារ និងកញ្ចក់។", "780", "USD", "negotiable", "used", {"brand": "Samsung", "model": "S24 Ultra", "storage_gb": 512, "warranty": "official"}, (219, 234, 254), (29, 78, 216)),
    ("motorcycles", "pp-daun-penh", "Honda Scoopy 2023 ពណ៌ខៀវ", "ម៉ូតូជិះទៅធ្វើការតិចតួច ស្លាកលេខភ្នំពេញ សំបកកង់នៅថ្មី។", "1620", "USD", "negotiable", "used", {"brand": "Honda", "model": "Scoopy", "year": 2023, "mileage_km": 6800, "plate_type": "plate_number"}, (204, 251, 241), (17, 94, 89)),
    ("cars", "pp-chroy-changvar", "Lexus RX350 2015 Full Option", "ឡានម្ចាស់ដើមប្រើថែ ទឹកថ្នាំដើម 95% ឯកសារគ្រប់។", "28500", "USD", "negotiable", "used", {"brand": "Lexus", "model": "RX350", "year": 2015, "fuel_type": "gasoline", "transmission": "automatic", "plate_type": "plate_number"}, (226, 232, 240), (35, 47, 62)),
    ("furniture", "pp-mean-chey", "តុធ្វើការឈើក្រញូងទំហំ 140cm", "តុរឹងមាំ ស្អាតមិនមានស្នាមឆ្កូត លក់ដោយសារផ្លាស់ផ្ទះ។", "180000", "KHR", "negotiable", "used", {"material": "Wood", "color": "Brown"}, (255, 247, 237), (194, 65, 12)),
    ("mens-fashion", "pp-7-makara", "ស្បែកជើងរត់កីឡា Size 42", "ទើបពាក់បាន 2 ដង នៅស្អាតខ្លាំង ប្រអប់ដើមនៅគ្រប់។", "120000", "KHR", "fixed", "used", {"size": "42", "color": "White"}, (248, 250, 252), (15, 23, 42)),
    ("land", "kp-city", "ដីឡូតិ៍ 10m x 20m នៅក្រុងកំពត", "ផ្លូវបេតុង 8m ជិតផ្សារ និងមាត់ព្រែក ប្លង់រឹងស្របច្បាប់។", "22000", "USD", "negotiable", "new", {"property_type": "land", "listing_purpose": "sale", "size_sqm": 200}, (236, 253, 245), (6, 95, 70)),
    ("home-appliances", "kd-ta-khmau", "ម៉ាស៊ីនត្រជាក់ Inverter 1.5HP", "ត្រជាក់ខ្លាំង សន្សំភ្លើង នៅប្រើល្អ 100% អាចមកតេស្តបាន។", "210", "USD", "fixed", "used", {"color": "White"}, (224, 242, 254), (3, 105, 161)),
]


class Command(BaseCommand):
    help = "Seed local demo sellers and bilingual KH/EN listings (HARD-BLOCKED when DEBUG=False)."

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("seed_demo is strictly forbidden when DEBUG=False (G-08).")

        if not Category.objects.exists() or not Location.objects.exists():
            call_command("seed_reference")

        now = timezone.now()
        admin_user, admin_created = User.objects.get_or_create(
            email="admin@mekong-demo.local",
            defaults={
                "display_name": "Mekong Super Admin",
                "role": User.Role.ADMIN,
                "is_staff": True,
                "is_superuser": True,
                "phone_e164": "+85511000001",
                "telegram_username": "mekong_admin",
                "email_verified_at": now,
                "is_verified_contact": True,
                "tos_accepted_at": now,
            },
        )
        if admin_created:
            admin_user.set_password("AdminPass123!")
            admin_user.save()

        sellers_spec = [
            ("sokha@mekong-demo.local", "សុខា វណ្ណា", "+85512345678", "sokha_vanna"),
            ("dara@mekong-demo.local", "តារា សម្បត្តិ", "+855961234567", "dara_cambodia"),
            ("bopha@mekong-demo.local", "បុប្ផា ចន្ទ", "+85577888999", "bopha_market"),
        ]
        sellers: list[User] = []
        for email, name, phone, tg in sellers_spec:
            user, created = User.objects.get_or_create(
                email=email,
                defaults={
                    "display_name": name,
                    "phone_e164": phone,
                    "telegram_username": tg,
                    "email_verified_at": now,
                    "is_verified_contact": True,
                    "tos_accepted_at": now,
                },
            )
            if created:
                user.set_password("DemoPass123!")
                user.created_at = now - timezone.timedelta(days=30)
                user.save()
            sellers.append(user)

        created_count = 0
        for idx, (cat_slug, loc_slug, title, desc, price, cur, ptype, cond, attrs, bg, ac) in enumerate(DEMO_LISTINGS):
            seller = sellers[idx % len(sellers)]
            cat = Category.objects.get(slug=cat_slug)
            loc = Location.objects.get(slug=loc_slug)
            from apps.common.text import normalize_khmer_text

            if Listing.objects.filter(seller=seller, normalized_title=normalize_khmer_text(title).lower()).exists():
                continue
            raw_img = _make_demo_image(bg, ac, idx + 1)
            img = MediaService.upload_staged_image(uploader=seller, raw_bytes=raw_img)
            try:
                ListingLifecycleService.create_listing(
                    seller=seller,
                    category_id=cat.id,
                    location_id=loc.id,
                    title=title,
                    description=desc,
                    price_amount=Decimal(price),
                    currency=cur,
                    price_type=ptype,
                    condition=cond,
                    attributes=attrs,
                    image_ids=[img.id],
                    publish=True,
                )
            except Exception:
                MediaService.delete_image(owner=seller, image_id=img.id)
                raise
            created_count += 1

        self.stdout.write(self.style.SUCCESS(f"Seeded {len(sellers)} demo sellers and {created_count} new demo listing(s)."))
