import Link from "next/link";
import { ArrowRight, Plus, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CategoryIcon } from "@/components/listings/CategoryIcon";
import { ListingFeedClient } from "@/components/listings/ListingFeedClient";
import { fetchCategoriesSSR, fetchListingsSSR } from "@/lib/api/server";
import { getServerI18n } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [{ lang, t }, categories, feed] = await Promise.all([
    getServerI18n(),
    fetchCategoriesSSR(),
    fetchListingsSSR({ limit: 20, sort: "newest" }),
  ]);

  const rootCategories = categories.filter((c) => !c.parent_id).slice(0, 8);

  return (
    <div className="space-y-5 sm:space-y-8">
      <section className="rounded-card border border-border bg-card p-4 sm:p-6 lg:p-7 shadow-card">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-chip bg-verified-soft px-3 py-1.5 text-xs font-semibold text-verified-soft-fg">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.home.trustBadge}</span>
            </span>
            <h1 className="text-xl sm:text-2xl lg:text-[28px] font-extrabold leading-[1.45] text-foreground">
              {t.home.heroTitle}
            </h1>
            <p className="text-[15px] text-muted-foreground khmer-safe">
              {t.home.heroSubtitle}
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 shrink-0">
            <Button asChild variant="cta" size="lg">
              <Link href="/sell">
                <Plus className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
                <span>{t.nav.sell}</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/search">
                <span>{t.home.viewAll}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {rootCategories.length > 0 && (
        <section aria-labelledby="categories-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 id="categories-heading" className="text-base sm:text-lg font-bold text-foreground">
              {t.home.categories}
            </h2>
            <Link
              href="/search"
              className="inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-primary hover:underline"
            >
              <span>{t.home.allCategories}</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-4 lg:grid-cols-8 gap-2 sm:gap-3">
            {rootCategories.map((cat) => (
              <Link
                key={cat.id}
                href={`/c/${cat.slug}`}
                className="flex min-h-[82px] flex-col items-center justify-center gap-1.5 sm:gap-2 rounded-card border border-border bg-card px-1.5 py-2.5 sm:p-3 text-center shadow-card transition-colors hover:border-primary hover:bg-chip-bg/40"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-chip-bg text-chip-fg">
                  <CategoryIcon icon={cat.icon || cat.slug} className="h-5 w-5" />
                </span>
                <span className="line-clamp-2 text-[12px] font-semibold leading-[1.35] text-foreground">
                  {lang === "km" ? cat.name_km : cat.name_en}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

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
