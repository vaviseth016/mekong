"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { MekongLogo } from "@/components/brand/MekongLogo";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError, Input, Label } from "@/components/ui/input";
import { authPost, localizeApiError } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { foldKhmerDigits } from "@/lib/utils";

const KH_PHONE_LOCAL_OR_E164_RE = /^(?:0[1-9]\d{7,8}|(?:\+|00)?855[1-9]\d{7,8})$/;
const TELEGRAM_HANDLE_RE = /^[a-zA-Z][a-zA-Z0-9_]{4,31}$/;

function isValidOptionalPhone(raw: string): boolean {
  const trimmed = foldKhmerDigits(raw).replace(/[\s\-().]+/g, "");
  if (!trimmed) return true;
  return KH_PHONE_LOCAL_OR_E164_RE.test(trimmed);
}

function isValidOptionalTelegram(raw: string): boolean {
  let value = raw.trim();
  if (!value) return true;
  value = value
    .replace(/^(?:https?:\/\/)?(?:www\.)?t\.me\//i, "")
    .replace(/^@+/, "")
    .split(/[?/]/, 1)[0]
    .trim();
  return TELEGRAM_HANDLE_RE.test(value);
}

export default function RegisterPage() {
  const { lang, t } = useI18n();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState("");
  const [telegram, setTelegram] = useState("");
  const [acceptTos, setAcceptTos] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    displayName?: string;
    email?: string;
    password?: string;
    phone?: string;
    telegram?: string;
    tos?: string;
  }>({});
  const [done, setDone] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMsg, setResendMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const nextErrors: {
      displayName?: string;
      email?: string;
      password?: string;
      phone?: string;
      telegram?: string;
      tos?: string;
    } = {};
    if (!displayName.trim()) nextErrors.displayName = t.validation.required;
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      nextErrors.email = t.validation.required;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = t.validation.invalidEmail;
    }
    if (!password) {
      nextErrors.password = t.validation.required;
    } else if (password.length < 8) {
      nextErrors.password = t.auth.passwordTooShort;
    } else if (/^\d+$/.test(password)) {
      nextErrors.password = t.auth.passwordNumericOnly;
    }
    if (!isValidOptionalPhone(phone)) {
      nextErrors.phone = t.auth.phoneInvalidHint;
    }
    if (!isValidOptionalTelegram(telegram)) {
      nextErrors.telegram = t.auth.telegramInvalidHint;
    }
    if (!acceptTos) {
      nextErrors.tos = t.auth.tosRequiredError;
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      const firstId = nextErrors.displayName
        ? "reg-name"
        : nextErrors.email
        ? "reg-email"
        : nextErrors.password
        ? "reg-password"
        : nextErrors.phone
        ? "reg-phone"
        : nextErrors.telegram
        ? "reg-tg"
        : null;
      if (firstId) window.document.getElementById(firstId)?.focus();
      return;
    }
    setFieldErrors({});

    setLoading(true);
    try {
      await authPost("register", {
        display_name: displayName.trim(),
        email: trimmedEmail,
        password,
        phone: phone.trim() || null,
        telegram: telegram.trim() || null,
        accept_tos: acceptTos,
        captcha_token: captchaToken,
      });
      setDone(true);
    } catch (err) {
      setError(localizeApiError(err, lang, "Registration failed."));
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (!email.trim()) return;
    setResending(true);
    setResendMsg(null);
    setError(null);
    try {
      await authPost("resend-verification", { email: email.trim() });
      setResendMsg(t.auth.registerResendDone);
    } catch (err) {
      setError(localizeApiError(err, lang, "Failed to resend verification email."));
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-5 py-4">
      <div className="flex flex-col items-center gap-2 text-center">
        <MekongLogo size={44} label={t.brand} />
        <h1 className="text-xl font-bold text-foreground">{t.auth.registerTitle}</h1>
      </div>

      {done ? (
        <div className="space-y-4 rounded-card border border-border bg-card p-5 shadow-card">
          <Alert variant="verified">
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
            <div className="space-y-1">
              <AlertTitle>{t.auth.registerSuccessTitle}</AlertTitle>
              <AlertDescription className="khmer-safe">
                <span className="block font-semibold text-foreground break-all">
                  {email.trim()}
                </span>
                <span className="block mt-1">{t.auth.registerSuccessDesc}</span>
              </AlertDescription>
            </div>
          </Alert>

          {resendMsg && (
            <Alert variant="verified">
              <AlertDescription>{resendMsg}</AlertDescription>
            </Alert>
          )}
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2.5">
            <Button asChild className="w-full">
              <Link href="/login">{t.nav.login}</Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={resending}
              onClick={() => void handleResend()}
            >
              {resending && (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{t.profile.resendVerify}</span>
            </Button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="rounded-card border border-border bg-card p-5 shadow-card space-y-4"
        >
          <div>
            <Label htmlFor="reg-name" required>{t.auth.displayName}</Label>
            <Input
              id="reg-name"
              value={displayName}
              invalid={Boolean(fieldErrors.displayName)}
              onChange={(e) => {
                setDisplayName(e.target.value);
                if (fieldErrors.displayName) {
                  setFieldErrors((prev) => ({ ...prev, displayName: undefined }));
                }
              }}
            />
            <FieldError message={fieldErrors.displayName} />
          </div>
          <div>
            <Label htmlFor="reg-email" required>{t.auth.email}</Label>
            <Input
              id="reg-email"
              type="email"
              autoComplete="email"
              value={email}
              invalid={Boolean(fieldErrors.email)}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) {
                  setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }
              }}
            />
            <FieldError message={fieldErrors.email} />
          </div>
          <div>
            <Label htmlFor="reg-password" required>{t.auth.password}</Label>
            <div className="relative">
              <Input
                id="reg-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                invalid={Boolean(fieldErrors.password)}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }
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
            <p className="mt-1 text-xs text-muted-foreground khmer-safe">
              {t.auth.passwordHint}
            </p>
            <FieldError message={fieldErrors.password} />
          </div>
          <div>
            <Label htmlFor="reg-phone">{t.auth.phoneOptional}</Label>
            <Input
              id="reg-phone"
              type="tel"
              value={phone}
              invalid={Boolean(fieldErrors.phone)}
              onChange={(e) => {
                setPhone(e.target.value);
                if (fieldErrors.phone) {
                  setFieldErrors((prev) => ({ ...prev, phone: undefined }));
                }
              }}
              placeholder="+85512345678"
              className="tabular-nums"
            />
            <FieldError message={fieldErrors.phone} />
            <p className="mt-1 text-xs text-muted-foreground khmer-safe">
              {t.auth.phoneHint}
            </p>
          </div>
          <div>
            <Label htmlFor="reg-tg">{t.auth.telegramOptional}</Label>
            <Input
              id="reg-tg"
              value={telegram}
              invalid={Boolean(fieldErrors.telegram)}
              onChange={(e) => {
                setTelegram(e.target.value);
                if (fieldErrors.telegram) {
                  setFieldErrors((prev) => ({ ...prev, telegram: undefined }));
                }
              }}
              placeholder="@username"
            />
            <FieldError message={fieldErrors.telegram} />
            <p className="mt-1 text-xs text-muted-foreground khmer-safe">
              {t.auth.telegramHint}
            </p>
          </div>

          <div>
            <label className="flex items-start gap-2.5 cursor-pointer text-xs leading-[1.6] text-foreground min-h-[44px]">
              <Checkbox
                checked={acceptTos}
                onCheckedChange={(checked) => {
                  setAcceptTos(checked);
                  if (fieldErrors.tos) {
                    setFieldErrors((prev) => ({ ...prev, tos: undefined }));
                  }
                }}
                className="mt-0.5"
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
                <span className="ml-0.5 font-bold text-destructive" aria-hidden="true">
                  *
                </span>
              </span>
            </label>
            <FieldError message={fieldErrors.tos} className="mt-0.5" />
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertDescription className="khmer-safe">{error}</AlertDescription>
            </Alert>
          )}

          <TurnstileWidget onToken={setCaptchaToken} />

          <Button type="submit" variant="cta" className="w-full" disabled={loading}>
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
