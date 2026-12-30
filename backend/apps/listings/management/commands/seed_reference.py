"""Production-safe reference seeder: all 25 Cambodia provinces + districts + 8 core categories."""

from __future__ import annotations

from django.core.management.base import BaseCommand

from apps.listings.hierarchy import invalidate_hierarchy_caches
from apps.listings.models import Category, Location

CATEGORIES_DATA = [
    {
        "slug": "phones-tablets",
        "name_km": "ទូរស័ព្ទ និងថេប្លេត",
        "name_en": "Phones & Tablets",
        "icon": "smartphone",
        "sort_order": 1,
        "attribute_schema": {
            "fields": {
                "brand": {"type": "string", "max_length": 40},
                "model": {"type": "string", "max_length": 60},
                "storage_gb": {"type": "int", "min": 4, "max": 4096},
                "color": {"type": "string", "max_length": 30},
                "battery_health": {"type": "int", "min": 1, "max": 100},
                "warranty": {"type": "enum", "choices": ["none", "store", "official"]},
            }
        },
        "children": [
            ("smartphones", "ស្មាតហ្វូន", "Smartphones"),
            ("tablets", "ថេប្លេត", "Tablets"),
            ("phone-accessories", "គ្រឿងបន្លាស់ទូរស័ព្ទ", "Accessories"),
        ],
    },
    {
        "slug": "computers-electronics",
        "name_km": "កុំព្យូទ័រ និងអេឡិចត្រូនិក",
        "name_en": "Computers & Electronics",
        "icon": "laptop",
        "sort_order": 2,
        "attribute_schema": {
            "fields": {
                "brand": {"type": "string", "max_length": 40},
                "model": {"type": "string", "max_length": 60},
                "ram_gb": {"type": "int", "min": 1, "max": 512},
                "storage_gb": {"type": "int", "min": 32, "max": 16384},
                "screen_size": {"type": "string", "max_length": 20},
            }
        },
        "children": [
            ("laptops", "កុំព្យូទ័រយួរដៃ", "Laptops"),
            ("desktops", "កុំព្យូទ័រលើតុ", "Desktops"),
            ("cameras", "កាមេរ៉ា", "Cameras"),
        ],
    },
    {
        "slug": "vehicles",
        "name_km": "យានយន្ត",
        "name_en": "Vehicles",
        "icon": "car",
        "sort_order": 3,
        "attribute_schema": {
            "fields": {
                "brand": {"type": "string", "max_length": 40},
                "model": {"type": "string", "max_length": 60},
                "year": {"type": "int", "min": 1970, "max": 2028},
                "mileage_km": {"type": "int", "min": 0, "max": 1500000},
                "transmission": {"type": "enum", "choices": ["automatic", "manual"]},
                "fuel_type": {"type": "enum", "choices": ["gasoline", "diesel", "hybrid", "electric"]},
                "plate_type": {"type": "enum", "choices": ["tax_paper", "plate_number"]},
            }
        },
        "children": [
            ("cars", "រថយន្ត", "Cars"),
            ("motorcycles", "ម៉ូតូ", "Motorcycles"),
            ("bicycles", "កង់", "Bicycles"),
            ("auto-parts", "គ្រឿងបន្លាស់យានយន្ត", "Auto Parts & Accessories"),
        ],
    },
    {
        "slug": "real-estate",
        "name_km": "អចលនទ្រព្យ",
        "name_en": "Real Estate",
        "icon": "building-2",
        "sort_order": 4,
        "attribute_schema": {
            "fields": {
                "property_type": {"type": "enum", "choices": ["house", "condo", "land", "shophouse", "room"]},
                "listing_purpose": {"type": "enum", "choices": ["sale", "rent"]},
                "size_sqm": {"type": "number"},
                "bedrooms": {"type": "int", "min": 0, "max": 50},
                "bathrooms": {"type": "int", "min": 0, "max": 50},
                "floor": {"type": "int", "min": 0, "max": 150},
            }
        },
        "children": [
            ("condos-apartments", "ខុនដូ និងអាផាតមិន", "Condos & Apartments"),
            ("houses-villas", "ផ្ទះ និងវីឡា", "Houses & Villas"),
            ("land", "ដីឡូតិ៍ និងដីកសិកម្ម", "Land"),
        ],
    },
    {
        "slug": "fashion",
        "name_km": "សម្លៀកបំពាក់ និងម៉ូដ",
        "name_en": "Fashion",
        "icon": "shirt",
        "sort_order": 5,
        "attribute_schema": {
            "fields": {
                "brand": {"type": "string", "max_length": 40},
                "size": {"type": "string", "max_length": 20},
                "color": {"type": "string", "max_length": 30},
            }
        },
        "children": [
            ("mens-fashion", "ម៉ូដបុរស", "Men's Fashion"),
            ("womens-fashion", "ម៉ូដនារី", "Women's Fashion"),
            ("shoes-bags", "ស្បែកជើង និងកាបូប", "Shoes & Bags"),
            ("watches-jewelry", "នាឡិកា និងគ្រឿងអលង្ការ", "Watches & Jewelry"),
        ],
    },
    {
        "slug": "home-furniture",
        "name_km": "ផ្ទះសម្បែង និងគ្រឿងសង្ហារិម",
        "name_en": "Home & Furniture",
        "icon": "sofa",
        "sort_order": 6,
        "attribute_schema": {
            "fields": {
                "material": {"type": "string", "max_length": 40},
                "color": {"type": "string", "max_length": 30},
            }
        },
        "children": [
            ("furniture", "គ្រឿងសង្ហារិម", "Furniture"),
            ("home-appliances", "ឧបករណ៍ប្រើប្រាស់ក្នុងផ្ទះ", "Home Appliances"),
        ],
    },
    {
        "slug": "food-drinks",
        "name_km": "អាហារ និងភេសជ្ជៈ",
        "name_en": "Food & Drinks",
        "icon": "utensils",
        "sort_order": 7,
        "attribute_schema": {
            "fields": {
                "origin": {"type": "string", "max_length": 40},
                "expiry_info": {"type": "string", "max_length": 40},
            }
        },
        "children": [
            ("beverages", "ភេសជ្ជៈ", "Beverages"),
            ("snacks-sweets", "អាហារសម្រន់ និងបង្អែម", "Snacks & Sweets"),
            ("fresh-produce", "ផលិតផលកសិកម្ម និងស្រស់", "Fresh Produce"),
        ],
    },
    {
        "slug": "beauty-health",
        "name_km": "សុខភាព និងសម្រស់",
        "name_en": "Health & Beauty",
        "icon": "sparkles",
        "sort_order": 8,
        "attribute_schema": {
            "fields": {
                "brand": {"type": "string", "max_length": 40},
                "volume": {"type": "string", "max_length": 30},
            }
        },
        "children": [
            ("skincare-makeup", "ថែរក្សាស្បែក និងគ្រឿងសម្អាង", "Skincare & Makeup"),
            ("perfumes", "ទឹកអប់", "Perfumes"),
            ("supplements", "សុខភាព និងវីតាមីន", "Health & Supplements"),
        ],
    },
    {
        "slug": "baby-kids",
        "name_km": "ទារក និងកុមារ",
        "name_en": "Baby & Kids",
        "icon": "baby",
        "sort_order": 9,
        "attribute_schema": {
            "fields": {
                "brand": {"type": "string", "max_length": 40},
                "age_range": {"type": "string", "max_length": 30},
            }
        },
        "children": [
            ("baby-gear", "សម្ភារៈទារក", "Baby Gear"),
            ("kids-toys", "ប្រដាប់ក្មេងលេង", "Toys"),
            ("kids-clothing", "សម្លៀកបំពាក់កុមារ", "Kids Clothing"),
        ],
    },
    {
        "slug": "pets",
        "name_km": "សត្វចិញ្ចឹម",
        "name_en": "Pets",
        "icon": "paw-print",
        "sort_order": 10,
        "attribute_schema": {
            "fields": {
                "breed": {"type": "string", "max_length": 40},
                "age": {"type": "string", "max_length": 30},
            }
        },
        "children": [
            ("dogs-cats", "ឆ្កែ និងឆ្មា", "Dogs & Cats"),
            ("pet-supplies", "ចំណី និងសម្ភារៈសត្វ", "Pet Supplies"),
        ],
    },
    {
        "slug": "sports-hobbies",
        "name_km": "កីឡា និងការកម្សាន្ត",
        "name_en": "Sports & Hobbies",
        "icon": "dumbbell",
        "sort_order": 11,
        "attribute_schema": {
            "fields": {
                "brand": {"type": "string", "max_length": 40},
            }
        },
        "children": [
            ("sports-gear", "សម្ភារៈកីឡា", "Sports Gear"),
            ("musical-instruments", "ឧបករណ៍ភ្លេង", "Musical Instruments"),
            ("books-games", "សៀវភៅ និងហ្គេម", "Books & Games"),
        ],
    },
    {
        "slug": "jobs-services",
        "name_km": "ការងារ និងសេវាកម្ម",
        "name_en": "Jobs & Services",
        "icon": "briefcase",
        "sort_order": 12,
        "attribute_schema": {
            "fields": {
                "service_area": {"type": "string", "max_length": 60},
                "experience": {"type": "string", "max_length": 60},
            }
        },
        "children": [
            ("services", "សេវាកម្មទូទៅ", "Services"),
            ("jobs", "ឱកាសការងារ", "Jobs"),
        ],
    },
    {
        "slug": "general",
        "name_km": "ទំនិញទូទៅ",
        "name_en": "General",
        "icon": "layout-grid",
        "sort_order": 13,
        "attribute_schema": {"fields": {}},
        "children": [],
    },
]

