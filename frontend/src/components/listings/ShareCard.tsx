"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Send, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { copyTextWithFallback } from "@/lib/utils";

interface ShareCardProps {
  title: string;
  canonicalPath: string;
  shortCode?: string;
}

export function ShareCard({ title, canonicalPath, shortCode }: ShareCardProps) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const sharePath = shortCode ? `/l/${shortCode}` : canonicalPath;
  const [shareUrl, setShareUrl] = useState(sharePath);

  useEffect(() => {
    setShareUrl(`${window.location.origin}${sharePath}`);
  }, [sharePath]);

  const tgUrl = `https://t.me/share/url?url=${encodeURIComponent(
    shareUrl
  )}&text=${encodeURIComponent(title)}`;
  const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    shareUrl
  )}`;

  async function handleCopy() {
    const ok = await copyTextWithFallback(shareUrl);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <div className="rounded-card border border-border bg-card p-4 space-y-3">
      <div className="flex items-center gap-2 text-sm font-bold text-foreground">
        <Share2 className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
        <span>{t.listing.share}</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Button asChild variant="telegram" size="sm" className="px-2">
          <a href={tgUrl} target="_blank" rel="noopener noreferrer">
            <Send className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="truncate">{t.listing.shareTelegram}</span>
          </a>
        </Button>
        <Button asChild variant="outline" size="sm" className="px-2">
          <a href={fbUrl} target="_blank" rel="noopener noreferrer">
            <Share2 className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="truncate">{t.listing.shareFacebook}</span>
          </a>
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={handleCopy}
          className="px-2"
        >
          {copied ? (
            <Check className="h-4 w-4 shrink-0 text-verified" strokeWidth={2} aria-hidden="true" />
          ) : (
            <Copy className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span className="truncate">
            {copied ? t.listing.linkCopied : t.listing.copyLink}
          </span>
        </Button>
      </div>
    </div>
  );
}
