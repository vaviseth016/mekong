"use client";

import Link from "next/link";
import { Suspense } from "react";
import { Globe, Heart, Plus, Shield, User as UserIcon } from "lucide-react";
import { MekongLogo } from "@/components/brand/MekongLogo";
import { HeaderSearchBar } from "@/components/layout/HeaderSearchBar";
import { ThemeModeToggle } from "@/components/layout/ThemeModeToggle";
import { ChatUnreadBadge } from "@/components/chat/ChatUnreadBadge";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { LocationItem, PrivateUser } from "@/lib/api/types";

interface TopHeaderProps {
  locations: LocationItem[];
  user: PrivateUser | null;
  initialDark?: boolean;
}

export function TopHeader({
  locations,
  user,
  initialDark = false,
}: TopHeaderProps) {
  const { lang, t, toggleLang } = useI18n();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-header text-header-foreground shadow-sm">
      <div className="mx-auto flex max-w-7xl flex-wrap md:flex-nowrap items-center justify-between gap-x-2 gap-y-2 sm:gap-3 px-3 sm:px-4 lg:px-6 py-2 md:py-2.5">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-btn px-1 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={t.brand}
        >
          <MekongLogo size={36} label={t.brand} />
          <span className="text-base sm:text-lg font-extrabold tracking-tight header-brand-text">
            {t.brand}
          </span>
        </Link>

        <div className="order-last basis-full md:order-none md:basis-auto md:flex-1 min-w-0">
          <Suspense
            fallback={
              <div className="h-11 w-full rounded-btn border border-border-strong bg-card/60" />
            }
          >
            <HeaderSearchBar locations={locations} />
          </Suspense>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <ThemeModeToggle initialDark={initialDark} />
          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-btn border border-current/20 px-2.5 text-xs font-bold hover:opacity-80 transition-opacity"
            aria-label={lang === "km" ? "Switch to English" : "ប្តូរទៅភាសាខ្មែរ"}
          >
            <Globe className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{t.header.langSwitch}</span>
          </button>

          {user && (user.role === "admin" || user.role === "moderator") && (
            <Link
              href="/admin"
              aria-label={t.admin.navLabel}
              title={t.admin.navLabel}
              className="hidden sm:inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-btn hover:opacity-80 transition-opacity"
            >
              <Shield className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          )}

          <ChatUnreadBadge enabled={Boolean(user)} />

          <Link
            href="/me/favorites"
            aria-label={t.nav.saved}
            className="hidden lg:inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-btn hover:opacity-80 transition-opacity"
          >
            <Heart className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </Link>

          <Link
            href={user ? "/me/profile" : "/login"}
            aria-label={user ? user.display_name : t.nav.login}
            className="hidden md:inline-flex min-h-[44px] items-center gap-2 rounded-btn px-2 text-sm font-semibold hover:opacity-80 transition-opacity"
          >
            {user ? (
              <UserAvatar src={user.avatar_url} name={user.display_name} size="sm" />
            ) : (
              <UserIcon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span className="max-w-[110px] truncate">
              {user ? user.display_name : t.nav.login}
            </span>
          </Link>

          <Button asChild variant="cta" size="sm" className="hidden md:inline-flex">
            <Link href="/sell">
              <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>{t.nav.sell}</span>
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
