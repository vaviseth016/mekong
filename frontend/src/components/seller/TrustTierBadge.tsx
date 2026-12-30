"use client";

import { BadgeCheck, Crown, ShieldCheck } from "lucide-react";
import type { TrustTier } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

interface TrustTierBadgeProps {
  tier?: TrustTier;
  hideNew?: boolean;
  className?: string;
}

export function TrustTierBadge({
  tier = "new",
  hideNew = false,
  className,
}: TrustTierBadgeProps) {
  const { t } = useI18n();

  if (tier === "new" && hideNew) {
    return null;
  }

  if (tier === "top_seller") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-chip border border-amber-500/40 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:border-amber-400/40 dark:bg-amber-950/60 dark:text-amber-300",
          className
        )}
      >
        <Crown className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
        <span>{t.trust.tierTopSeller}</span>
      </span>
    );
  }

  if (tier === "trusted") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-chip border border-primary/30 bg-chip-bg px-2.5 py-0.5 text-xs font-bold text-chip-fg",
          className
        )}
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
        <span>{t.trust.tierTrusted}</span>
      </span>
    );
  }

  if (tier === "verified") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-chip border border-verified/30 bg-verified-soft px-2.5 py-0.5 text-xs font-semibold text-verified-soft-fg",
          className
        )}
      >
        <BadgeCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
        <span>{t.trust.tierVerified}</span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-chip border border-border bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground",
        className
      )}
    >
      <span>{t.trust.tierNew}</span>
    </span>
  );
}
