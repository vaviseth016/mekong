"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BadgeCheck, Heart, ImageOff, MapPin, ShieldCheck, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { bffFetch, ApiClientError } from "@/lib/api/client";
import type { ListingCardItem } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { cn, extractSmartSpecChips, formatKhr, formatPriceDisplay, formatUsd } from "@/lib/utils";

interface ListingCardProps {
  listing: ListingCardItem;
  showStatusBadge?: boolean;
}

export function ListingCard({ listing, showStatusBadge = false }: ListingCardProps) {
  const { lang, t } = useI18n();
  const router = useRouter();
  const [favorited, setFavorited] = useState(listing.is_favorited);
  const [saving, setSaving] = useState(false);

  const price = formatPriceDisplay(
    listing.price_amount,
    listing.currency,
    listing.price_normalized_usd,
    listing.price_type,
    lang
  );
  const hasDiscount = Boolean(
    listing.price_type !== "free" &&
      listing.discount_percent &&
      listing.discount_percent >= 5 &&
      listing.original_price_amount
  );
  const originalPriceFormatted = hasDiscount
    ? listing.currency === "KHR"
      ? formatKhr(listing.original_price_amount!)
      : formatUsd(listing.original_price_amount!)
    : null;

  const chips = extractSmartSpecChips(listing.attributes);
  const locationName =
    lang === "km" ? listing.location.name_km : listing.location.name_en;
  const coverUrl =
    listing.cover_image?.thumb_url || listing.cover_image?.display_url || null;

  async function toggleFavorite(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (saving) return;

    const prev = favorited;
    setFavorited(!prev);
    setSaving(true);
    try {
      await bffFetch(`listings/${listing.id}/favorite`, {
        method: prev ? "DELETE" : "POST",
      });
    } catch (err) {
      setFavorited(prev);
      if (err instanceof ApiClientError && err.status === 401) {
        router.push("/login");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-card border border-border bg-card shadow-card transition-shadow duration-150 hover:shadow-card-hover">
      <Link
        href={listing.canonical_path}
        className="flex flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <div className="relative aspect-square w-full overflow-hidden bg-muted">
          {coverUrl ? (
            <Image
              src={coverUrl}
              alt={listing.title}
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className="object-cover transition-opacity duration-150 group-hover:opacity-95"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-muted-foreground">
              <ImageOff className="h-8 w-8" strokeWidth={1.5} aria-hidden="true" />
            </div>
          )}

          {listing.status === "sold" && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-950/50">
              <span className="rounded-chip bg-destructive px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-destructive-foreground">
                {t.listing.sold}
              </span>
            </div>
          )}

          {listing.is_featured && listing.status === "active" && (
            <div className="absolute left-2 top-2">
              <Badge variant="cta" className="shadow-sm">
                <Sparkles className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                <span>{t.boost.badgeFeatured}</span>
              </Badge>
            </div>
          )}

          {hasDiscount && listing.status === "active" && (
            <span className="absolute bottom-2 left-2 inline-flex items-center rounded-chip bg-destructive px-2 py-0.5 text-xs font-extrabold text-destructive-foreground shadow-sm tabular-nums">
              -{listing.discount_percent}%
            </span>
          )}

          {showStatusBadge && listing.status !== "active" && listing.status !== "sold" && (
            <div className="absolute left-2 top-2">
              <Badge variant="warning">
                {listing.status === "expired"
                  ? t.listing.expired
                  : listing.status === "hidden"
                  ? t.listing.hidden
                  : t.listing.draft}
              </Badge>
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-1.5 p-3">
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className="text-[15px] sm:text-base font-extrabold leading-[1.3] text-price tabular-nums">
              {price.primary}
            </span>
            {originalPriceFormatted && (
              <span className="text-xs text-muted-foreground line-through tabular-nums">
                {originalPriceFormatted}
              </span>
            )}
            {price.secondary && (
              <span className="text-xs text-muted-foreground tabular-nums">
                {price.secondary}
              </span>
            )}
          </div>

          <h3 className="line-clamp-2 min-h-[2.6em] text-[14px] sm:text-[15px] font-semibold leading-[1.55] text-foreground">
            {listing.title}
          </h3>

          {chips.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {chips.map((chip) => (
                <span
                  key={chip}
                  className="inline-flex items-center rounded-chip bg-chip-bg px-2 py-1 text-xs font-semibold leading-[1.25] text-chip-fg tabular-nums"
                >
                  {chip}
                </span>
              ))}
            </div>
          )}

          <div className="mt-auto flex items-center justify-between gap-2 pt-2 text-xs text-muted-foreground">
            <span className="inline-flex min-w-0 items-center gap-1 truncate">
              <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate">{locationName}</span>
            </span>

            {listing.seller.is_phone_verified ? (
              <span
                className="inline-flex shrink-0 items-center gap-0.5 rounded-chip bg-verified-soft px-1.5 py-0.5 text-xs font-semibold text-verified-soft-fg"
                title={t.telegramVerify.phoneVerifiedTooltip}
              >
                <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              </span>
            ) : (
              listing.seller.is_verified_contact && (
                <span
                  className="inline-flex shrink-0 items-center gap-0.5 rounded-chip bg-verified-soft px-1.5 py-0.5 text-xs font-semibold text-verified-soft-fg"
                  title={t.listing.verifiedSeller}
                >
                  <BadgeCheck className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                </span>
              )
            )}
          </div>
        </div>
      </Link>

      <button
        type="button"
        onClick={toggleFavorite}
        aria-label={favorited ? t.listing.saved : t.listing.save}
        aria-pressed={favorited}
        className={cn(
          "absolute right-1.5 top-1.5 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-card/90 backdrop-blur-sm border border-border/80 shadow-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          favorited
            ? "text-destructive"
            : "text-foreground/80 hover:text-destructive"
        )}
      >
        <Heart
          className={cn("h-5 w-5", favorited && "fill-current")}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>
    </article>
  );
}
