"use client";

import { ShieldAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useI18n } from "@/lib/i18n/LanguageProvider";

export function SafetyBanner() {
  const { t } = useI18n();
  return (
    <Alert variant="warning">
      <ShieldAlert
        className="h-5 w-5 shrink-0 mt-0.5"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <div className="space-y-1">
        <AlertTitle>{t.listing.safetyTitle}</AlertTitle>
        <AlertDescription>{t.listing.safetyBody}</AlertDescription>
      </div>
    </Alert>
  );
}
