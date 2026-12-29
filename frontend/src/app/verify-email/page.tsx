"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ApiClientError, authPost } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/LanguageProvider";

function VerifyEmailInner() {
  const { t } = useI18n();
  const sp = useSearchParams();
  const token = sp.get("token") || "";
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("Missing verification token.");
      return;
    }
    authPost("verify-email", { token })
      .then(() => {
        setStatus("ok");
        setMessage(t.profile.verifiedStatus);
      })
      .catch((err) => {
        setStatus("error");
        setMessage(
          err instanceof ApiClientError ? err.message : "Verification failed."
        );
      });
  }, [token, t.profile.verifiedStatus]);

  return (
    <div className="mx-auto max-w-md space-y-4 py-8 text-center">
      <h1 className="text-xl font-bold text-foreground">{t.auth.verifyEmailTitle}</h1>
      {status === "loading" && (
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" strokeWidth={1.75} aria-hidden="true" />
      )}
      {status === "ok" && (
        <Alert variant="verified">
          <CheckCircle2 className="h-5 w-5 shrink-0" strokeWidth={2} aria-hidden="true" />
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}
      {status === "error" && (
        <Alert variant="destructive">
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}
      <Button asChild className="w-full">
        <Link href="/login">{t.nav.login}</Link>
      </Button>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center">...</div>}>
      <VerifyEmailInner />
    </Suspense>
  );
}
