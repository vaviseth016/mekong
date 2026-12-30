"use client";

import Link from "next/link";
import { Banknote, ShieldCheck } from "lucide-react";
import { MekongLogo } from "@/components/brand/MekongLogo";
import { useI18n } from "@/lib/i18n/LanguageProvider";

export function Footer() {
  const { t } = useI18n();

  const categoryLinks = [
    { href: "/c/vehicles", label: t.footer.catVehicles },
    { href: "/c/phones-tablets", label: t.footer.catPhones },
    { href: "/c/real-estate", label: t.footer.catRealEstate },
    { href: "/c/computers-electronics", label: t.footer.catElectronics },
    { href: "/c/home-furniture", label: t.footer.catHome },
    { href: "/c/fashion", label: t.footer.catFashion },
  ];

  const marketplaceLinks = [
    { href: "/search", label: t.nav.search },
    { href: "/messages", label: t.nav.messages },
    { href: "/me/listings", label: t.nav.myListings },
    { href: "/me/favorites", label: t.nav.saved },
  ];

  return (
    <footer className="mt-10 border-t border-border bg-card pb-24 md:pb-0">
      <div className="mx-auto max-w-7xl px-4 lg:px-6 py-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-7">
          {/* Brand column */}
          <div className="lg:col-span-4 space-y-3">
            <div className="space-y-1">
              <MekongLogo size={34} showWordmark label={t.brand} />
              <p className="text-xs font-semibold text-primary">
                {t.brandTagline}
              </p>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground leading-[1.65] max-w-sm khmer-safe">
              {t.footer.disclaimer}
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-chip border border-border bg-muted/50 px-3 py-1.5 text-xs font-medium text-muted-foreground tabular-nums">
              <Banknote
                className="h-3.5 w-3.5 text-primary shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{t.footer.regionCurrency}</span>
            </span>
          </div>

          {/* Popular Categories */}
          <div className="lg:col-span-3 space-y-2.5">
            <h2 className="text-sm font-bold text-foreground">
              {t.footer.colCategories}
            </h2>
            <ul className="grid grid-cols-2 sm:block gap-x-4 gap-y-1.5 sm:space-y-2 text-sm">
              {categoryLinks.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex items-center py-0.5 text-muted-foreground hover:text-primary transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Essential Marketplace Links */}
          <div className="lg:col-span-2 space-y-2.5">
            <h2 className="text-sm font-bold text-foreground">
              {t.footer.colMarketplace}
            </h2>
            <ul className="grid grid-cols-2 sm:block gap-x-4 gap-y-1.5 sm:space-y-2 text-sm">
              {marketplaceLinks.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex items-center py-0.5 text-muted-foreground hover:text-primary transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal & Safety */}
          <div className="lg:col-span-3 space-y-2.5">
            <h2 className="text-sm font-bold text-foreground">
              {t.footer.colLegal}
            </h2>
            <nav
              aria-label="Legal"
              className="flex flex-wrap gap-x-5 gap-y-1.5 sm:flex-col sm:gap-y-2 text-sm"
            >
              <Link
                href="/safety"
                className="inline-flex items-center py-0.5 text-muted-foreground hover:text-primary transition-colors"
              >
                {t.footer.safety}
              </Link>
              <Link
                href="/terms"
                className="inline-flex items-center py-0.5 text-muted-foreground hover:text-primary transition-colors"
              >
                {t.footer.terms}
              </Link>
              <Link
                href="/privacy"
                className="inline-flex items-center py-0.5 text-muted-foreground hover:text-primary transition-colors"
              >
                {t.footer.privacy}
              </Link>
            </nav>
          </div>
        </div>
      </div>

      {/* Bottom Copyright Bar */}
      <div className="border-t border-border bg-muted/20">
        <div className="mx-auto max-w-7xl px-4 lg:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()} {t.brand} (Mekong Marketplace) •{" "}
            {t.footer.allRightsReserved}
          </p>
          <div className="inline-flex w-fit items-center gap-1.5 text-xs font-semibold text-verified-soft-fg bg-verified-soft px-3 py-1.5 rounded-chip">
            <ShieldCheck
              className="h-4 w-4 shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{t.home.trustBadge}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
