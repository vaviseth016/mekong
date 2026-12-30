"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { PasskeyLoginButton } from "@/components/auth/PasskeyLoginButton";
import { TelegramLoginWidget } from "@/components/auth/TelegramLoginWidget";
import { MekongLogo } from "@/components/brand/MekongLogo";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { authPost, localizeApiError } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/LanguageProvider";

export default function LoginPage() {
  const { lang, t } = useI18n();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const nextErrors: { email?: string; password?: string } = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      nextErrors.email = t.validation.required;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = t.validation.invalidEmail;
    }
    if (!password) {
      nextErrors.password = t.validation.required;
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError(null);
      window.document.getElementById(nextErrors.email ? "login-email" : "login-password")?.focus();
      return;
    }
    setFieldErrors({});
    setLoading(true);
    setError(null);
    try {
      await authPost("login", { email: trimmedEmail, password });
      router.push("/me/profile");
      router.refresh();
    } catch (err) {
      setError(localizeApiError(err, lang, "Login failed."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-5 py-4">
      <div className="flex flex-col items-center gap-2 text-center">
        <MekongLogo size={44} label={t.brand} />
        <h1 className="text-xl font-bold text-foreground">{t.auth.loginTitle}</h1>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-card border border-border bg-card p-5 shadow-card space-y-4"
      >
        <div>
          <Label htmlFor="login-email" required>{t.auth.email}</Label>
          <Input
            id="login-email"
            type="email"
            autoComplete="email webauthn"
            value={email}
            invalid={Boolean(fieldErrors.email)}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
            }}
          />
          <FieldError message={fieldErrors.email} />
        </div>
        <div>
          <Label htmlFor="login-password" required>{t.auth.password}</Label>
          <div className="relative">
            <Input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              invalid={Boolean(fieldErrors.password)}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
              }}
              className="pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? t.auth.hidePassword : t.auth.showPassword}
              className="absolute right-0 top-0 inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </div>
          <FieldError message={fieldErrors.password} />
        </div>

        <div className="flex justify-end">
          <Link
            href="/forgot-password"
            className="text-xs font-semibold text-primary hover:underline"
          >
            {t.auth.forgotPassword}
          </Link>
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
          <span>{t.auth.loginSubmit}</span>
        </Button>

        <PasskeyLoginButton email={email} />

        <TelegramLoginWidget />
      </form>

      <p className="text-center text-sm text-muted-foreground">
        {t.auth.noAccount}{" "}
        <Link href="/register" className="font-semibold text-primary hover:underline">
          {t.nav.register}
        </Link>
      </p>
    </div>
  );
}
