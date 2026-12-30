"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { bffFetch } from "@/lib/api/client";
import type { ChatUnreadCountResponse } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";

export const CHAT_UNREAD_EVENT = "mekong:chat-unread-refresh";

export function dispatchChatUnreadRefresh() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CHAT_UNREAD_EVENT));
  }
}

export function ChatUnreadBadge({ enabled }: { enabled: boolean }) {
  const { t } = useI18n();
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchUnread = useCallback(async () => {
    if (!enabled) return;
    if (typeof document !== "undefined" && document.visibilityState === "hidden") {
      return;
    }
    try {
      const data = await bffFetch<ChatUnreadCountResponse>(
        "chat/unread-count",
        { method: "GET" },
        true
      );
      setUnreadCount(typeof data.unread_count === "number" ? data.unread_count : 0);
    } catch {
      // Keep quiet on background polling failures
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setUnreadCount(0);
      return;
    }
    void fetchUnread();

    const onRefresh = () => {
      void fetchUnread();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void fetchUnread();
      }
    };

    window.addEventListener(CHAT_UNREAD_EVENT, onRefresh);
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(() => {
      void fetchUnread();
    }, 25_000);

    return () => {
      window.removeEventListener(CHAT_UNREAD_EVENT, onRefresh);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
    };
  }, [enabled, fetchUnread]);

  if (!enabled) return null;

  return (
    <Link
      href="/messages"
      aria-label={
        unreadCount > 0
          ? `${t.nav.messages} (${unreadCount} ${t.chat.unreadBadgeLabel})`
          : t.nav.messages
      }
      title={t.nav.messages}
      className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-btn hover:opacity-80 transition-opacity shrink-0"
    >
      <MessageCircle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
      {unreadCount > 0 && (
        <span
          data-testid="chat-unread-badge"
          className="absolute right-0.5 top-0.5 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-none text-destructive-foreground tabular-nums shadow-sm"
        >
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Link>
  );
}
