import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import { Clock, Eye, MapPin, Star, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { ContactRevealBox } from "@/components/listings/ContactRevealBox";
import { StartChatButton } from "@/components/chat/StartChatButton";
import { TrustTierBadge } from "@/components/seller/TrustTierBadge";
import { FollowSellerButton } from "@/components/seller/FollowSellerButton";
import { ImageGallery } from "@/components/listings/ImageGallery";
import { ListingCard } from "@/components/listings/ListingCard";
import { ReportModal } from "@/components/listings/ReportModal";
import { SafetyBanner } from "@/components/listings/SafetyBanner";
import { ShareCard } from "@/components/listings/ShareCard";
import { ViewTracker } from "@/components/listings/ViewTracker";
import {
  fetchCurrentUserSSR,
  fetchListingDetailSSR,
  fetchListingsSSR,
} from "@/lib/api/server";
import { getServerI18n } from "@/lib/i18n/server";
import {
  formatJoinedDate,
  formatKhr,
  formatPriceDisplay,
  formatRelativeDate,
  formatUsd,
} from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const detail = await fetchListingDetailSSR(slug);
  if (!detail) {
    return { title: "Listing not found" };
  }
  const price = formatPriceDisplay(
    detail.price_amount,
    detail.currency,
    detail.price_normalized_usd,
    detail.price_type,
    "km"
  );
  const cover = detail.cover_image?.display_url || detail.cover_image?.thumb_url;
  return {
    title: `${detail.title} — ${price.primary}`,
    description: detail.description?.slice(0, 160) || detail.title,
    alternates: {
      canonical: detail.canonical_path,
    },
    openGraph: {
      title: `${detail.title} (${price.primary})`,
      description: detail.description?.slice(0, 160) || detail.title,
      url: detail.canonical_path,
      type: "website",
      images: cover ? [{ url: cover }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: `${detail.title} (${price.primary})`,
      description: detail.description?.slice(0, 160) || detail.title,
      images: cover ? [cover] : undefined,
    },
  };
}

async function RelatedListingsSection({
  categorySlug,
  excludeId,
  heading,
}: {
  categorySlug: string;
  excludeId: string;
  heading: string;
}) {
  const relatedFeed = await fetchListingsSSR(
    {
      category: categorySlug,
      limit: 5,
      sort: "newest",
      include_total_count: "false",
    },
    { revalidate: 60 }
  );
  const relatedItems = relatedFeed.items
    .filter((item) => item.id !== excludeId)
    .slice(0, 4);

  if (relatedItems.length === 0) return null;

  return (
    <section aria-labelledby="related-heading" className="space-y-3 pt-4 border-t border-border">
      <h2 id="related-heading" className="text-base sm:text-lg font-bold text-foreground">
        {heading}
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 sm:gap-4">
        {relatedItems.map((item) => (
          <ListingCard key={item.id} listing={item} />
        ))}
      </div>
    </section>
  );
}

function RelatedListingsSkeleton() {
  return (
    <div className="space-y-3 pt-4 border-t border-border" aria-hidden="true">
      <div className="h-5 w-40 rounded bg-muted animate-pulse" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 sm:gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="aspect-[4/5] rounded-card border border-border bg-muted/60 animate-pulse"
          />
        ))}
      </div>
    </div>
  );
}

