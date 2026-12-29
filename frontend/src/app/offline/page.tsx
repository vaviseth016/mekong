"use client";

import { RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/LanguageProvider";

export default function OfflinePage() {
  const { t } = useI18n();

  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center rounded-card border border-border bg-card px-6 py-12 text-center shadow-card">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <WifiOff className="h-7 w-7" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <h1 className="text-xl font-bold text-foreground">
        {t.pwa.offlineTitle}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground khmer-safe">
        {t.pwa.offlineDesc}
      </p>
      <Button
        type="button"
        className="mt-6"
        onClick={() => window.location.reload()}
      >
        <RefreshCw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        <span>{t.pwa.retry}</span>
      </Button>
    </div>
  );
}
