"use client";

import Link from "next/link";
import { Home, Search, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/LanguageProvider";

const QUICK_CATEGORIES = [
  { href: "/c/phones-tablets", key: "catPhones" as const },
  { href: "/c/computers-electronics", key: "catElectronics" as const },
  { href: "/c/vehicles", key: "catVehicles" as const },
  { href: "/c/real-estate", key: "catRealEstate" as const },
];

export default function NotFound() {
  const { t } = useI18n();

  return (
    <div className="mx-auto max-w-lg py-12 sm:py-16">
      <div className="rounded-card border border-border bg-card p-6 sm:p-8 shadow-card text-center space-y-5">
        <div className="flex flex-col items-center gap-3">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-chip-bg text-chip-fg">
            <SearchX className="h-8 w-8" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="rounded-chip bg-muted px-3 py-1 text-xs font-extrabold tracking-widest text-muted-foreground tabular-nums">
            404
          </span>
        </div>

        <div className="space-y-1.5">
          <h1 className="text-xl sm:text-2xl font-bold text-foreground khmer-safe">
            {t.notFound.title}
          </h1>
          <p className="text-sm text-muted-foreground khmer-safe">
            {t.notFound.subtitle}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
          <Button asChild className="min-h-[44px]">
            <Link href="/">
              <Home className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.notFound.backHome}</span>
            </Link>
          </Button>
          <Button asChild variant="outline" className="min-h-[44px]">
            <Link href="/search">
              <Search className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.notFound.browseListings}</span>
            </Link>
          </Button>
        </div>

        <div className="border-t border-border pt-4 space-y-2.5">
          <p className="text-xs font-semibold text-muted-foreground">
            {t.notFound.popularCategories}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {QUICK_CATEGORIES.map((cat) => (
              <Link
                key={cat.href}
                href={cat.href}
                className="inline-flex min-h-[38px] items-center rounded-chip border border-border bg-muted/40 px-3 py-1.5 text-xs font-semibold text-foreground hover:border-primary/50 hover:bg-chip-bg hover:text-chip-fg transition-colors"
              >
                {t.footer[cat.key]}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
