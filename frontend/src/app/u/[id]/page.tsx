import { notFound } from "next/navigation";
import { BadgeCheck, Calendar, User as UserIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ListingFeedClient } from "@/components/listings/ListingFeedClient";
import { fetchListingsSSR, fetchSellerProfileSSR } from "@/lib/api/server";
import { getServerI18n } from "@/lib/i18n/server";
import { formatJoinedDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function PublicSellerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [{ lang, t }, seller, feed] = await Promise.all([
    getServerI18n(),
    fetchSellerProfileSSR(id),
    fetchListingsSSR({ seller_id: id, limit: 20, sort: "newest" }),
  ]);

  if (!seller) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <section className="rounded-card border border-border bg-card p-5 sm:p-6 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-chip-bg text-chip-fg">
            <UserIcon className="h-8 w-8" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-foreground">
                {seller.display_name}
              </h1>
              {seller.is_verified_contact && (
                <Badge variant="verified">
                  <BadgeCheck className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  <span>{t.listing.verifiedSeller}</span>
                </Badge>
              )}
            </div>
            <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
              <Calendar className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>
                {t.listing.joined} {formatJoinedDate(seller.joined_at, lang)}
              </span>
            </p>
          </div>
          <div className="flex gap-4 shrink-0">
            <div className="rounded-btn border border-border bg-muted/40 px-4 py-2 text-center">
              <div className="text-lg font-extrabold text-primary tabular-nums">
                {seller.active_listings_count}
              </div>
              <div className="text-xs text-muted-foreground">
                {t.listing.activeItems}
              </div>
            </div>
            <div className="rounded-btn border border-border bg-muted/40 px-4 py-2 text-center">
              <div className="text-lg font-extrabold text-foreground tabular-nums">
                {seller.sold_listings_count}
              </div>
              <div className="text-xs text-muted-foreground">
                {t.listing.soldItems}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-base sm:text-lg font-bold text-foreground">
          {t.listing.activeItems}
        </h2>
        <ListingFeedClient
          initialItems={feed.items}
          initialCursor={feed.next_cursor}
          initialHasMore={feed.has_more}
          queryParams={{ seller_id: id, sort: "newest" }}
        />
      </section>
    </div>
  );
}
