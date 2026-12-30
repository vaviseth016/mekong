"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle, Home, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/LanguageProvider";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useI18n();

  useEffect(() => {
    console.error("Mekong UI Error:", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-lg py-12 sm:py-16">
      <div className="rounded-card border border-border bg-card p-6 sm:p-8 shadow-card text-center space-y-5">
        <div className="flex justify-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive-soft text-destructive-soft-fg">
            <AlertTriangle className="h-8 w-8" strokeWidth={1.75} aria-hidden="true" />
          </span>
        </div>

        <div className="space-y-1.5">
          <h1 className="text-xl sm:text-2xl font-bold text-foreground khmer-safe">
            {t.errorPage.title}
          </h1>
          <p className="text-sm text-muted-foreground khmer-safe">
            {t.errorPage.subtitle}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
          <Button type="button" onClick={reset} className="min-h-[44px]">
            <RefreshCw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{t.errorPage.retry}</span>
          </Button>
          <Button asChild variant="outline" className="min-h-[44px]">
            <Link href="/">
              <Home className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.errorPage.backHome}</span>
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
