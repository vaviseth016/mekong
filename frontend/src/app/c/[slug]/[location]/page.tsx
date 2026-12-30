import type { Metadata } from "next";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { notFound } from "next/navigation";
import { ListingFeedClient } from "@/components/listings/ListingFeedClient";
import { FilterSheet } from "@/components/listings/FilterSheet";
import {
  fetchCategoriesSSR,
  fetchListingsSSR,
  fetchLocationsSSR,
} from "@/lib/api/server";
import { getServerI18n } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; location: string }>;
}): Promise<Metadata> {
  const { slug, location } = await params;
  const [{ lang, t }, categories, locations] = await Promise.all([
    getServerI18n(),
    fetchCategoriesSSR(),
    fetchLocationsSSR(),
  ]);
  const cat = categories.find((c) => c.slug === slug);
  const loc = locations.find((l) => l.slug === location);
  if (!cat || !loc) {
    return { title: "Not found" };
  }
  const catLabel = lang === "km" ? cat.name_km : cat.name_en;
  const locLabel = lang === "km" ? loc.name_km : loc.name_en;
  const title =
    lang === "km"
      ? `${catLabel} ${t.category.inLocation}${locLabel}`
      : `${catLabel} ${t.category.inLocation} ${locLabel}`;
  const description = `${title} — ${t.brandTagline}`;
  const canonical = `/c/${slug}/${location}`;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      type: "website",
    },
  };
}

export default async function CategoryLocationPage({
  params,
}: {
  params: Promise<{ slug: string; location: string }>;
}) {
  const { slug, location } = await params;
  const [{ lang, t }, categories, locations, feed] = await Promise.all([
    getServerI18n(),
    fetchCategoriesSSR(),
    fetchLocationsSSR(),
    fetchListingsSSR(
      { category: slug, location, limit: 20, sort: "newest" },
      { revalidate: 30 }
    ),
  ]);

  const currentCat = categories.find((c) => c.slug === slug);
  const currentLoc = locations.find((l) => l.slug === location);
  if (!currentCat || !currentLoc) {
    notFound();
  }

  const parentCat = currentCat.parent_id
    ? categories.find((c) => c.id === currentCat.parent_id)
    : undefined;
  const childCats = categories.filter((c) => c.parent_id === currentCat.id);

  const parentLoc = currentLoc.parent_id
    ? locations.find((l) => l.id === currentLoc.parent_id)
    : undefined;
  const childLocs = locations.filter((l) => l.parent_id === currentLoc.id);

  const catLabel = lang === "km" ? currentCat.name_km : currentCat.name_en;
  const locLabel = lang === "km" ? currentLoc.name_km : currentLoc.name_en;
  const heading =
    lang === "km"
      ? `${catLabel} ${t.category.inLocation}${locLabel}`
      : `${catLabel} ${t.category.inLocation} ${locLabel}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <nav className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Link href="/" className="hover:text-primary">
              {t.nav.home}
            </Link>
            <span>/</span>
            {parentCat && (
              <>
                <Link href={`/c/${parentCat.slug}`} className="hover:text-primary">
                  {lang === "km" ? parentCat.name_km : parentCat.name_en}
                </Link>
                <span>/</span>
              </>
            )}
            <Link href={`/c/${slug}`} className="hover:text-primary">
              {catLabel}
            </Link>
            <span>/</span>
            {parentLoc && (
              <>
                <Link href={`/c/${slug}/${parentLoc.slug}`} className="hover:text-primary">
                  {lang === "km" ? parentLoc.name_km : parentLoc.name_en}
                </Link>
                <span>/</span>
              </>
            )}
            <span className="font-semibold text-foreground">{locLabel}</span>
          </nav>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground flex items-center gap-2">
            <span>{heading}</span>
          </h1>
        </div>
        <div className="lg:hidden">
          <FilterSheet
            categories={categories}
            locations={locations}
            current={{ category: slug, location }}
          />
        </div>
      </div>

      {childCats.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {childCats.map((sub) => (
            <Link
              key={sub.id}
              href={`/c/${sub.slug}/${location}`}
              className="inline-flex min-h-[44px] items-center rounded-chip border border-border bg-card px-3.5 py-1.5 text-sm font-semibold text-foreground hover:border-primary hover:bg-chip-bg"
            >
              {lang === "km" ? sub.name_km : sub.name_en}
            </Link>
          ))}
        </div>
      )}

      {childLocs.length > 0 && (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <MapPin className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
            <span>{t.category.browseByDistrict}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {childLocs.slice(0, 10).map((dist) => (
              <Link
                key={dist.id}
                href={`/c/${slug}/${dist.slug}`}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-chip border border-border bg-muted/40 px-3 py-1.5 text-xs font-semibold text-foreground hover:border-primary hover:bg-chip-bg"
              >
                <span>{lang === "km" ? dist.name_km : dist.name_en}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5">
        <div className="hidden lg:block">
          <FilterSheet
            categories={categories}
            locations={locations}
            current={{ category: slug, location }}
          />
        </div>
        <div className="min-w-0">
          <ListingFeedClient
            initialItems={feed.items}
            initialCursor={feed.next_cursor}
            initialHasMore={feed.has_more}
            queryParams={{ category: slug, location, sort: "newest" }}
          />
        </div>
      </div>
    </div>
  );
}
