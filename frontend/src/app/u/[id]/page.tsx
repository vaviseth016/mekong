import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { BadgeCheck, Calendar, MapPin, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { ShareProfileButton } from "@/components/profile/ShareProfileButton";
import { ListingFeedClient } from "@/components/listings/ListingFeedClient";
import { fetchListingsSSR, fetchSellerProfileSSR } from "@/lib/api/server";
import { getServerI18n } from "@/lib/i18n/server";
import { formatJoinedDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const [{ lang, t }, seller] = await Promise.all([
    getServerI18n(),
    fetchSellerProfileSSR(id),
  ]);
  if (!seller) {
    return { title: "Seller not found" };
  }
  const provinceName =
    lang === "km"
      ? seller.default_province_km || seller.default_province_en
      : seller.default_province_en || seller.default_province_km;
  const description = provinceName
    ? `${seller.display_name} (${provinceName}) — ${t.brandTagline}`
    : `${seller.display_name} — ${t.brandTagline}`;
  const canonical = seller.username
    ? `/u/${seller.username}`
    : `/u/${seller.id}`;
  return {
    title: seller.display_name,
    description,
    alternates: { canonical },
    openGraph: {
      title: seller.display_name,
      description,
      url: canonical,
      type: "profile",
      images: seller.avatar_url ? [{ url: seller.avatar_url }] : undefined,
    },
  };
}

export default async function PublicSellerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [{ lang, t }, seller] = await Promise.all([
    getServerI18n(),
    fetchSellerProfileSSR(id),
  ]);

  if (!seller) {
    notFound();
  }

  // Canonical 301 redirect from /u/<uuid> (or wrong casing) to /u/<username>
  const decodedParam = decodeURIComponent(id).toLowerCase();
  if (seller.username && decodedParam !== seller.username.toLowerCase()) {
    permanentRedirect(`/u/${seller.username}`);
  }

  const feed = await fetchListingsSSR({
    seller_id: seller.id,
    limit: 20,
    sort: "newest",
  });

  const provinceName =
    lang === "km"
      ? seller.default_province_km || seller.default_province_en
      : seller.default_province_en || seller.default_province_km;

  return (
    <div className="space-y-6">
      <section className="rounded-card border border-border bg-card p-5 sm:p-6 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <UserAvatar
            src={seller.avatar_url}
            name={seller.display_name}
            size="xl"
            className="ring-2 ring-border"
          />
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-foreground truncate">
                {seller.display_name}
              </h1>
              {seller.username && (
                <span className="text-sm font-semibold text-primary">
                  @{seller.username}
                </span>
              )}
              {seller.is_verified_contact && (
                <Badge variant="verified">
                  <BadgeCheck className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  <span>{t.listing.verifiedSeller}</span>
                </Badge>
              )}
              {seller.is_phone_verified && (
                <Badge variant="verified">
                  <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  <span>{t.telegramVerify.verifiedBadge}</span>
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              {provinceName && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>{provinceName}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {t.listing.joined} {formatJoinedDate(seller.joined_at, lang)}
                </span>
              </span>
            </div>
            <div className="pt-1">
              <ShareProfileButton />
            </div>
          </div>
          <div className="flex gap-3 shrink-0">
            <div className="rounded-btn border border-border bg-muted/40 px-4 py-2.5 text-center min-w-[84px]">
              <div className="text-lg font-extrabold text-primary tabular-nums">
                {seller.active_listings_count}
              </div>
              <div className="text-xs text-muted-foreground">
                {t.listing.activeItems}
              </div>
            </div>
            <div className="rounded-btn border border-border bg-muted/40 px-4 py-2.5 text-center min-w-[84px]">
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
          {t.listing.activeItems} ({seller.active_listings_count})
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
