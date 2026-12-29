"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ApiClientError, authPost } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/LanguageProvider";

interface TelegramAuthUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
}

type TelegramWindow = Window & {
  onMekongTelegramAuth?: (user: TelegramAuthUser) => void;
};

export function TelegramLoginWidget() {
  const { t } = useI18n();
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const botUsername = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME?.trim();

  useEffect(() => {
    if (!botUsername || !containerRef.current) return;

    const win = window as TelegramWindow;
    win.onMekongTelegramAuth = async (user: TelegramAuthUser) => {
      setLoading(true);
      setError(null);
      try {
        await authPost("telegram", {
          id: user.id,
          first_name: user.first_name || "",
          last_name: user.last_name || "",
          username: user.username || "",
          photo_url: user.photo_url || "",
          auth_date: user.auth_date,
          hash: user.hash,
          accept_tos: true,
        });
        router.push("/me/profile");
        router.refresh();
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Telegram login failed."
        );
      } finally {
        setLoading(false);
      }
    };

    const container = containerRef.current;
    container.innerHTML = "";
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-widget.js?22";
    script.async = true;
    script.setAttribute("data-telegram-login", botUsername);
    script.setAttribute("data-size", "large");
    script.setAttribute("data-radius", "12");
    script.setAttribute("data-onauth", "onMekongTelegramAuth(user)");
    script.setAttribute("data-request-access", "write");
    container.appendChild(script);

    return () => {
      delete win.onMekongTelegramAuth;
      container.innerHTML = "";
    };
  }, [botUsername, router]);

  return (
    <div className="border-t border-border pt-4 space-y-2.5 text-center">
      <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-telegram">
        <Send className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        <span>{t.auth.telegramLoginTitle}</span>
      </div>

      {botUsername ? (
        <div className="flex flex-col items-center gap-2">
          <div ref={containerRef} className="flex justify-center min-h-[44px]" />
          {loading && (
            <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.auth.telegramLoggingIn}</span>
            </div>
          )}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          {t.auth.telegramLoginNote}
        </p>
      )}

      {error && (
        <Alert variant="destructive" className="text-left">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