# All 25 Cambodia Capital & Provinces + key Districts/Khans
PROVINCES_DATA: list[tuple[str, str, str, list[tuple[str, str, str]]]] = [
    (
        "phnom-penh",
        "រាជធានីភ្នំពេញ",
        "Phnom Penh",
        [
            ("pp-chamkar-mon", "ខណ្ឌចំការមន", "Chamkar Mon"),
            ("pp-bkk", "ខណ្ឌបឹងកេងកង", "Boeng Keng Kang"),
            ("pp-toul-kork", "ខណ្ឌទួលគោក", "Tuol Kouk"),
            ("pp-daun-penh", "ខណ្ឌដូនពេញ", "Daun Penh"),
            ("pp-7-makara", "ខណ្ឌ៧មករា", "Prampir Makara"),
            ("pp-sen-sok", "ខណ្ឌសែនសុខ", "Sen Sok"),
            ("pp-mean-chey", "ខណ្ឌមានជ័យ", "Mean Chey"),
            ("pp-chroy-changvar", "ខណ្ឌជ្រោយចង្វារ", "Chroy Changvar"),
            ("pp-russey-keo", "ខណ្ឌឫស្សីកែវ", "Russey Keo"),
            ("pp-por-senchey", "ខណ្ឌពោធិ៍សែនជ័យ", "Por Senchey"),
        ],
    ),
    (
        "siem-reap",
        "ខេត្តសៀមរាប",
        "Siem Reap",
        [
            ("sr-city", "ក្រុងសៀមរាប", "Siem Reap City"),
            ("sr-puok", "ស្រុកពួក", "Puok"),
        ],
    ),
    (
        "battambang",
        "ខេត្តបាត់ដំបង",
        "Battambang",
        [
            ("btb-city", "ក្រុងបាត់ដំបង", "Battambang City"),
        ],
    ),
    (
        "preah-sihanouk",
        "ខេត្តព្រះសីហនុ",
        "Preah Sihanouk",
        [
            ("shv-city", "ក្រុងព្រះសីហនុ", "Sihanoukville"),
        ],
    ),
    ("kandal", "ខេត្តកណ្តាល", "Kandal", [("kd-ta-khmau", "ក្រុងតាខ្មៅ", "Ta Khmau")]),
    ("kampong-cham", "ខេត្តកំពង់ចាម", "Kampong Cham", [("kpc-city", "ក្រុងកំពង់ចាម", "Kampong Cham City")]),
    ("kampong-speu", "ខេត្តកំពង់ស្ពឺ", "Kampong Speu", [("kps-chbar-mon", "ក្រុងច្បារមន", "Chbar Mon")]),
    ("kampong-thom", "ខេត្តកំពង់ធំ", "Kampong Thom", [("kpt-stueng-saen", "ក្រុងស្ទឹងសែន", "Stueng Saen")]),
    ("kampong-chhnang", "ខេត្តកំពង់ឆ្នាំង", "Kampong Chhnang", []),
    ("kampot", "ខេត្តកំពត", "Kampot", [("kp-city", "ក្រុងកំពត", "Kampot City")]),
    ("kep", "ខេត្តកែប", "Kep", []),
    ("koh-kong", "ខេត្តកោះកុង", "Koh Kong", []),
    ("kratie", "ខេត្តក្រចេះ", "Kratie", []),
    ("mondulkiri", "ខេត្តមណ្ឌលគិរី", "Mondulkiri", []),
    ("oddar-meanchey", "ខេត្តឧត្តរមានជ័យ", "Oddar Meanchey", []),
    ("pailin", "ខេត្តប៉ៃលិន", "Pailin", []),
    ("preah-vihear", "ខេត្តព្រះវិហារ", "Preah Vihear", []),
    ("prey-veng", "ខេត្តព្រៃវែង", "Prey Veng", []),
    ("pursat", "ខេត្តពោធិ៍សាត់", "Pursat", []),
    ("ratanakiri", "ខេត្តរតនគិរី", "Ratanakiri", []),
    ("stung-treng", "ខេត្តស្ទឹងត្រែង", "Stung Treng", []),
    ("svay-rieng", "ខេត្តស្វាយរៀង", "Svay Rieng", [("svr-bavet", "ក្រុងបាវិត", "Bavet")]),
    ("takeo", "ខេត្តតាកែវ", "Takeo", []),
    ("banteay-meanchey", "ខេត្តបន្ទាយមានជ័យ", "Banteay Meanchey", [("bmc-poipet", "ក្រុងប៉ោយប៉ែត", "Poipet")]),
    ("tboung-khmum", "ខេត្តត្បូងឃ្មុំ", "Tboung Khmum", []),
]


