"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ListingCard } from "@/components/listings/ListingCard";
import { ListingGridSkeleton } from "@/components/listings/ListingSkeleton";
import { ApiClientError, bffFetch } from "@/lib/api/client";
import type { ListingCardItem } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";

export default function MyFavoritesPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<ListingCardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauth, setUnauth] = useState(false);

  useEffect(() => {
    bffFetch<{ items: ListingCardItem[] }>("me/favorites/")
      .then((data) => setItems(data.items || []))
      .catch((err) => {
        if (err instanceof ApiClientError && err.status === 401) {
          setUnauth(true);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  if (unauth) {
    return (
      <div className="mx-auto max-w-md rounded-card border border-border bg-card p-6 text-center space-y-4">
        <Heart className="mx-auto h-8 w-8 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
        <h1 className="text-xl font-bold">{t.profile.myFavoritesTitle}</h1>
        <Button asChild>
          <Link href="/login">{t.nav.login}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl sm:text-2xl font-bold text-foreground">
        {t.profile.myFavoritesTitle}
      </h1>

      {loading ? (
        <ListingGridSkeleton count={8} />
      ) : items.length === 0 ? (
        <div className="rounded-card border border-border bg-card p-8 text-center space-y-3">
          <Heart className="mx-auto h-8 w-8 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
          <p className="text-sm text-muted-foreground">{t.profile.emptyFavorites}</p>
          <Button asChild variant="outline">
            <Link href="/search">{t.nav.search}</Link>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 sm:gap-4">
          {items.map((item) => (
            <ListingCard key={item.id} listing={item} />
          ))}
        </div>
      )}
    </div>
  );
}
