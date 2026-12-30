import Link from "next/link";
import { Suspense } from "react";
import { MessageCircle } from "lucide-react";
import { ChatInboxClient } from "@/components/chat/ChatInboxClient";
import { Button } from "@/components/ui/button";
import { fetchCurrentUserSSR } from "@/lib/api/server";
import { getServerI18n } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export default async function MessagesPage() {
  const [{ t }, user] = await Promise.all([
    getServerI18n(),
    fetchCurrentUserSSR(),
  ]);

  if (!user) {
    return (
      <div className="mx-auto max-w-md rounded-card border border-border bg-card p-6 text-center shadow-card space-y-4">
        <MessageCircle
          className="mx-auto h-10 w-10 text-primary"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <h1 className="text-xl font-bold text-foreground">{t.chat.pageTitle}</h1>
        <p className="text-sm text-muted-foreground khmer-safe">
          {t.chat.loginRequired}
        </p>
        <div className="flex justify-center gap-3">
          <Button asChild>
            <Link href="/login">{t.nav.login}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/register">{t.nav.register}</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <Suspense fallback={<div className="py-12 text-center">...</div>}>
      <ChatInboxClient currentUser={user} />
    </Suspense>
  );
}
