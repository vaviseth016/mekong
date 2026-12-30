"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { bffFetch, localizeApiError } from "@/lib/api/client";
import type { ChatConversationItem } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";

interface StartChatButtonProps {
  listingId: string;
  sellerId: string;
  isSold?: boolean;
  currentUserId?: string | null;
}

export function StartChatButton({
  listingId,
  sellerId,
  isSold = false,
  currentUserId = null,
}: StartChatButtonProps) {
  const { lang, t } = useI18n();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (isSold || (currentUserId && currentUserId === sellerId)) {
    return null;
  }

  async function handleStartChat() {
    if (!currentUserId) {
      router.push("/login");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const conv = await bffFetch<ChatConversationItem>("chat/conversations", {
        method: "POST",
        body: JSON.stringify({ listing_id: listingId }),
      });
      router.push(`/messages?c=${encodeURIComponent(conv.id)}`);
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not open chat."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full"
        onClick={() => void handleStartChat()}
        disabled={loading}
      >
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <MessageCircle className="h-5 w-5 text-primary" strokeWidth={1.75} aria-hidden="true" />
        )}
        <span>{loading ? t.chat.startingChat : t.chat.startChat}</span>
      </Button>
      {error && (
        <p className="text-xs font-medium text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
