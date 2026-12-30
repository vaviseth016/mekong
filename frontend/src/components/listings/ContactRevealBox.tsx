"use client";

import { useState } from "react";
import { Loader2, Lock, MessageCircle, Phone, Send } from "lucide-react";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { Button } from "@/components/ui/button";
import { bffFetch, ApiClientError } from "@/lib/api/client";
import type { RevealContactResponse } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";

interface ContactRevealBoxProps {
  listingId: string;
  hasPhone: boolean;
  hasTelegram: boolean;
  isSold?: boolean;
}

export function ContactRevealBox({
  listingId,
  hasPhone,
  hasTelegram,
  isSold = false,
}: ContactRevealBoxProps) {
  const { t } = useI18n();
  const [revealed, setRevealed] = useState<RevealContactResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (isSold) {
    return null;
  }

  if (!hasPhone && !hasTelegram) {
    return (
      <div className="flex items-center gap-2 rounded-card border border-border bg-chip-bg/60 px-3.5 py-2.5 text-sm font-medium text-chip-fg">
        <MessageCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>{t.listing.noContactEnabled}</span>
      </div>
    );
  }

  async function handleReveal() {
    setLoading(true);
    setError(null);
    try {
      const data = await bffFetch<RevealContactResponse>(
        `listings/${listingId}/reveal-contact`,
        {
          method: "POST",
          body: JSON.stringify({ captcha_token: captchaToken }),
        },
        false
      );
      setRevealed(data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError("Failed to reveal contact.");
      }
    } finally {
      setLoading(false);
    }
  }

  if (revealed) {
    const phone = revealed.phone_e164;
    const telHref = revealed.tel_uri || (phone ? `tel:${phone}` : null);
    const tgUser = revealed.telegram_username;
    const tgHref =
      revealed.telegram_url || (tgUser ? `https://t.me/${tgUser}` : null);

    return (
      <div className="flex flex-col gap-2.5">
        {phone && telHref && (
          <Button asChild size="lg" className="w-full tabular-nums">
            <a href={telHref}>
              <Phone className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              <span>
                {t.listing.callSeller}: {phone}
              </span>
            </a>
          </Button>
        )}
        {tgUser && tgHref && (
          <Button asChild variant="telegram" size="lg" className="w-full">
            <a href={tgHref} target="_blank" rel="noopener noreferrer">
              <Send className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              <span>
                {t.listing.chatTelegram} (@{tgUser})
              </span>
            </a>
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <TurnstileWidget onToken={setCaptchaToken} />
      <Button
        type="button"
        variant="cta"
        size="lg"
        className="w-full"
        onClick={handleReveal}
        disabled={loading}
      >
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Lock className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        )}
        <span>{loading ? t.listing.revealing : t.listing.revealContact}</span>
      </Button>
      <p className="text-xs text-muted-foreground leading-[1.5]">
        {t.listing.contactHiddenNotice}
      </p>
      {error && (
        <p className="text-sm font-medium text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
