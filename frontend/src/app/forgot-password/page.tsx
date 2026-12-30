"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { ApiClientError, authPost } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/LanguageProvider";

export default function ForgotPasswordPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setEmailError(t.validation.required);
      window.document.getElementById("fp-email")?.focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError(t.validation.invalidEmail);
      window.document.getElementById("fp-email")?.focus();
      return;
    }
    setEmailError(null);
    setLoading(true);
    setError(null);
    try {
      await authPost("forgot-password", { email: trimmed });
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Request failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-5 py-6">
      <h1 className="text-xl font-bold text-center text-foreground">
        {t.auth.forgotTitle}
      </h1>

      {sent ? (
        <Alert variant="verified">
          <CheckCircle2 className="h-5 w-5 shrink-0" strokeWidth={2} aria-hidden="true" />
          <AlertDescription>
            If an account exists for that email, a reset link has been sent.
          </AlertDescription>
        </Alert>
      ) : (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="rounded-card border border-border bg-card p-5 shadow-card space-y-4"
        >
          <div>
            <Label htmlFor="fp-email" required>{t.auth.email}</Label>
            <Input
              id="fp-email"
              type="email"
              value={email}
              invalid={Boolean(emailError)}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError(null);
              }}
            />
            <FieldError message={emailError} />
          </div>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading && (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{t.auth.sendResetLink}</span>
          </Button>
        </form>
      )}

      <p className="text-center text-sm">
        <Link href="/login" className="font-semibold text-primary hover:underline">
          {t.nav.login}
        </Link>
      </p>
    </div>
  );
}