export default async function ListingDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [{ lang, t }, detail, currentUser] = await Promise.all([
    getServerI18n(),
    fetchListingDetailSSR(slug),
    fetchCurrentUserSSR(),
  ]);

  if (!detail) {
    notFound();
  }

  // Canonical SEO redirect (A-05): compare decoded slug against canonical path
  const decodedParam = decodeURIComponent(slug);
  const canonicalSlug = detail.canonical_path.replace(/^\/l\//, "");
  if (decodedParam !== canonicalSlug) {
    permanentRedirect(detail.canonical_path);
  }

  const price = formatPriceDisplay(
    detail.price_amount,
    detail.currency,
    detail.price_normalized_usd,
    detail.price_type,
    lang
  );
  const hasDiscount = Boolean(
    detail.price_type !== "free" &&
      detail.discount_percent &&
      detail.discount_percent >= 5 &&
      detail.original_price_amount
  );
  const originalPriceFormatted = hasDiscount
    ? detail.currency === "KHR"
      ? formatKhr(detail.original_price_amount!)
      : formatUsd(detail.original_price_amount!)
    : null;
  const catName =
    lang === "km" ? detail.category.name_km : detail.category.name_en;
  const locName =
    lang === "km" ? detail.location.name_km : detail.location.name_en;

  const conditionLabel =
    detail.condition === "new"
      ? t.search.conditionNew
      : detail.condition === "like_new"
      ? t.search.conditionLikeNew
      : detail.condition === "refurbished"
      ? t.search.conditionRefurbished
      : detail.condition === "for_parts"
      ? t.search.conditionForParts
      : t.search.conditionUsed;

  const attrEntries = Object.entries(detail.attributes || {}).filter(
    ([, v]) => v !== null && v !== undefined && v !== ""
  );

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: detail.title,
    description: detail.description || detail.title,
    image: detail.images.map((img) => img.display_url || img.thumb_url),
    offers: {
      "@type": "Offer",
      price: detail.price_normalized_usd,
      priceCurrency: "USD",
      availability:
        detail.status === "sold"
          ? "https://schema.org/SoldOut"
          : "https://schema.org/InStock",
    },
  };

  return (
    <div className="space-y-6">
      <ViewTracker listingId={detail.id} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <Link href="/" className="hover:text-primary">
          {t.nav.home}
        </Link>
        <span>/</span>
        <Link href={`/c/${detail.category.slug}`} className="hover:text-primary">
          {catName}
        </Link>
        <span>/</span>
        <span className="truncate max-w-[260px] text-foreground font-semibold">
          {detail.title}
        </span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
        <div className="space-y-5 min-w-0">
          <ImageGallery
            images={detail.images}
            title={detail.title}
            soldLabel={detail.status === "sold" ? t.listing.sold : null}
          />

          <div className="rounded-card border border-border bg-card p-4 sm:p-6 shadow-card space-y-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-[22px] sm:text-[28px] font-extrabold leading-[1.3] text-price tabular-nums">
                  {price.primary}
                </span>
                {originalPriceFormatted && (
                  <span className="text-base font-medium text-muted-foreground line-through tabular-nums">
                    {originalPriceFormatted}
                  </span>
                )}
                {hasDiscount && (
                  <Badge variant="destructive" className="sale-badge-surface border-transparent tabular-nums">
                    -{detail.discount_percent}%
                  </Badge>
                )}
                {price.secondary && (
                  <span className="text-sm font-medium text-muted-foreground tabular-nums">
                    {price.secondary}
                  </span>
                )}
                {detail.price_type === "negotiable" && (
                  <Badge variant="cta">{t.listing.negotiable}</Badge>
                )}
                {detail.status === "sold" && (
                  <Badge variant="destructive">{t.listing.sold}</Badge>
                )}
              </div>

              <h1 className="text-xl sm:text-[26px] font-bold leading-[1.45] text-foreground">
                {detail.title}
              </h1>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>{locName}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>{formatRelativeDate(detail.published_at, lang)}</span>
                </span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Eye className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    {detail.view_count} {t.listing.views}
                  </span>
                </span>
                <Badge variant="muted">{conditionLabel}</Badge>
              </div>
            </div>

            {attrEntries.length > 0 && (
              <div className="border-t border-border pt-4 space-y-2.5">
                <h2 className="text-base font-bold text-foreground">
                  {t.listing.specifications}
                </h2>
                <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {attrEntries.map(([key, value]) => (
                    <div
                      key={key}
                      className="rounded-btn border border-border bg-muted/40 px-3 py-2"
                    >
                      <dt className="text-xs text-muted-foreground capitalize">
                        {key.replace(/_/g, " ")}
                      </dt>
                      <dd className="text-sm font-semibold text-foreground tabular-nums">
                        {String(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            <div className="border-t border-border pt-4 space-y-2">
              <h2 className="text-base font-bold text-foreground">
                {t.listing.description}
              </h2>
              <p className="whitespace-pre-line text-[15px] sm:text-base leading-[1.7] text-foreground">
                {detail.description}
              </p>
            </div>
          </div>

          <SafetyBanner />
        </div>

        <aside className="space-y-4 h-fit lg:sticky lg:top-24">
          <div className="rounded-card border border-border bg-card p-4 shadow-card space-y-4">
            <ContactRevealBox
              listingId={detail.id}
              hasPhone={detail.has_phone}
              hasTelegram={detail.has_telegram}
              isSold={detail.status === "sold"}
            />

            <StartChatButton
              listingId={detail.id}
              sellerId={detail.seller.id}
              isSold={detail.status === "sold"}
              currentUserId={currentUser?.id ?? null}
            />

            <div className="border-t border-border pt-4 space-y-3">
              <div className="flex items-center gap-3">
                <UserAvatar
                  src={detail.seller.avatar_url}
                  name={detail.seller.display_name}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-foreground truncate">
                      {detail.seller.display_name}
                    </span>
                    <TrustTierBadge tier={detail.seller.trust_tier} hideNew />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
                    {(detail.seller.reviews_count ?? 0) > 0 &&
                      detail.seller.avg_rating !== null &&
                      detail.seller.avg_rating !== undefined && (
                        <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                          <Star
                            className="h-3.5 w-3.5 star-filled"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>{detail.seller.avg_rating.toFixed(1)}</span>
                          <span className="text-muted-foreground font-normal">
                            ({detail.seller.reviews_count})
                          </span>
                        </span>
                      )}
                    {(detail.seller.followers_count ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>
                          {detail.seller.followers_count} {t.trust.followers}
                        </span>
                      </span>
                    )}
                    {detail.seller.avg_response_minutes ? (
                      <span className="inline-flex items-center gap-1 text-primary font-medium">
                        <Clock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>
                          {detail.seller.avg_response_minutes < 60
                            ? t.trust.replySpeedFast.replace(
                                "{mins}",
                                String(detail.seller.avg_response_minutes)
                              )
                            : t.trust.replySpeedHours.replace(
                                "{hours}",
                                String(
                                  Math.max(
                                    1,
                                    Math.round(detail.seller.avg_response_minutes / 60)
                                  )
                                )
                              )}
                        </span>
                      </span>
                    ) : null}
                  </div>
                  {detail.seller.joined_at && (
                    <p className="text-xs text-muted-foreground">
                      {t.listing.joined}{" "}
                      {formatJoinedDate(detail.seller.joined_at, lang)}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button asChild variant="outline" size="sm" className="flex-1">
                  <Link href={`/u/${detail.seller.username || detail.seller.id}`}>
                    {t.listing.viewProfile}
                  </Link>
                </Button>
                <FollowSellerButton
                  sellerId={detail.seller.id}
                  sellerRef={detail.seller.username || detail.seller.id}
                  initialFollowing={false}
                  initialFollowersCount={detail.seller.followers_count ?? 0}
                  currentUserId={currentUser?.id ?? null}
                />
              </div>
            </div>
          </div>

          <ShareCard
            title={detail.title}
            canonicalPath={detail.canonical_path}
            shortCode={detail.short_code}
          />

          <div className="flex justify-center">
            <ReportModal listingId={detail.id} />
          </div>
        </aside>
      </div>

      <Suspense fallback={<RelatedListingsSkeleton />}>
        <RelatedListingsSection
          categorySlug={detail.category.slug}
          excludeId={detail.id}
          heading={t.listing.relatedListings}
        />
      </Suspense>
    </div>
  );
}
