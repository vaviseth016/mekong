"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import {
  browserSupportsWebAuthn,
  startAuthentication,
} from "@simplewebauthn/browser";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/LanguageProvider";

interface PasskeyLoginButtonProps {
  email?: string;
}

function extractErrMsg(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== "object") return fallback;
  const err = (payload as { error?: unknown }).error;
  if (typeof err === "string" && err.trim()) return err;
  if (err && typeof err === "object") {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return fallback;
}

export function PasskeyLoginButton({ email }: PasskeyLoginButtonProps) {
  const { t } = useI18n();
  const router = useRouter();
  const [supported, setSupported] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSupported(browserSupportsWebAuthn());
  }, []);

  if (!supported) return null;

  async function handlePasskeyLogin() {
    setLoading(true);
    setError(null);
    try {
      const optRes = await fetch("/api/auth/passkey/options", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          email && email.trim() ? { email: email.trim() } : {}
        ),
      });
      const optData = await optRes.json();
      if (!optRes.ok || !optData.challenge_id || !optData.options) {
        throw new Error(extractErrMsg(optData, t.passkey.loginFailed));
      }

      const credential = await startAuthentication({
        optionsJSON: optData.options,
      });

      const verifyRes = await fetch("/api/auth/passkey/verify", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challenge_id: optData.challenge_id,
          credential,
        }),
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok) {
        throw new Error(extractErrMsg(verifyData, t.passkey.loginFailed));
      }

      router.push("/me/profile");
      router.refresh();
    } catch (err) {
      const e = err as { name?: string; message?: string };
      if (e?.name === "NotAllowedError" || e?.name === "AbortError") {
        setError(t.passkey.cancelled);
      } else {
        setError(e?.message || t.passkey.loginFailed);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3 pt-1">
      <div className="relative flex items-center">
        <div className="flex-grow border-t border-border" />
        <span className="mx-3 shrink-0 text-xs font-semibold text-muted-foreground">
          {t.passkey.divider}
        </span>
        <div className="flex-grow border-t border-border" />
      </div>

      <Button
        type="button"
        variant="outline"
        className="w-full min-h-[44px]"
        onClick={() => void handlePasskeyLogin()}
        disabled={loading}
      >
        {loading ? (
          <Loader2
            className="h-4 w-4 animate-spin"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        ) : (
          <KeyRound className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        )}
        <span>{loading ? t.passkey.loggingIn : t.passkey.loginButton}</span>
      </Button>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
