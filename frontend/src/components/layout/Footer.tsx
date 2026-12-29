"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { MekongLogo } from "@/components/brand/MekongLogo";
import { useI18n } from "@/lib/i18n/LanguageProvider";

export function Footer() {
  const { t } = useI18n();

  return (
    <footer className="mt-12 border-t border-border bg-card pb-24 md:pb-8">
      <div className="mx-auto max-w-7xl px-4 lg:px-6 py-8">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="max-w-md space-y-2">
            <MekongLogo size={32} showWordmark label={t.brand} />
            <p className="text-sm text-muted-foreground khmer-safe">
              {t.footer.disclaimer}
            </p>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-verified-soft-fg bg-verified-soft px-2.5 py-1.5 rounded-chip">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.home.trustBadge}</span>
            </div>
          </div>

          <nav
            aria-label="Legal"
            className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold"
          >
            <Link
              href="/safety"
              className="inline-flex min-h-[44px] items-center text-foreground hover:text-primary"
            >
              {t.footer.safety}
            </Link>
            <Link
              href="/terms"
              className="inline-flex min-h-[44px] items-center text-foreground hover:text-primary"
            >
              {t.footer.terms}
            </Link>
            <Link
              href="/privacy"
              className="inline-flex min-h-[44px] items-center text-foreground hover:text-primary"
            >
              {t.footer.privacy}
            </Link>
          </nav>
        </div>

        <div className="mt-6 border-t border-border pt-4 text-xs text-muted-foreground">
          © {new Date().getFullYear()} {t.brand} (Mekong Marketplace)
        </div>
      </div>
    </footer>
  );
}
