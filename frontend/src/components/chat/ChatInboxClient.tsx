"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  Flag,
  Loader2,
  MessageCircle,
  Send,
  ShieldAlert,
  User as UserIcon,
  X,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { dispatchChatUnreadRefresh } from "@/components/chat/ChatUnreadBadge";
import { bffFetch, localizeApiError } from "@/lib/api/client";
import type {
  ChatConversationItem,
  ChatMessageItem,
  ChatMessagesResponse,
  PrivateUser,
} from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { cn, formatRelativeDate } from "@/lib/utils";

interface ChatInboxClientProps {
  currentUser: PrivateUser;
}

const FAST_POLL_MS = 3500;
const IDLE_POLL_MS = 12000;
const IDLE_AFTER_MS = 60000;

export function ChatInboxClient({ currentUser }: ChatInboxClientProps) {
  const { lang, t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("c");

  const [conversations, setConversations] = useState<ChatConversationItem[]>([]);
  const [loadingInbox, setLoadingInbox] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(requestedId);
  const [activeConv, setActiveConv] = useState<ChatConversationItem | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [loadingThread, setLoadingThread] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("scam");
  const [reportDetails, setReportDetails] = useState("");
  const [submittingReport, setSubmittingReport] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const latestMessageIdRef = useRef<string | null>(null);

  useEffect(() => {
    latestMessageIdRef.current =
      messages.length > 0 ? messages[messages.length - 1].id : null;
  }, [messages]);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, []);

  const loadInbox = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoadingInbox(true);
    try {
      const data = await bffFetch<{ items: ChatConversationItem[] }>(
        "chat/conversations?limit=40"
      );
      setConversations(data.items || []);
    } catch (err) {
      if (showSpinner) {
        setError(localizeApiError(err, lang, "Could not load conversations."));
      }
    } finally {
      if (showSpinner) setLoadingInbox(false);
    }
  }, [lang]);

  const markConversationRead = useCallback(async (convId: string) => {
    try {
      await bffFetch(`chat/conversations/${convId}/read`, {
        method: "POST",
        body: "{}",
      });
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, unread_count: 0 } : c))
      );
      dispatchChatUnreadRefresh();
    } catch {
      // Non-fatal
    }
  }, []);

  const openConversation = useCallback(
    async (convId: string) => {
      setLoadingThread(true);
      setError(null);
      setNotice(null);
      setReportOpen(false);
      lastActivityRef.current = Date.now();
      try {
        const res = await bffFetch<ChatMessagesResponse>(
          `chat/conversations/${convId}/messages?limit=40`
        );
        setActiveConv(res.conversation);
        setMessages(res.items || []);
        setHasMoreOlder(Boolean(res.has_more));
        setConversations((prev) => {
          const exists = prev.some((c) => c.id === res.conversation.id);
          if (!exists) return [res.conversation, ...prev];
          return prev.map((c) =>
            c.id === res.conversation.id ? { ...res.conversation, unread_count: 0 } : c
          );
        });
        if (res.conversation.unread_count > 0) {
          void markConversationRead(convId);
        }
        window.setTimeout(scrollToBottom, 50);
      } catch (err) {
        setError(localizeApiError(err, lang, "Could not load conversation."));
        setActiveConv(null);
        setMessages([]);
      } finally {
        setLoadingThread(false);
      }
    },
    [lang, markConversationRead, scrollToBottom]
  );

  useEffect(() => {
    void loadInbox(true);
  }, [loadInbox]);

  useEffect(() => {
    if (requestedId && requestedId !== activeId) {
      setActiveId(requestedId);
    }
  }, [requestedId, activeId]);

  useEffect(() => {
    if (activeId) {
      void openConversation(activeId);
    }
  }, [activeId, openConversation]);

  // Smart adaptive delta polling for active thread (pauses when tab is hidden)
  useEffect(() => {
    if (!activeId) return;
    let cancelled = false;
    let timer: number | undefined;

    const scheduleNext = () => {
      if (cancelled) return;
      const idleMs = Date.now() - lastActivityRef.current;
      const delay = idleMs > IDLE_AFTER_MS ? IDLE_POLL_MS : FAST_POLL_MS;
      timer = window.setTimeout(() => {
        void pollDelta();
      }, delay);
    };

    const pollDelta = async () => {
      if (cancelled) return;
      if (document.visibilityState === "hidden") {
        scheduleNext();
        return;
      }
      const afterId = latestMessageIdRef.current;
      const query = afterId
        ? `?after_id=${encodeURIComponent(afterId)}&limit=40`
        : `?limit=40`;
      try {
        const res = await bffFetch<ChatMessagesResponse>(
          `chat/conversations/${activeId}/messages${query}`
        );
        if (cancelled) return;
        setActiveConv(res.conversation);
        const incoming = res.items || [];
        if (incoming.length > 0) {
          lastActivityRef.current = Date.now();
          let addedCount = 0;
          let hasCounterpartyMsg = false;
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const fresh = incoming.filter((m) => !seen.has(m.id));
            if (fresh.length === 0) return prev;
            addedCount = fresh.length;
            hasCounterpartyMsg = fresh.some((m) => m.sender_id !== currentUser.id);
            return [...prev, ...fresh];
          });
          if (addedCount > 0) {
            const newest = incoming[incoming.length - 1];
            setConversations((prev) =>
              prev.map((c) =>
                c.id === activeId
                  ? {
                      ...res.conversation,
                      last_message_preview: newest.body.slice(0, 200),
                      last_message_at: newest.created_at,
                      unread_count: 0,
                    }
                  : c
              )
            );
            if (hasCounterpartyMsg) {
              void markConversationRead(activeId);
            }
            window.setTimeout(scrollToBottom, 60);
          }
        }
      } catch {
        // Ignore transient poll errors
      }
      scheduleNext();
    };

    scheduleNext();
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        lastActivityRef.current = Date.now();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [activeId, currentUser.id, markConversationRead, scrollToBottom]);

  function selectConversation(convId: string) {
    setActiveId(convId);
    router.replace(`/messages?c=${encodeURIComponent(convId)}`, { scroll: false });
  }

  function backToInbox() {
    setActiveId(null);
    setActiveConv(null);
    setMessages([]);
    router.replace("/messages", { scroll: false });
    void loadInbox(false);
  }

  async function handleLoadOlder() {
    if (!activeId || messages.length === 0 || loadingOlder) return;
    const oldestId = messages[0].id;
    setLoadingOlder(true);
    try {
      const res = await bffFetch<ChatMessagesResponse>(
        `chat/conversations/${activeId}/messages?before_id=${encodeURIComponent(oldestId)}&limit=40`
      );
      const older = res.items || [];
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const merged = older.filter((m) => !seen.has(m.id));
        return [...merged, ...prev];
      });
      setHasMoreOlder(Boolean(res.has_more));
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not load older messages."));
    } finally {
      setLoadingOlder(false);
    }
  }

  async function sendText(textToSend: string, clearDraft = false) {
    const trimmed = textToSend.trim();
    if (!activeId || !trimmed || sending) return;
    setSending(true);
    setError(null);
    lastActivityRef.current = Date.now();
    try {
      const msg = await bffFetch<ChatMessageItem>(
        `chat/conversations/${activeId}/messages`,
        {
          method: "POST",
          body: JSON.stringify({ body: trimmed }),
        }
      );
      if (clearDraft) {
        setDraft("");
      }
      setMessages((prev) =>
        prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
      );
      setConversations((prev) => {
        const updated = prev.map((c) =>
          c.id === activeId
            ? {
                ...c,
                last_message_preview: msg.body.slice(0, 200),
                last_message_at: msg.created_at,
                unread_count: 0,
              }
            : c
        );
        const idx = updated.findIndex((c) => c.id === activeId);
        if (idx > 0) {
          const [item] = updated.splice(idx, 1);
          updated.unshift(item);
        }
        return updated;
      });
      window.setTimeout(scrollToBottom, 50);
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not send message."));
    } finally {
      setSending(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await sendText(draft, true);
  }

  async function handleToggleBlock() {
    if (!activeConv || busyAction) return;
    const isCurrentlyBlocked = activeConv.status === "blocked";
    if (!isCurrentlyBlocked && !window.confirm(t.chat.confirmBlock)) {
      return;
    }
    setBusyAction(true);
    setError(null);
    try {
      const updated = await bffFetch<ChatConversationItem>(
        `chat/conversations/${activeConv.id}/${isCurrentlyBlocked ? "unblock" : "block"}`,
        { method: "POST", body: "{}" }
      );
      setActiveConv(updated);
      setConversations((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not update block status."));
    } finally {
      setBusyAction(false);
    }
  }

  async function handleReportSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activeConv || submittingReport) return;
    setSubmittingReport(true);
    setError(null);
    try {
      await bffFetch(`chat/conversations/${activeConv.id}/report`, {
        method: "POST",
        body: JSON.stringify({
          reason: reportReason,
          details: reportDetails.trim(),
        }),
      });
      setReportOpen(false);
      setReportDetails("");
      setNotice(t.chat.reportSuccess);
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not submit report."));
    } finally {
      setSubmittingReport(false);
    }
  }

  const canSend =
    Boolean(activeConv) &&
    activeConv?.status === "active" &&
    activeConv?.counterparty.is_active;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-xl sm:text-2xl font-bold text-foreground">
          <MessageCircle className="h-6 w-6 text-primary" strokeWidth={1.75} aria-hidden="true" />
          <span>{t.chat.pageTitle}</span>
        </h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[320px_1fr] lg:grid-cols-[340px_1fr] gap-4">
        {/* Inbox list */}
        <aside
          aria-label={t.chat.pageTitle}
          className={cn(
            "rounded-card border border-border bg-card shadow-card overflow-hidden flex flex-col max-h-[calc(100vh-190px)] min-h-[420px]",
            activeId ? "hidden md:flex" : "flex"
          )}
        >
          {loadingInbox ? (
            <div className="flex flex-1 items-center justify-center p-8 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            </div>
          ) : conversations.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
              <MessageCircle
                className="h-10 w-10 text-muted-foreground"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <p className="text-sm font-bold text-foreground">{t.chat.inboxEmpty}</p>
              <p className="text-xs text-muted-foreground khmer-safe">
                {t.chat.inboxEmptyDesc}
              </p>
              <Button asChild variant="outline" size="sm" className="mt-2">
                <Link href="/search">{t.nav.search}</Link>
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-border overflow-y-auto flex-1">
              {conversations.map((conv) => {
                const isSelected = conv.id === activeId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => selectConversation(conv.id)}
                    className={cn(
                      "flex w-full items-start gap-3 p-3.5 text-left transition-colors min-h-[72px]",
                      isSelected
                        ? "bg-chip-bg/70"
                        : "hover:bg-muted/60"
                    )}
                  >
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-btn border border-border bg-muted">
                      {conv.listing.thumb_url ? (
                        <Image
                          src={conv.listing.thumb_url}
                          alt={conv.listing.title || t.chat.deletedListing}
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                          <UserIcon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 min-w-0 text-sm font-bold text-foreground">
                          <span className="truncate">{conv.counterparty.display_name}</span>
                          {conv.counterparty.is_verified_contact && (
                            <BadgeCheck
                              className="h-3.5 w-3.5 shrink-0 text-verified"
                              strokeWidth={2}
                              aria-hidden="true"
                            />
                          )}
                        </span>
                        {conv.last_message_at && (
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {formatRelativeDate(conv.last_message_at, lang)}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs font-medium text-primary">
                        {conv.listing.title || t.chat.deletedListing}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs text-muted-foreground">
                          {conv.last_message_preview || t.chat.selectConversation}
                        </p>
                        {conv.unread_count > 0 && (
                          <span className="inline-flex min-w-[20px] h-5 shrink-0 items-center justify-center rounded-full bg-cta px-1.5 text-[11px] font-bold text-cta-foreground tabular-nums">
                            {conv.unread_count > 99 ? "99+" : conv.unread_count}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Active conversation thread */}
        <section
          className={cn(
            "rounded-card border border-border bg-card shadow-card overflow-hidden flex flex-col min-h-[480px] max-h-[calc(100vh-190px)]",
            activeId ? "flex" : "hidden md:flex"
          )}
        >
          {!activeId ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-muted-foreground">
              <MessageCircle className="h-10 w-10" strokeWidth={1.5} aria-hidden="true" />
              <p className="text-sm khmer-safe">{t.chat.selectConversation}</p>
            </div>
          ) : loadingThread ? (
            <div className="flex flex-1 items-center justify-center p-8 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            </div>
          ) : activeConv ? (
            <>
              {/* Thread header */}
              <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5 sm:px-4 bg-card shrink-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={backToInbox}
                    aria-label={t.chat.backToInbox}
                    className="inline-flex md:hidden min-h-[44px] min-w-[44px] items-center justify-center rounded-btn text-foreground hover:bg-muted shrink-0"
                  >
                    <ArrowLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-bold text-foreground truncate">
                        {activeConv.counterparty.display_name}
                      </span>
                      {activeConv.counterparty.is_verified_contact && (
                        <BadgeCheck
                          className="h-4 w-4 shrink-0 text-verified"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      )}
                      {activeConv.status === "blocked" && (
                        <Badge variant="destructive">Blocked</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground min-w-0">
                      {activeConv.listing.canonical_path ? (
                        <Link
                          href={activeConv.listing.canonical_path}
                          className="truncate font-medium text-primary hover:underline"
                        >
                          {activeConv.listing.title}
                        </Link>
                      ) : (
                        <span className="truncate">
                          {activeConv.listing.title || t.chat.deletedListing}
                        </span>
                      )}
                      {activeConv.listing.price && (
                        <span className="shrink-0 font-bold text-price tabular-nums">
                          {activeConv.listing.price}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {(activeConv.status === "active" || activeConv.blocked_by_me) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busyAction}
                      onClick={() => void handleToggleBlock()}
                      aria-label={
                        activeConv.status === "blocked"
                          ? t.chat.unblockUser
                          : t.chat.blockUser
                      }
                    >
                      <Ban className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      <span className="hidden sm:inline">
                        {activeConv.status === "blocked"
                          ? t.chat.unblockUser
                          : t.chat.blockUser}
                      </span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setReportOpen((prev) => !prev)}
                    aria-label={t.chat.reportChat}
                    className="text-destructive hover:bg-destructive/10"
                  >
                    <Flag className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span className="hidden sm:inline">{t.chat.reportChat}</span>
                  </Button>
                </div>
              </div>

              {/* Pinned safety notice */}
              <div className="flex items-center gap-2 border-b border-warning-border/40 bg-warning-bg px-3 py-2 sm:px-4 text-xs font-medium text-warning-fg shrink-0">
                <ShieldAlert className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                <span className="khmer-safe">{t.chat.safetyBar}</span>
              </div>

              {/* Inline report form */}
              {reportOpen && (
                <form
                  onSubmit={handleReportSubmit}
                  className="border-b border-border bg-muted/40 p-3.5 space-y-2.5 shrink-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-foreground">
                      {t.chat.reportTitle}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReportOpen(false)}
                      aria-label={t.report.cancel}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-btn hover:bg-muted"
                    >
                      <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <Label htmlFor="chat-report-reason">{t.report.reasonLabel}</Label>
                      <Select
                        id="chat-report-reason"
                        value={reportReason}
                        onChange={(e) => setReportReason(e.target.value)}
                      >
                        <option value="scam">{t.report.reasons.scam}</option>
                        <option value="prohibited_item">{t.report.reasons.prohibited_item}</option>
                        <option value="duplicate_spam">{t.report.reasons.duplicate_spam}</option>
                        <option value="fake_price">{t.report.reasons.fake_price}</option>
                        <option value="other">{t.report.reasons.other}</option>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="chat-report-details">{t.report.detailsLabel}</Label>
                      <Input
                        id="chat-report-details"
                        value={reportDetails}
                        onChange={(e) => setReportDetails(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setReportOpen(false)}
                    >
                      {t.report.cancel}
                    </Button>
                    <Button
                      type="submit"
                      variant="destructive"
                      size="sm"
                      disabled={submittingReport}
                    >
                      {submittingReport && (
                        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      <span>{t.report.submit}</span>
                    </Button>
                  </div>
                </form>
              )}

              {/* Messages scroll area */}
              <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3 bg-muted/20">
                {hasMoreOlder && (
                  <div className="flex justify-center">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={loadingOlder}
                      onClick={() => void handleLoadOlder()}
                    >
                      {loadingOlder && (
                        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      <span>{t.chat.loadOlder}</span>
                    </Button>
                  </div>
                )}

                {messages.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground khmer-safe">
                    {t.chat.inputPlaceholder}
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.sender_id === currentUser.id;
                    return (
                      <div
                        key={msg.id}
                        className={cn(
                          "flex flex-col gap-0.5",
                          isMine ? "items-end" : "items-start"
                        )}
                      >
                        <div
                          className={cn(
                            "max-w-[82%] rounded-card px-3.5 py-2.5 text-[15px] leading-[1.7] whitespace-pre-wrap break-words shadow-sm",
                            isMine
                              ? "bg-primary text-primary-foreground"
                              : "border border-border bg-card text-foreground"
                          )}
                        >
                          {msg.body}
                        </div>
                        <span className="px-1 text-xs text-muted-foreground">
                          {isMine ? t.chat.you : msg.sender_name} •{" "}
                          {formatRelativeDate(msg.created_at, lang)}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Alerts */}
              {(error || notice) && (
                <div className="px-3 pt-2 sm:px-4 shrink-0 space-y-2">
                  {notice && (
                    <Alert variant="verified">
                      <AlertDescription className="khmer-safe">{notice}</AlertDescription>
                    </Alert>
                  )}
                  {error && (
                    <Alert variant="destructive">
                      <AlertDescription className="khmer-safe">{error}</AlertDescription>
                    </Alert>
                  )}
                </div>
              )}

              {/* Composer */}
              <div className="border-t border-border bg-card p-3 sm:px-4 space-y-2.5 shrink-0">
                {!activeConv.counterparty.is_active ? (
                  <p className="text-xs font-medium text-muted-foreground text-center py-1 khmer-safe">
                    {t.chat.inactiveUser}
                  </p>
                ) : activeConv.status === "blocked" ? (
                  <p className="text-xs font-medium text-destructive text-center py-1 khmer-safe">
                    {activeConv.blocked_by_me
                      ? t.chat.blockedNotice
                      : t.chat.blockedByOther}
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {t.chat.quickReplies.map((qr) => (
                        <button
                          key={qr}
                          type="button"
                          disabled={sending}
                          onClick={() => void sendText(qr)}
                          className="inline-flex min-h-[44px] items-center rounded-chip border border-border bg-chip-bg px-3 py-1 text-xs font-semibold text-chip-fg hover:opacity-85 transition-opacity"
                        >
                          {qr}
                        </button>
                      ))}
                    </div>

                    <form onSubmit={handleSubmit} className="flex items-end gap-2">
                      <Textarea
                        id="chat-input"
                        rows={1}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            void sendText(draft, true);
                          }
                        }}
                        placeholder={t.chat.inputPlaceholder}
                        maxLength={2000}
                        className="min-h-[44px] max-h-[120px] flex-1 resize-none py-2.5"
                      />
                      <Button
                        type="submit"
                        variant="cta"
                        disabled={sending || !canSend || !draft.trim()}
                        aria-label={t.chat.send}
                        className="shrink-0"
                      >
                        {sending ? (
                          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                        ) : (
                          <Send className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        )}
                        <span className="hidden sm:inline">{t.chat.send}</span>
                      </Button>
                    </form>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-destructive">
              {error || "Conversation not found."}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
