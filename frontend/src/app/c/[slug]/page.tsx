import Link from "next/link";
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

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [{ lang, t }, categories, locations, feed] = await Promise.all([
    getServerI18n(),
    fetchCategoriesSSR(),
    fetchLocationsSSR(),
    fetchListingsSSR({ category: slug, limit: 20, sort: "newest" }),
  ]);

  const currentCat = categories.find((c) => c.slug === slug);
  if (!currentCat && categories.length > 0) {
    notFound();
  }

  const children = currentCat
    ? categories.filter((c) => c.parent_id === currentCat.id)
    : [];
  const heading = currentCat
    ? lang === "km"
      ? currentCat.name_km
      : currentCat.name_en
    : slug;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <nav className="text-xs text-muted-foreground">
            <Link href="/" className="hover:text-primary">
              {t.nav.home}
            </Link>
            <span className="mx-1.5">/</span>
            <span className="text-foreground font-semibold">{heading}</span>
          </nav>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">
            {heading}
          </h1>
        </div>
        <div className="lg:hidden">
          <FilterSheet
            categories={categories}
            locations={locations}
            current={{ category: slug }}
          />
        </div>
      </div>

      {children.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {children.map((sub) => (
            <Link
              key={sub.id}
              href={`/c/${sub.slug}`}
              className="inline-flex min-h-[44px] items-center rounded-chip border border-border bg-card px-3.5 py-1.5 text-sm font-semibold text-foreground hover:border-primary hover:bg-chip-bg"
            >
              {lang === "km" ? sub.name_km : sub.name_en}
            </Link>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5">
        <div className="hidden lg:block">
          <FilterSheet
            categories={categories}
            locations={locations}
            current={{ category: slug }}
          />
        </div>
        <div className="min-w-0">
          <ListingFeedClient
            initialItems={feed.items}
            initialCursor={feed.next_cursor}
            initialHasMore={feed.has_more}
            queryParams={{ category: slug, sort: "newest" }}
          />
        </div>
      </div>
    </div>
  );
}
