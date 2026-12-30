import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, MapPin, Percent, Tag } from "lucide-react";
import { CategoryGridSection } from "@/components/listings/CategoryGridSection";
import { ListingFeedClient } from "@/components/listings/ListingFeedClient";
import {
  fetchCategoriesSSR,
  fetchListingsSSR,
  fetchLocationsSSR,
} from "@/lib/api/server";
import { getServerI18n } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

const QUICK_PROVINCE_SLUGS = [
  "phnom-penh",
  "siem-reap",
  "preah-sihanouk",
  "battambang",
  "kandal",
];

export default async function HomePage() {
  const [{ lang, t }, categories, locations, feed] = await Promise.all([
    getServerI18n(),
    fetchCategoriesSSR(),
    fetchLocationsSSR(),
    fetchListingsSSR(
      { limit: 20, sort: "newest", include_total_count: "false" },
      { revalidate: 30 }
    ),
  ]);

  const rootCategories = categories.filter((c) => !c.parent_id);
  const quickProvinces = QUICK_PROVINCE_SLUGS.map((slug) =>
    locations.find((loc) => loc.slug === slug)
  ).filter((loc): loc is NonNullable<typeof loc> => Boolean(loc));

  return (
    <div className="space-y-5 sm:space-y-6">
      <h1 className="sr-only">{t.home.heroTitle}</h1>

      <CategoryGridSection categories={rootCategories} />

      <nav
        aria-label="Quick filters"
        className="flex items-center gap-2 overflow-x-auto pb-1 -mx-3 px-3 sm:mx-0 sm:px-0"
      >
        <Link
          href="/search?on_sale=true"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-chip border sale-chip-surface px-3.5 py-1.5 text-xs font-bold shadow-card transition-opacity hover:opacity-85"
        >
          <Percent className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>{t.home.onSale}</span>
        </Link>
        {quickProvinces.map((prov) => (
          <Link
            key={prov.id}
            href={`/search?location=${encodeURIComponent(prov.slug)}`}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-chip border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-card transition-colors hover:border-primary hover:bg-chip-bg"
          >
            <MapPin
              className="h-3.5 w-3.5 text-primary shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{lang === "km" ? prov.name_km : prov.name_en}</span>
          </Link>
        ))}
        <Link
          href="/search?max_price=50"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-chip border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-card transition-colors hover:border-primary hover:bg-chip-bg"
        >
          <Tag
            className="h-3.5 w-3.5 text-primary shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>{t.home.under50}</span>
        </Link>
      </nav>

      <section aria-labelledby="fresh-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="fresh-heading" className="text-base sm:text-lg font-bold text-foreground">
            {t.home.freshListings}
          </h2>
          <Link
            href="/search"
            className="inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-primary hover:underline"
          >
            <span>{t.home.viewAll}</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>

        <ListingFeedClient
          initialItems={feed.items}
          initialCursor={feed.next_cursor}
          initialHasMore={feed.has_more}
          queryParams={{ sort: "newest" }}
        />
      </section>
    </div>
  );
}
