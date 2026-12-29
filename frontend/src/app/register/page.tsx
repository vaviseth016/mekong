"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { MekongLogo } from "@/components/brand/MekongLogo";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { ApiClientError, authPost } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/LanguageProvider";

export default function RegisterPage() {
  const { t } = useI18n();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [telegram, setTelegram] = useState("");
  const [acceptTos, setAcceptTos] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await authPost("register", {
        display_name: displayName.trim(),
        email: email.trim(),
        password,
        phone: phone.trim() || null,
        telegram: telegram.trim() || null,
        accept_tos: acceptTos,
        captcha_token: captchaToken,
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Registration failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-5 py-4">
      <div className="flex flex-col items-center gap-2 text-center">
        <MekongLogo size={44} label={t.brand} />
        <h1 className="text-xl font-bold text-foreground">{t.auth.registerTitle}</h1>
      </div>

      {done ? (
        <div className="space-y-4">
          <Alert variant="verified">
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
            <AlertDescription>{t.sell.verifyRequiredBanner}</AlertDescription>
          </Alert>
          <Button asChild className="w-full">
            <Link href="/login">{t.nav.login}</Link>
          </Button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-card border border-border bg-card p-5 shadow-card space-y-4"
        >
          <div>
            <Label htmlFor="reg-name">{t.auth.displayName}</Label>
            <Input
              id="reg-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="reg-email">{t.auth.email}</Label>
            <Input
              id="reg-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="reg-password">{t.auth.password}</Label>
            <Input
              id="reg-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
            />
          </div>
          <div>
            <Label htmlFor="reg-phone">{t.auth.phoneOptional}</Label>
            <Input
              id="reg-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+85512345678"
              className="tabular-nums"
            />
          </div>
          <div>
            <Label htmlFor="reg-tg">{t.auth.telegramOptional}</Label>
            <Input
              id="reg-tg"
              value={telegram}
              onChange={(e) => setTelegram(e.target.value)}
              placeholder="@username"
            />
          </div>

          <label className="flex items-start gap-2.5 cursor-pointer text-xs leading-[1.6] text-foreground">
            <input
              type="checkbox"
              checked={acceptTos}
              onChange={(e) => setAcceptTos(e.target.checked)}
              required
              className="mt-1 h-4 w-4 accent-[var(--color-primary)]"
            />
            <span>
              {t.auth.acceptTos}{" "}
              <Link href="/terms" className="text-primary underline">
                {t.footer.terms}
              </Link>{" "}
              /{" "}
              <Link href="/privacy" className="text-primary underline">
                {t.footer.privacy}
              </Link>
            </span>
          </label>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <TurnstileWidget onToken={setCaptchaToken} />

          <Button type="submit" variant="cta" className="w-full" disabled={loading || !acceptTos}>
            {loading && (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{t.auth.registerSubmit}</span>
          </Button>
        </form>
      )}

      <p className="text-center text-sm text-muted-foreground">
        {t.auth.hasAccount}{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          {t.nav.login}
        </Link>
      </p>
    </div>
  );
}
