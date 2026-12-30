"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { ApiClientError, authPost } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/LanguageProvider";

function ResetPasswordInner() {
  const { t } = useI18n();
  const sp = useSearchParams();
  const [token, setToken] = useState(() => sp.get("token") || "");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  useEffect(() => {
    const queryToken = sp.get("token");
    if (queryToken) {
      setToken(queryToken);
    }
    if (typeof window !== "undefined" && window.location.search.includes("token=")) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [sp]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!newPassword) {
      setPwError(t.validation.required);
      window.document.getElementById("rp-pw")?.focus();
      return;
    }
    if (newPassword.length < 8) {
      setPwError(t.validation.passwordMin);
      window.document.getElementById("rp-pw")?.focus();
      return;
    }
    setPwError(null);
    setLoading(true);
    setError(null);
    try {
      await authPost("reset-password", { token, new_password: newPassword });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Reset failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-5 py-6">
      <h1 className="text-xl font-bold text-center text-foreground">
        {t.auth.resetTitle}
      </h1>

      {done ? (
        <div className="space-y-4">
          <Alert variant="verified">
            <CheckCircle2 className="h-5 w-5 shrink-0" strokeWidth={2} aria-hidden="true" />
            <AlertDescription>Password updated successfully.</AlertDescription>
          </Alert>
          <Button asChild className="w-full">
            <Link href="/login">{t.nav.login}</Link>
          </Button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="rounded-card border border-border bg-card p-5 shadow-card space-y-4"
        >
          <div>
            <Label htmlFor="rp-pw" required>{t.auth.newPassword}</Label>
            <Input
              id="rp-pw"
              type="password"
              value={newPassword}
              invalid={Boolean(pwError)}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (pwError) setPwError(null);
              }}
            />
            <FieldError message={pwError} />
          </div>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Button type="submit" className="w-full" disabled={loading || !token}>
            {loading && (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{t.auth.resetSubmit}</span>
          </Button>
        </form>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center">...</div>}>
      <ResetPasswordInner />
    </Suspense>
  );
}
