"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, Home, Plus, Search, User as UserIcon } from "lucide-react";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

export function BottomNav() {
  const pathname = usePathname();
  const { t } = useI18n();

  const isHome = pathname === "/";
  const isSearch = pathname.startsWith("/search") || pathname.startsWith("/c/");
  const isSell = pathname.startsWith("/sell");
  const isSaved = pathname.startsWith("/me/favorites");
  const isProfile =
    pathname.startsWith("/me/profile") ||
    pathname.startsWith("/me/listings") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/register");

  const itemBase =
    "flex flex-1 flex-col items-center justify-center gap-0.5 min-h-[48px] min-w-[44px] rounded-btn px-1 py-1 text-xs font-semibold transition-colors";

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur-md shadow-[0_-4px_16px_rgb(15_23_42/0.08)] md:hidden pb-[max(0.375rem,env(safe-area-inset-bottom))] [transform:translate3d(0,0,0)]"
    >
      <div className="mx-auto flex max-w-lg items-center justify-between gap-1 sm:gap-2 px-1.5 sm:px-2 py-1.5">
        <Link
          href="/"
          className={cn(
            itemBase,
            isHome ? "nav-active-accent" : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Home className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate max-w-full">{t.nav.home}</span>
        </Link>

        <Link
          href="/search"
          className={cn(
            itemBase,
            isSearch ? "nav-active-accent" : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Search className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate max-w-full">{t.nav.search}</span>
        </Link>

        <Link
          href="/sell"
          aria-label={t.nav.sell}
          className={cn(
            "flex flex-col items-center justify-center gap-0.5 min-h-[48px] min-w-[64px] rounded-btn bg-cta cta-surface text-cta-foreground hover:bg-cta-hover px-3 py-1.5 text-xs font-bold shadow-sm transition-colors",
            isSell && "ring-2 ring-ring"
          )}
        >
          <Plus className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
          <span className="whitespace-nowrap">{t.nav.sell}</span>
        </Link>

        <Link
          href="/me/favorites"
          className={cn(
            itemBase,
            isSaved ? "nav-active-accent" : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Heart className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate max-w-full">{t.nav.saved}</span>
        </Link>

        <Link
          href="/me/profile"
          className={cn(
            itemBase,
            isProfile ? "nav-active-accent" : "text-muted-foreground hover:text-foreground"
          )}
        >
          <UserIcon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate max-w-full">{t.nav.profile}</span>
        </Link>
      </div>
    </nav>
  );
}
