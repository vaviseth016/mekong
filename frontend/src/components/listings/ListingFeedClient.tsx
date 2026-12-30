"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loader2, SearchX } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ListingCard } from "./ListingCard";
import type { ListingCardItem } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { bffFetch } from "@/lib/api/client";

interface ListingFeedClientProps {
  initialItems: ListingCardItem[];
  initialCursor: string | null;
  initialHasMore: boolean;
  queryParams?: Record<string, string | undefined>;
}

const SUGGESTIONS = ["Prius", "iPhone", "Honda Dream", "Condo"];

export function ListingFeedClient({
  initialItems,
  initialCursor,
  initialHasMore,
  queryParams = {},
}: ListingFeedClientProps) {
  const { t } = useI18n();
  const [items, setItems] = useState<ListingCardItem[]>(initialItems);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Sync when SSR search/filter props change on client navigation
  useEffect(() => {
    setItems(initialItems);
    setCursor(initialCursor);
    setHasMore(initialHasMore);
    setLoadError(null);
  }, [initialItems, initialCursor, initialHasMore]);

  async function loadMore() {
    if (!cursor || loading) return;
    setLoading(true);
    setLoadError(null);
    try {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(queryParams)) {
        if (v) qs.set(k, v);
      }
      qs.set("cursor", cursor);
      qs.set("limit", "20");
      const data = await bffFetch<{
        items: ListingCardItem[];
        next_cursor: string | null;
        has_more: boolean;
      }>(`listings?${qs.toString()}`);
      setItems((prev) => {
        const seen = new Set(prev.map((i) => i.id));
        const next = (data.items || []).filter((i) => !seen.has(i.id));
        return [...prev, ...next];
      });
      setCursor(data.next_cursor ?? null);
      setHasMore(Boolean(data.has_more));
    } catch {
      setLoadError(t.listing.loadMoreError);
    } finally {
      setLoading(false);
    }
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-card border border-border bg-card px-6 py-12 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <SearchX className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <h3 className="text-base font-bold text-foreground">
          {t.search.noResultsTitle}
        </h3>
        <p className="mt-1 max-w-md text-sm text-muted-foreground khmer-safe">
          {t.search.noResultsDesc}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground">
            {t.search.trySearching}
          </span>
          {SUGGESTIONS.map((term) => (
            <Link
              key={term}
              href={`/search?q=${encodeURIComponent(term)}`}
              className="inline-flex min-h-[44px] items-center rounded-chip bg-chip-bg px-3.5 py-1.5 text-xs font-semibold text-chip-fg hover:opacity-85"
            >
              {term}
            </Link>
          ))}
        </div>
        <Button asChild variant="outline" className="mt-5">
          <Link href="/search">{t.search.resetFilters}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 sm:gap-4">
        {items.map((item) => (
          <ListingCard key={item.id} listing={item} />
        ))}
      </div>

      {hasMore && cursor && (
        <div className="flex flex-col items-center gap-3 pt-2">
          {loadError && (
            <Alert variant="destructive" className="max-w-md">
              <AlertDescription className="text-center">{loadError}</AlertDescription>
            </Alert>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={loadMore}
            disabled={loading}
            className="min-w-[180px]"
          >
            {loading && (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{loading ? t.home.loading : t.home.loadMore}</span>
          </Button>
        </div>
      )}
    </div>
  );
}
