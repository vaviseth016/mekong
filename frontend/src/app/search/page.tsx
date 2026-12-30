import type { Metadata } from "next";
import Link from "next/link";
import { Percent, X } from "lucide-react";
import { FilterSheet } from "@/components/listings/FilterSheet";
import { ListingFeedClient } from "@/components/listings/ListingFeedClient";
import { SaveSearchButton } from "@/components/listings/SaveSearchButton";
import {
  fetchCategoriesSSR,
  fetchListingsSSR,
  fetchLocationsSSR,
} from "@/lib/api/server";
import { getServerI18n } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{
  q?: string;
  category?: string;
  location?: string;
  min_price?: string;
  max_price?: string;
  condition?: string;
  price_type?: string;
  on_sale?: string;
  sort?: string;
}>;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const [sp, { t }] = await Promise.all([searchParams, getServerI18n()]);
  const hasFacetParams = Boolean(
    sp.q ||
      sp.category ||
      sp.location ||
      sp.min_price ||
      sp.max_price ||
      sp.condition ||
      sp.price_type ||
      sp.on_sale === "true" ||
      (sp.sort && sp.sort !== "newest")
  );
  return {
    title: sp.q ? `${sp.q} — ${t.search.title}` : t.search.title,
    alternates: { canonical: "/search" },
    robots: hasFacetParams ? { index: false, follow: true } : undefined,
  };
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;
  const sortMode = sp.sort || "newest";
  const [{ lang, t }, categories, locations, feed] = await Promise.all([
    getServerI18n(),
    fetchCategoriesSSR(),
    fetchLocationsSSR(),
    fetchListingsSSR({
      q: sp.q,
      category: sp.category,
      location: sp.location,
      min_price: sp.min_price,
      max_price: sp.max_price,
      condition: sp.condition,
      price_type: sp.price_type,
      on_sale: sp.on_sale === "true" ? "true" : undefined,
      sort: sortMode,
      limit: 20,
    }),
  ]);

  const catMap = new Map(categories.map((c) => [c.slug, c]));
  const locMap = new Map(locations.map((l) => [l.slug, l]));

  const conditionLabelMap: Record<string, string> = {
    new: t.search.conditionNew,
    like_new: t.search.conditionLikeNew,
    used: t.search.conditionUsed,
    refurbished: t.search.conditionRefurbished,
    for_parts: t.search.conditionForParts,
  };
  const priceTypeLabelMap: Record<string, string> = {
    fixed: t.listing.fixed,
    negotiable: t.listing.negotiable,
    free: t.listing.free,
  };

  const activeFilters: Array<{ key: string; label: string }> = [];
  if (sp.q) activeFilters.push({ key: "q", label: sp.q });
  if (sp.category) {
    const c = catMap.get(sp.category);
    activeFilters.push({
      key: "category",
      label: c ? (lang === "km" ? c.name_km : c.name_en) : sp.category,
    });
  }
  if (sp.location) {
    const l = locMap.get(sp.location);
    activeFilters.push({
      key: "location",
      label: l ? (lang === "km" ? l.name_km : l.name_en) : sp.location,
    });
  }
  if (sp.min_price) activeFilters.push({ key: "min_price", label: `≥ $${sp.min_price}` });
  if (sp.max_price) activeFilters.push({ key: "max_price", label: `≤ $${sp.max_price}` });
  if (sp.condition) {
    activeFilters.push({
      key: "condition",
      label: conditionLabelMap[sp.condition] || sp.condition,
    });
  }
  if (sp.price_type) {
    activeFilters.push({
      key: "price_type",
      label: priceTypeLabelMap[sp.price_type] || sp.price_type,
    });
  }
  if (sp.on_sale === "true") {
    activeFilters.push({
      key: "on_sale",
      label: t.home.onSale,
    });
  }

  function buildUrl(overrides: Record<string, string | undefined>): string {
    const qs = new URLSearchParams();
    const merged = { ...sp, ...overrides };
    for (const [k, v] of Object.entries(merged)) {
      if (v && !(k === "sort" && v === "newest")) qs.set(k, v);
    }
    const str = qs.toString();
    return str ? `/search?${str}` : "/search";
  }

  const totalCount = feed.total_count ?? feed.items.length;
  const sortOptions = [
    { key: "newest", label: t.search.sortNewest },
    { key: "price_asc", label: t.search.sortPriceAsc },
    { key: "price_desc", label: t.search.sortPriceDesc },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">
            {t.search.title}
          </h1>
          <span className="text-sm font-semibold text-muted-foreground tabular-nums">
            ({totalCount} {t.search.resultsCount})
          </span>
        </div>
        <div className="lg:hidden">
          <FilterSheet
            categories={categories}
            locations={locations}
            current={sp}
          />
        </div>
      </div>

      {activeFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {activeFilters.map((f) => (
            <Link
              key={f.key}
              href={buildUrl({ [f.key]: undefined })}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-chip bg-chip-bg px-3.5 py-1.5 text-xs font-semibold text-chip-fg hover:opacity-80"
            >
              <span>{f.label}</span>
              <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            </Link>
          ))}
          <Link
            href="/search"
            className="inline-flex min-h-[44px] items-center px-2 text-xs font-semibold text-primary hover:underline"
          >
            {t.search.resetFilters}
          </Link>
          <div className="ml-auto">
            <SaveSearchButton
              queryParams={{
                q: sp.q,
                category: sp.category,
                location: sp.location,
                min_price: sp.min_price,
                max_price: sp.max_price,
                condition: sp.condition,
                price_type: sp.price_type,
                on_sale: sp.on_sale === "true" ? "true" : undefined,
                sort: sortMode !== "newest" ? sortMode : undefined,
              }}
              defaultName={activeFilters.map((f) => f.label).join(" • ")}
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5">
        <div className="hidden lg:block">
          <FilterSheet
            categories={categories}
            locations={locations}
            current={sp}
          />
        </div>
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {sortOptions.map((opt) => (
              <Link
                key={opt.key}
                href={buildUrl({ sort: opt.key })}
                className={`inline-flex min-h-[44px] items-center rounded-chip px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  sortMode === opt.key
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-card text-foreground hover:bg-muted"
                }`}
              >
                {opt.label}
              </Link>
            ))}
            <Link
              href={buildUrl({
                on_sale: sp.on_sale === "true" ? undefined : "true",
              })}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-chip border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                sp.on_sale === "true"
                  ? "border-destructive bg-destructive text-destructive-foreground"
                  : "border-destructive/40 bg-destructive-soft text-destructive-soft-fg hover:opacity-85"
              }`}
            >
              <Percent className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
              <span>{t.home.onSale}</span>
            </Link>
          </div>

          <ListingFeedClient
            key={JSON.stringify(sp)}
            initialItems={feed.items}
            initialCursor={feed.next_cursor}
            initialHasMore={feed.has_more}
            queryParams={{
              q: sp.q,
              category: sp.category,
              location: sp.location,
              min_price: sp.min_price,
              max_price: sp.max_price,
              condition: sp.condition,
              price_type: sp.price_type,
              on_sale: sp.on_sale === "true" ? "true" : undefined,
              sort: sortMode,
            }}
          />
        </div>
      </div>
    </div>
  );
}
