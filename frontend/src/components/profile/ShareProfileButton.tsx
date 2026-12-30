"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { copyTextWithFallback } from "@/lib/utils";

export function ShareProfileButton() {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  async function handleShare() {
    if (typeof window === "undefined") return;
    const ok = await copyTextWithFallback(window.location.href);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={() => void handleShare()}>
      {copied ? (
        <Check className="h-4 w-4 text-verified" strokeWidth={2} aria-hidden="true" />
      ) : (
        <Share2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      )}
      <span>{copied ? t.profile.profileCopied : t.profile.shareProfile}</span>
    </Button>
  );
}