class Command(BaseCommand):
    help = "Idempotently seed Cambodia 25 provinces/districts and 8 core marketplace categories (prod-safe)."

    def handle(self, *args, **options):
        cat_count = 0
        for item in CATEGORIES_DATA:
            parent, _ = Category.objects.update_or_create(
                slug=item["slug"],
                defaults={
                    "parent": None,
                    "name_km": item["name_km"],
                    "name_en": item["name_en"],
                    "icon": item["icon"],
                    "sort_order": item["sort_order"],
                    "attribute_schema": item["attribute_schema"],
                    "is_active": True,
                },
            )
            cat_count += 1
            for idx, (cslug, ckm, cen) in enumerate(item["children"], start=1):
                Category.objects.update_or_create(
                    slug=cslug,
                    defaults={
                        "parent": parent,
                        "name_km": ckm,
                        "name_en": cen,
                        "icon": item["icon"],
                        "sort_order": idx,
                        "attribute_schema": {},
                        "is_active": True,
                    },
                )
                cat_count += 1

        loc_count = 0
        for idx, (slug, name_km, name_en, districts) in enumerate(PROVINCES_DATA, start=1):
            prov, _ = Location.objects.update_or_create(
                slug=slug,
                defaults={
                    "parent": None,
                    "level": Location.Level.PROVINCE,
                    "name_km": name_km,
                    "name_en": name_en,
                    "sort_order": idx,
                },
            )
            loc_count += 1
            for d_idx, (dslug, dkm, den) in enumerate(districts, start=1):
                Location.objects.update_or_create(
                    slug=dslug,
                    defaults={
                        "parent": prov,
                        "level": Location.Level.DISTRICT,
                        "name_km": dkm,
                        "name_en": den,
                        "sort_order": d_idx,
                    },
                )
                loc_count += 1

        invalidate_hierarchy_caches()
        from django.core.cache import cache

        cache.delete_many(["ref:categories:v1", "ref:locations:v1"])
        self.stdout.write(
            self.style.SUCCESS(f"Seeded {cat_count} categories and {loc_count} locations (25 provinces).")
        )
