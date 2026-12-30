"use client";

import Link from "next/link";
import {
  Banknote,
  Globe,
  MapPin,
  MessageCircle,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { MekongLogo } from "@/components/brand/MekongLogo";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/LanguageProvider";

export function Footer() {
  const { t, toggleLang } = useI18n();

  const trustPillars = [
    {
      icon: ShieldCheck,
      title: t.footer.pillarSafetyTitle,
      desc: t.footer.pillarSafetyDesc,
    },
    {
      icon: MessageCircle,
      title: t.footer.pillarChatTitle,
      desc: t.footer.pillarChatDesc,
    },
    {
      icon: MapPin,
      title: t.footer.pillarCambodiaTitle,
      desc: t.footer.pillarCambodiaDesc,
    },
  ];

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
    { href: "/sell", label: t.nav.sell },
    { href: "/messages", label: t.nav.messages },
    { href: "/me/listings", label: t.nav.myListings },
    { href: "/me/favorites", label: t.nav.saved },
    { href: "/me/profile", label: t.nav.profile },
  ];

  return (
    <footer className="mt-14 border-t border-border bg-card pb-24 md:pb-0">
      {/* Top Trust Pillars Strip */}
      <div className="border-b border-border bg-muted/40">
        <div className="mx-auto max-w-7xl px-4 lg:px-6 py-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {trustPillars.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div key={pillar.title} className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-chip-bg text-primary border border-border">
                    <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-foreground leading-[1.45]">
                      {pillar.title}
                    </p>
                    <p className="text-xs text-muted-foreground leading-[1.55] khmer-safe">
                      {pillar.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main 4-Column Marketplace Footer */}
      <div className="mx-auto max-w-7xl px-4 lg:px-6 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8">
          {/* Brand column */}
          <div className="lg:col-span-4 space-y-4">
            <div className="space-y-1.5">
              <MekongLogo size={36} showWordmark label={t.brand} />
              <p className="text-xs font-semibold text-primary">
                {t.brandTagline}
              </p>
            </div>
            <p className="text-sm text-muted-foreground leading-[1.7] max-w-sm khmer-safe">
              {t.footer.disclaimer}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-chip border border-border bg-muted/50 px-3 py-1.5 text-xs font-medium text-muted-foreground tabular-nums">
                <Banknote className="h-3.5 w-3.5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.footer.regionCurrency}</span>
              </span>
              <button
                type="button"
                onClick={toggleLang}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-chip border border-border bg-card px-3 py-1 text-xs font-semibold text-foreground hover:border-primary hover:text-primary transition-colors"
              >
                <Globe className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.footer.switchLangLabel}</span>
              </button>
            </div>
          </div>

          {/* Popular Categories */}
          <div className="lg:col-span-3 space-y-3">
            <h2 className="text-sm font-bold text-foreground">
              {t.footer.colCategories}
            </h2>
            <ul className="space-y-2 text-sm">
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

          {/* Marketplace & Account */}
          <div className="lg:col-span-2 space-y-3">
            <h2 className="text-sm font-bold text-foreground">
              {t.footer.colMarketplace}
            </h2>
            <ul className="space-y-2 text-sm">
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

          {/* Legal + Compact Sell CTA */}
          <div className="lg:col-span-3 space-y-5">
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-foreground">
                {t.footer.colLegal}
              </h2>
              <nav aria-label="Legal" className="flex flex-col space-y-2 text-sm">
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

            <div className="rounded-card border border-border bg-muted/40 p-4 space-y-2.5">
              <p className="text-sm font-bold text-foreground leading-[1.45]">
                {t.footer.sellPromptTitle}
              </p>
              <p className="text-xs text-muted-foreground khmer-safe">
                {t.footer.sellPromptDesc}
              </p>
              <Button asChild variant="cta" size="sm" className="w-full">
                <Link href="/sell">
                  <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                  <span>{t.footer.sellPromptBtn}</span>
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Copyright Bar */}
      <div className="border-t border-border bg-muted/20">
        <div className="mx-auto max-w-7xl px-4 lg:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()} {t.brand} (Mekong Marketplace) •{" "}
            {t.footer.allRightsReserved}
          </p>
          <div className="inline-flex w-fit items-center gap-1.5 text-xs font-semibold text-verified-soft-fg bg-verified-soft px-3 py-1.5 rounded-chip">
            <ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{t.home.trustBadge}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
