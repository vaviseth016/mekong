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
  Mic,
  Send,
  ShieldAlert,
  Smile,
  SmilePlus,
  Star,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CustomSelect } from "@/components/ui/custom-select";
import { Input, Label, Textarea } from "@/components/ui/input";
import { ChatAvatar } from "@/components/chat/ChatAvatar";
import { ChatEmojiPicker } from "@/components/chat/ChatEmojiPicker";
import { dispatchChatUnreadRefresh } from "@/components/chat/ChatUnreadBadge";
import {
  REACTION_EMOJIS,
  isJumboEmojiMessage,
} from "@/components/chat/emojiData";
import { VoiceMessageBubble } from "@/components/chat/VoiceMessageBubble";
import { bffFetch, localizeApiError } from "@/lib/api/client";
import type {
  ChatConversationItem,
  ChatMessageItem,
  ChatMessageReactionSummary,
  ChatMessagesResponse,
  ChatReactResponse,
  PrivateUser,
} from "@/lib/api/types";
import {
  isChatSoundMuted,
  playIncomingMessageSound,
  playSentMessageSound,
  setChatSoundMuted,
  unlockChatAudio,
} from "@/lib/chat/sound";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { cn, formatRelativeDate } from "@/lib/utils";

interface ChatInboxClientProps {
  currentUser: PrivateUser;
}

const FAST_POLL_MS = 3500;
const IDLE_POLL_MS = 12000;
const IDLE_AFTER_MS = 60000;
const INBOX_SYNC_MS = 15000;
const GROUP_WINDOW_MS = 5 * 60 * 1000;
const MAX_VOICE_SEC = 30;

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function pickRecorderMimeType(): { mimeType: string; ext: string } {
  if (typeof MediaRecorder === "undefined") {
    return { mimeType: "", ext: "webm" };
  }
  const candidates: Array<{ mimeType: string; ext: string }> = [
    { mimeType: "audio/webm;codecs=opus", ext: "webm" },
    { mimeType: "audio/webm", ext: "webm" },
    { mimeType: "audio/mp4", ext: "m4a" },
    { mimeType: "audio/ogg;codecs=opus", ext: "ogg" },
  ];
  for (const c of candidates) {
    if (
      typeof MediaRecorder.isTypeSupported === "function" &&
      MediaRecorder.isTypeSupported(c.mimeType)
    ) {
      return c;
    }
  }
  return { mimeType: "", ext: "webm" };
}

function extFromMime(mime: string): string {
  const lower = (mime || "").toLowerCase();
  if (lower.includes("mp4") || lower.includes("m4a") || lower.includes("aac")) return "m4a";
  if (lower.includes("ogg")) return "ogg";
  if (lower.includes("mpeg") || lower.includes("mp3")) return "mp3";
  if (lower.includes("wav")) return "wav";
  return "webm";
}

function computeOptimisticReactions(
  current: ChatMessageReactionSummary[],
  emoji: string
): ChatMessageReactionSummary[] {
  const prevMine = current.find((r) => r.reacted_by_me)?.emoji ?? null;
  const counts = new Map<string, number>();
  for (const r of current) {
    if (r.count > 0) counts.set(r.emoji, r.count);
  }

  let nextMine: string | null = emoji;
  if (prevMine === emoji) {
    const c = (counts.get(emoji) ?? 1) - 1;
    if (c <= 0) counts.delete(emoji);
    else counts.set(emoji, c);
    nextMine = null;
  } else {
    if (prevMine) {
      const c = (counts.get(prevMine) ?? 1) - 1;
      if (c <= 0) counts.delete(prevMine);
      else counts.set(prevMine, c);
    }
    counts.set(emoji, (counts.get(emoji) ?? 0) + 1);
  }

  const order = new Map<string, number>(
    REACTION_EMOJIS.map((e, i) => [e, i])
  );
  return Array.from(counts.entries())
    .sort((a, b) => (order.get(a[0]) ?? 99) - (order.get(b[0]) ?? 99))
    .map(([e, count]) => ({
      emoji: e,
      count,
      reacted_by_me: e === nextMine,
    }));
}

function renderInboxPreview(
  preview: string,
  t: ReturnType<typeof useI18n>["t"]
): React.ReactNode {
  if (!preview) {
    return (
      <span className="italic text-muted-foreground/85">{t.chat.noMessagesYet}</span>
    );
  }
  if (preview.startsWith("__voice__")) {
    const parts = preview.split(":");
    const dur = parts.length > 1 ? parseInt(parts[1], 10) : 0;
    return (
      <span className="inline-flex items-center gap-1 min-w-0 text-muted-foreground">
        <Mic className="h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={2} aria-hidden="true" />
        <span className="truncate">
          {t.chat.voiceMessagePreview}
          {Number.isFinite(dur) && dur > 0 ? ` (${formatTimer(dur)})` : ""}
        </span>
      </span>
    );
  }
  return <span className="truncate text-muted-foreground">{preview}</span>;
}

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

  const [soundMuted, setSoundMuted] = useState(false);
  const [canRecordVoice, setCanRecordVoice] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);
  const [uploadingVoice, setUploadingVoice] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [reportReason, setReportReason] = useState("scam");
  const [reportDetails, setReportDetails] = useState("");
  const [submittingReport, setSubmittingReport] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [reactingMsgId, setReactingMsgId] = useState<string | null>(null);

  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const emojiButtonRef = useRef<HTMLButtonElement | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const latestMessageIdRef = useRef<string | null>(null);
  const lastReactionSyncRef = useRef<string | null>(null);
  const prevUnreadMapRef = useRef<Map<string, number>>(new Map());
  const activeIdRef = useRef<string | null>(activeId);
  const inboxInitializedRef = useRef(false);

  // Voice recording refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartedAtRef = useRef<number>(0);
  const discardRecordingRef = useRef<boolean>(false);

  useEffect(() => {
    setSoundMuted(isChatSoundMuted());
    setCanRecordVoice(
      typeof window !== "undefined" &&
        typeof MediaRecorder !== "undefined" &&
        Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
    );
  }, []);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    latestMessageIdRef.current =
      messages.length > 0 ? messages[messages.length - 1].id : null;
  }, [messages]);

  useEffect(() => {
    if (!reactingMsgId) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setReactingMsgId(null);
    };
    const onPointerDown = (ev: PointerEvent) => {
      const target = ev.target as Element | null;
      if (target?.closest("[data-reaction-popover]")) return;
      setReactingMsgId(null);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [reactingMsgId]);

  const scrollMessagesToBottom = useCallback((instant = false) => {
    const el = messagesContainerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: instant ? "auto" : "smooth",
    });
  }, []);

  const cleanupRecorderResources = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
  }, []);

  const cancelVoiceRecording = useCallback(() => {
    discardRecordingRef.current = true;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
      } catch {
        // Ignore stop errors
      }
    }
    cleanupRecorderResources();
    setIsRecording(false);
    setRecordElapsedSec(0);
  }, [cleanupRecorderResources]);

  useEffect(() => {
    return () => {
      cancelVoiceRecording();
    };
  }, [cancelVoiceRecording]);

  const toggleSound = () => {
    unlockChatAudio();
    const next = !soundMuted;
    setSoundMuted(next);
    setChatSoundMuted(next);
  };

  const loadInbox = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setLoadingInbox(true);
      try {
        const data = await bffFetch<{ items: ChatConversationItem[] }>(
          "chat/conversations?limit=40"
        );
        const items = data.items || [];
        let hasNewOtherUnread = false;
        const nextMap = new Map<string, number>();
        for (const c of items) {
          const prevUnread = prevUnreadMapRef.current.get(c.id) ?? 0;
          nextMap.set(c.id, c.unread_count);
          if (
            inboxInitializedRef.current &&
            c.id !== activeIdRef.current &&
            c.unread_count > prevUnread
          ) {
            hasNewOtherUnread = true;
          }
        }
        prevUnreadMapRef.current = nextMap;
        inboxInitializedRef.current = true;
        setConversations(items);
        if (hasNewOtherUnread) {
          playIncomingMessageSound();
          dispatchChatUnreadRefresh();
        }
      } catch (err) {
        if (showSpinner) {
          setError(localizeApiError(err, lang, "Could not load conversations."));
        }
      } finally {
        if (showSpinner) setLoadingInbox(false);
      }
    },
    [lang]
  );

  const markConversationRead = useCallback(async (convId: string) => {
    try {
      await bffFetch(`chat/conversations/${convId}/read`, {
        method: "POST",
        body: "{}",
      });
      prevUnreadMapRef.current.set(convId, 0);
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
      cancelVoiceRecording();
      setLoadingThread(true);
      setError(null);
      setNotice(null);
      setReportOpen(false);
      setEmojiPickerOpen(false);
      setReactingMsgId(null);
      lastReactionSyncRef.current = null;
      lastActivityRef.current = Date.now();
      try {
        const res = await bffFetch<ChatMessagesResponse>(
          `chat/conversations/${convId}/messages?limit=40`
        );
        setActiveConv(res.conversation);
        setMessages(res.items || []);
        setHasMoreOlder(Boolean(res.has_more));
        lastReactionSyncRef.current = res.server_time || null;
        setConversations((prev) => {
          const exists = prev.some((c) => c.id === res.conversation.id);
          if (!exists) return [res.conversation, ...prev];
          return prev.map((c) =>
            c.id === res.conversation.id
              ? { ...res.conversation, unread_count: 0 }
              : c
          );
        });
        if (res.conversation.unread_count > 0) {
          void markConversationRead(convId);
        }
        window.setTimeout(() => scrollMessagesToBottom(true), 40);
      } catch (err) {
        setError(localizeApiError(err, lang, "Could not load conversation."));
        setActiveConv(null);
        setMessages([]);
      } finally {
        setLoadingThread(false);
      }
    },
    [cancelVoiceRecording, lang, markConversationRead, scrollMessagesToBottom]
  );

  useEffect(() => {
    void loadInbox(true);
  }, [loadInbox]);

  // Background inbox refresh so new threads/unread messages update automatically
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadInbox(false);
      }
    }, INBOX_SYNC_MS);
    return () => window.clearInterval(id);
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
      const params = new URLSearchParams({ limit: "40" });
      if (afterId) {
        params.set("after_id", afterId);
        if (lastReactionSyncRef.current) {
          params.set("reactions_since", lastReactionSyncRef.current);
        }
      }
      const query = `?${params.toString()}`;
      try {
        const res = await bffFetch<ChatMessagesResponse>(
          `chat/conversations/${activeId}/messages${query}`
        );
        if (cancelled) return;
        setActiveConv(res.conversation);
        if (res.server_time) {
          lastReactionSyncRef.current = res.server_time;
        }
        const reactionUpdates = res.reaction_updates || [];
        if (reactionUpdates.length > 0) {
          const updateMap = new Map(
            reactionUpdates.map((u) => [u.message_id, u.reactions])
          );
          setMessages((prev) =>
            prev.map((m) => {
              const updated = updateMap.get(m.id);
              return updated !== undefined ? { ...m, reactions: updated } : m;
            })
          );
        }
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
            const preview =
              newest.message_type === "audio"
                ? newest.media_duration_sec
                  ? `__voice__:${newest.media_duration_sec}`
                  : "__voice__"
                : newest.body.slice(0, 200);
            setConversations((prev) =>
              prev.map((c) =>
                c.id === activeId
                  ? {
                      ...res.conversation,
                      last_message_preview: preview,
                      last_message_at: newest.created_at,
                      unread_count: 0,
                    }
                  : c
              )
            );
            if (hasCounterpartyMsg) {
              playIncomingMessageSound();
              void markConversationRead(activeId);
            }
            window.setTimeout(() => scrollMessagesToBottom(false), 60);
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
  }, [activeId, currentUser.id, markConversationRead, scrollMessagesToBottom]);

  function selectConversation(convId: string) {
    unlockChatAudio();
    setActiveId(convId);
    router.replace(`/messages?c=${encodeURIComponent(convId)}`, { scroll: false });
  }

  function backToInbox() {
    cancelVoiceRecording();
    setEmojiPickerOpen(false);
    setReactingMsgId(null);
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

  function pushSentMessageToState(msg: ChatMessageItem, preview: string) {
    setMessages((prev) =>
      prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
    );
    setConversations((prev) => {
      const updated = prev.map((c) =>
        c.id === msg.conversation_id
          ? {
              ...c,
              last_message_preview: preview,
              last_message_at: msg.created_at,
              unread_count: 0,
            }
          : c
      );
      const idx = updated.findIndex((c) => c.id === msg.conversation_id);
      if (idx > 0) {
        const [item] = updated.splice(idx, 1);
        updated.unshift(item);
      }
      return updated;
    });
    playSentMessageSound();
    window.setTimeout(() => scrollMessagesToBottom(false), 50);
  }

  async function sendText(textToSend: string, clearDraft = false) {
    unlockChatAudio();
    const trimmed = textToSend.trim();
    if (!activeId || !trimmed || sending || uploadingVoice) return;
    setEmojiPickerOpen(false);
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
      pushSentMessageToState(msg, msg.body.slice(0, 200));
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not send message."));
    } finally {
      setSending(false);
    }
  }

  async function uploadVoiceBlob(blob: Blob, durationSec: number, convId: string) {
    setUploadingVoice(true);
    setError(null);
    lastActivityRef.current = Date.now();
    try {
      const ext = extFromMime(blob.type);
      const formData = new FormData();
      formData.append("file", blob, `voice.${ext}`);
      const msg = await bffFetch<ChatMessageItem>(
        `chat/conversations/${convId}/audio?duration_sec=${encodeURIComponent(String(durationSec))}`,
        {
          method: "POST",
          body: formData,
        }
      );
      const preview = durationSec > 0 ? `__voice__:${durationSec}` : "__voice__";
      pushSentMessageToState(msg, preview);
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not send voice message."));
    } finally {
      setUploadingVoice(false);
    }
  }

  const handleInsertEmoji = useCallback(
    (emoji: string) => {
      const el = textareaRef.current;
      const start = el?.selectionStart ?? draft.length;
      const end = el?.selectionEnd ?? start;
      const next = draft.slice(0, start) + emoji + draft.slice(end);
      if (next.length > 2000) return;
      setDraft(next);
      window.requestAnimationFrame(() => {
        const target = textareaRef.current;
        if (!target) return;
        const pos = start + emoji.length;
        target.focus();
        try {
          target.setSelectionRange(pos, pos);
        } catch {
          // Ignore selection errors in restricted WebViews
        }
      });
    },
    [draft]
  );

  async function handleToggleReaction(messageId: string, emoji: string) {
    if (!canSend) return;
    unlockChatAudio();
    setReactingMsgId(null);
    setError(null);
    lastActivityRef.current = Date.now();

    const prevReactions =
      messages.find((m) => m.id === messageId)?.reactions ?? [];
    const optimistic = computeOptimisticReactions(prevReactions, emoji);
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, reactions: optimistic } : m
      )
    );

    try {
      const res = await bffFetch<ChatReactResponse>(
        `chat/messages/${messageId}/react`,
        {
          method: "POST",
          body: JSON.stringify({ emoji }),
        }
      );
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, reactions: res.reactions } : m
        )
      );
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, reactions: prevReactions } : m
        )
      );
      setError(localizeApiError(err, lang, "Could not react to message."));
    }
  }

  async function startVoiceRecording() {
    unlockChatAudio();
    if (!activeId || isRecording || uploadingVoice || sending) return;
    setEmojiPickerOpen(false);
    if (
      typeof MediaRecorder === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setError(t.chat.voiceUnsupported);
      return;
    }

    setError(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError(t.chat.micPermissionDenied);
      return;
    }

    const convId = activeId;
    const { mimeType } = pickRecorderMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(stream, {
            mimeType,
            audioBitsPerSecond: 32000,
          })
        : new MediaRecorder(stream);
    } catch {
      try {
        recorder = new MediaRecorder(stream);
      } catch {
        stream.getTracks().forEach((tr) => tr.stop());
        setError(t.chat.voiceUnsupported);
        return;
      }
    }

    discardRecordingRef.current = false;
    audioChunksRef.current = [];
    mediaStreamRef.current = stream;
    mediaRecorderRef.current = recorder;
    recordStartedAtRef.current = Date.now();
    setRecordElapsedSec(0);
    setIsRecording(true);

    recorder.ondataavailable = (ev: BlobEvent) => {
      if (ev.data && ev.data.size > 0) {
        audioChunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = () => {
      const elapsedSec = Math.min(
        MAX_VOICE_SEC,
        Math.round((Date.now() - recordStartedAtRef.current) / 1000)
      );
      const chunks = [...audioChunksRef.current];
      const finalMime = recorder.mimeType || mimeType || "audio/webm";
      const discarded = discardRecordingRef.current;

      cleanupRecorderResources();
      setIsRecording(false);
      setRecordElapsedSec(0);

      if (discarded) return;
      if (elapsedSec < 1 || chunks.length === 0) {
        setError(t.chat.voiceTooShort);
        return;
      }
      const blob = new Blob(chunks, { type: finalMime });
      void uploadVoiceBlob(blob, elapsedSec, convId);
    };

    recorder.start();
    recordTimerRef.current = window.setInterval(() => {
      const sec = Math.floor((Date.now() - recordStartedAtRef.current) / 1000);
      setRecordElapsedSec(Math.min(MAX_VOICE_SEC, sec));
      if (sec >= MAX_VOICE_SEC) {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
          try {
            mediaRecorderRef.current.stop();
          } catch {
            // Ignore
          }
        }
      }
    }, 250);
  }

  function stopAndSendVoiceRecording() {
    discardRecordingRef.current = false;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
      } catch {
        cleanupRecorderResources();
        setIsRecording(false);
        setRecordElapsedSec(0);
      }
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await sendText(draft, true);
  }

  async function executeToggleBlock(isCurrentlyBlocked: boolean) {
    if (!activeConv || busyAction) return;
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

  function handleToggleBlock() {
    if (!activeConv || busyAction) return;
    if (activeConv.status === "blocked") {
      void executeToggleBlock(true);
      return;
    }
    setBlockConfirmOpen(true);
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

  const quickReplies =
    activeConv?.role === "seller"
      ? t.chat.sellerQuickReplies
      : t.chat.buyerQuickReplies;

  const counterpartyProfileHref = activeConv?.counterparty.is_active
    ? `/u/${encodeURIComponent(activeConv.counterparty.username || activeConv.counterparty.id)}`
    : null;

  return (
    <div className="space-y-3" onPointerDown={unlockChatAudio}>
      <div
        className={cn(
          "items-center justify-between gap-3",
          activeId ? "hidden md:flex" : "flex"
        )}
      >
        <h1 className="flex items-center gap-2 text-lg sm:text-xl font-bold text-foreground">
          <MessageCircle
            className="h-5 w-5 text-primary"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>{t.chat.pageTitle}</span>
        </h1>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={toggleSound}
          aria-label={soundMuted ? t.chat.unmuteSound : t.chat.muteSound}
          className="text-muted-foreground"
        >
          {soundMuted ? (
            <VolumeX className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Volume2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span className="hidden sm:inline">
            {soundMuted ? t.chat.unmuteSound : t.chat.muteSound}
          </span>
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[310px_1fr] lg:grid-cols-[340px_1fr] gap-3 sm:gap-4">
        {/* Inbox list */}
        <aside
          aria-label={t.chat.pageTitle}
          className={cn(
            "rounded-card border border-border bg-card shadow-card overflow-hidden flex flex-col h-[calc(100dvh-210px)] md:h-[calc(100dvh-165px)] min-h-[380px] max-h-[760px]",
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
                      "flex w-full items-start gap-3 p-3 text-left transition-colors min-h-[74px]",
                      isSelected
                        ? "bg-chip-bg/75"
                        : "hover:bg-muted/60"
                    )}
                  >
                    {/* Dual avatar: Listing square thumbnail + overlapping user avatar */}
                    <div className="relative h-12 w-12 shrink-0">
                      <div className="relative h-12 w-12 overflow-hidden rounded-btn border border-border bg-muted">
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
                            <MessageCircle
                              className="h-5 w-5"
                              strokeWidth={1.5}
                              aria-hidden="true"
                            />
                          </div>
                        )}
                      </div>
                      <ChatAvatar
                        name={conv.counterparty.display_name}
                        avatarUrl={conv.counterparty.avatar_url}
                        size="xs"
                        className="absolute -bottom-1 -right-1 ring-2 ring-card"
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5 pl-0.5">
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
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 flex-1 truncate">
                          {renderInboxPreview(conv.last_message_preview, t)}
                        </div>
                        {conv.unread_count > 0 && (
                          <span className="inline-flex min-w-[20px] h-5 shrink-0 items-center justify-center rounded-full bg-destructive px-1.5 text-[11px] font-bold text-destructive-foreground tabular-nums">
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
            "rounded-card border border-border bg-card shadow-card overflow-hidden flex flex-col h-[calc(100dvh-160px)] md:h-[calc(100dvh-165px)] min-h-[380px] max-h-[760px]",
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
              {/* Thread header: counterparty profile + actions */}
              <div className="border-b border-border bg-card shrink-0">
                <div className="flex items-center justify-between gap-2 px-2.5 py-2 sm:px-4">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={backToInbox}
                      aria-label={t.chat.backToInbox}
                      className="inline-flex md:hidden min-h-[44px] min-w-[44px] items-center justify-center rounded-btn text-foreground hover:bg-muted shrink-0"
                    >
                      <ArrowLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    </button>

                    {counterpartyProfileHref ? (
                      <Link
                        href={counterpartyProfileHref}
                        className="flex items-center gap-2.5 min-w-0 flex-1 group"
                      >
                        <ChatAvatar
                          name={activeConv.counterparty.display_name}
                          avatarUrl={activeConv.counterparty.avatar_url}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-foreground truncate group-hover:text-primary transition-colors">
                              {activeConv.counterparty.display_name}
                            </span>
                            {activeConv.counterparty.is_verified_contact && (
                              <BadgeCheck
                                className="h-4 w-4 shrink-0 text-verified"
                                strokeWidth={2}
                                aria-hidden="true"
                              />
                            )}
                            <Badge variant="default" className="text-[11px] py-0 px-1.5">
                              {activeConv.role === "buyer"
                                ? t.chat.roleSeller
                                : t.chat.roleBuyer}
                            </Badge>
                            {activeConv.status === "blocked" && (
                              <Badge variant="destructive" className="text-[11px] py-0 px-1.5">
                                Blocked
                              </Badge>
                            )}
                          </div>
                        </div>
                      </Link>
                    ) : (
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <ChatAvatar
                          name={activeConv.counterparty.display_name}
                          avatarUrl={activeConv.counterparty.avatar_url}
                          size="md"
                        />
                        <span className="text-sm font-bold text-muted-foreground truncate">
                          {activeConv.counterparty.display_name}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={toggleSound}
                      aria-label={soundMuted ? t.chat.unmuteSound : t.chat.muteSound}
                      className="md:hidden min-w-[44px] px-2 text-muted-foreground"
                    >
                      {soundMuted ? (
                        <VolumeX className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <Volume2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      )}
                    </Button>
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
                        className="px-2 sm:px-3"
                      >
                        <Ban className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        <span className="hidden lg:inline">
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
                      className="px-2 sm:px-3 text-destructive hover:bg-destructive/10"
                    >
                      <Flag className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      <span className="hidden lg:inline">{t.chat.reportChat}</span>
                    </Button>
                  </div>
                </div>

                {/* Compact listing context bar */}
                <div className="flex items-center gap-2.5 border-t border-border/60 bg-muted/30 px-3 py-1.5 sm:px-4">
                  <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded border border-border bg-muted">
                    {activeConv.listing.thumb_url ? (
                      <Image
                        src={activeConv.listing.thumb_url}
                        alt={activeConv.listing.title || t.chat.deletedListing}
                        fill
                        sizes="32px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 items-center gap-2 text-xs">
                    {activeConv.listing.canonical_path ? (
                      <Link
                        href={activeConv.listing.canonical_path}
                        className="truncate font-semibold text-primary hover:underline"
                      >
                        {activeConv.listing.title}
                      </Link>
                    ) : (
                      <span className="truncate font-medium text-muted-foreground">
                        {activeConv.listing.title || t.chat.deletedListing}
                      </span>
                    )}
                    {activeConv.listing.price && (
                      <span className="shrink-0 font-bold text-price tabular-nums">
                        {activeConv.listing.price}
                      </span>
                    )}
                    {!activeConv.listing.is_available && (
                      <Badge variant="outline" className="shrink-0 text-[11px] py-0 px-1.5">
                        {t.chat.listingUnavailable}
                      </Badge>
                    )}
                  </div>
                  {activeConv.role === "buyer" &&
                    activeConv.counterparty.is_active &&
                    messages.some((m) => m.sender_id === currentUser.id) &&
                    messages.some((m) => m.sender_id !== currentUser.id) && (
                      <Link
                        href={`/u/${encodeURIComponent(
                          activeConv.counterparty.username || activeConv.counterparty.id
                        )}#reviews`}
                        className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-chip border gold-badge-surface px-2.5 py-0.5 text-xs font-bold hover:opacity-85 transition-opacity"
                      >
                        <Star className="h-3 w-3 star-filled" strokeWidth={2} aria-hidden="true" />
                        <span>{t.trust.rateSeller}</span>
                      </Link>
                    )}
                </div>
              </div>

              {/* Pinned safety notice */}
              <div className="flex items-center gap-2 border-b border-warning-border/40 bg-warning-bg px-3 py-1.5 sm:px-4 text-xs font-medium text-warning-fg shrink-0">
                <ShieldAlert className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                <span className="khmer-safe truncate sm:whitespace-normal">
                  {t.chat.safetyBar}
                </span>
              </div>

              {/* Inline report form */}
              {reportOpen && (
                <form
                  onSubmit={handleReportSubmit}
                  noValidate
                  className="border-b border-border bg-muted/40 p-3 space-y-2.5 shrink-0"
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
                      <Label htmlFor="chat-report-reason" required>{t.report.reasonLabel}</Label>
                      <CustomSelect
                        id="chat-report-reason"
                        value={reportReason}
                        onValueChange={setReportReason}
                        required
                        options={[
                          { value: "scam", label: t.report.reasons.scam },
                          { value: "prohibited_item", label: t.report.reasons.prohibited_item },
                          { value: "duplicate_spam", label: t.report.reasons.duplicate_spam },
                          { value: "fake_price", label: t.report.reasons.fake_price },
                          { value: "other", label: t.report.reasons.other },
                        ]}
                      />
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

              {/* Messages scroll area (self-contained scroll, never jumps window) */}
              <div
                ref={messagesContainerRef}
                className="flex-1 overflow-y-auto px-3 py-3 sm:px-4 bg-muted/20"
              >
                {hasMoreOlder && (
                  <div className="mb-3 flex justify-center">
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
                  <p className="py-10 text-center text-sm text-muted-foreground khmer-safe">
                    {t.chat.noMessagesYet}
                  </p>
                ) : (
                  messages.map((msg, idx) => {
                    const isMine = msg.sender_id === currentUser.id;
                    const prevMsg = idx > 0 ? messages[idx - 1] : null;
                    const nextMsg = idx < messages.length - 1 ? messages[idx + 1] : null;

                    const currTs = new Date(msg.created_at).getTime();
                    const prevTs = prevMsg ? new Date(prevMsg.created_at).getTime() : 0;
                    const nextTs = nextMsg ? new Date(nextMsg.created_at).getTime() : 0;

                    const isGroupStart =
                      !prevMsg ||
                      prevMsg.sender_id !== msg.sender_id ||
                      currTs - prevTs > GROUP_WINDOW_MS;
                    const isGroupEnd =
                      !nextMsg ||
                      nextMsg.sender_id !== msg.sender_id ||
                      nextTs - currTs > GROUP_WINDOW_MS;
                    const isJumbo =
                      msg.message_type === "text" && isJumboEmojiMessage(msg.body);
                    const msgReactions = msg.reactions ?? [];
                    const isReactOpen = reactingMsgId === msg.id;

                    return (
                      <div
                        key={msg.id}
                        className={cn(
                          "group flex flex-col",
                          isMine ? "items-end" : "items-start",
                          idx === 0 ? "" : isGroupStart ? "mt-3" : "mt-1"
                        )}
                      >
                        <div
                          className={cn(
                            "relative flex items-end gap-1.5 max-w-[88%] sm:max-w-[78%]",
                            isMine ? "justify-end" : "justify-start"
                          )}
                        >
                          {!isMine &&
                            (isGroupEnd ? (
                              <ChatAvatar
                                name={activeConv.counterparty.display_name}
                                avatarUrl={activeConv.counterparty.avatar_url}
                                size="sm"
                              />
                            ) : (
                              <span className="w-7 shrink-0" aria-hidden="true" />
                            ))}

                          {canSend && msg.message_type !== "system" && isMine && (
                            <button
                              type="button"
                              data-reaction-popover="true"
                              onClick={() =>
                                setReactingMsgId((curr) =>
                                  curr === msg.id ? null : msg.id
                                )
                              }
                              aria-label={t.chat.reactToMessage}
                              aria-expanded={isReactOpen}
                              className={cn(
                                "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-opacity hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                isReactOpen
                                  ? "opacity-100 bg-chip-bg text-primary"
                                  : "opacity-60 md:opacity-0 md:group-hover:opacity-100"
                              )}
                            >
                              <SmilePlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                            </button>
                          )}

                          <div className="relative min-w-0">
                            {isReactOpen && (
                              <div
                                data-reaction-popover="true"
                                role="toolbar"
                                aria-label={t.chat.reactToMessage}
                                className={cn(
                                  "absolute bottom-full z-20 mb-1.5 flex items-center gap-0.5 rounded-full border border-border bg-card px-1.5 py-1 shadow-lg",
                                  isMine ? "right-0" : "left-0"
                                )}
                              >
                                {REACTION_EMOJIS.map((emoji) => {
                                  const reactedByMe = msgReactions.some(
                                    (r) => r.emoji === emoji && r.reacted_by_me
                                  );
                                  return (
                                    <button
                                      key={emoji}
                                      type="button"
                                      onClick={() =>
                                        void handleToggleReaction(msg.id, emoji)
                                      }
                                      aria-label={emoji}
                                      className={cn(
                                        "flex h-9 w-9 items-center justify-center rounded-full text-lg leading-none transition-transform hover:scale-110 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                        reactedByMe && "bg-chip-bg ring-1 ring-primary"
                                      )}
                                    >
                                      {emoji}
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            <div
                              className={cn(
                                isJumbo
                                  ? "bg-transparent px-1 py-0.5 text-[36px] leading-[1.2] select-text"
                                  : cn(
                                      "rounded-card px-3.5 py-2 text-[15px] leading-[1.65] whitespace-pre-wrap break-words shadow-sm",
                                      isMine
                                        ? cn(
                                            "bg-primary text-primary-foreground",
                                            isGroupEnd && "rounded-br-sm"
                                          )
                                        : cn(
                                            "border border-border bg-card text-foreground",
                                            isGroupEnd && "rounded-bl-sm"
                                          )
                                    )
                              )}
                            >
                              {msg.message_type === "audio" && msg.media_url ? (
                                <VoiceMessageBubble
                                  messageId={msg.id}
                                  mediaUrl={msg.media_url}
                                  durationSec={msg.media_duration_sec}
                                  isMine={isMine}
                                  playLabel={t.chat.voicePlay}
                                  pauseLabel={t.chat.voicePause}
                                />
                              ) : (
                                msg.body
                              )}
                            </div>
                          </div>

                          {canSend && msg.message_type !== "system" && !isMine && (
                            <button
                              type="button"
                              data-reaction-popover="true"
                              onClick={() =>
                                setReactingMsgId((curr) =>
                                  curr === msg.id ? null : msg.id
                                )
                              }
                              aria-label={t.chat.reactToMessage}
                              aria-expanded={isReactOpen}
                              className={cn(
                                "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-opacity hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                isReactOpen
                                  ? "opacity-100 bg-chip-bg text-primary"
                                  : "opacity-60 md:opacity-0 md:group-hover:opacity-100"
                              )}
                            >
                              <SmilePlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                            </button>
                          )}
                        </div>

                        {msgReactions.length > 0 && (
                          <div
                            className={cn(
                              "mt-1 flex flex-wrap items-center gap-1",
                              isMine ? "justify-end pr-1" : "pl-9"
                            )}
                          >
                            {msgReactions.map((r) => (
                              <button
                                key={r.emoji}
                                type="button"
                                disabled={!canSend}
                                onClick={() =>
                                  void handleToggleReaction(msg.id, r.emoji)
                                }
                                aria-label={`${r.emoji} ${r.count}`}
                                aria-pressed={r.reacted_by_me}
                                className={cn(
                                  "inline-flex min-h-[26px] items-center gap-1 rounded-full border px-2 py-0.5 text-sm leading-none transition-colors disabled:opacity-60",
                                  r.reacted_by_me
                                    ? "border-primary/50 bg-chip-bg text-primary font-semibold"
                                    : "border-border bg-card text-foreground hover:bg-muted"
                                )}
                              >
                                <span>{r.emoji}</span>
                                {r.count > 1 && (
                                  <span className="text-xs tabular-nums">
                                    {r.count}
                                  </span>
                                )}
                              </button>
                            ))}
                          </div>
                        )}

                        {isGroupEnd && (
                          <span
                            className={cn(
                              "mt-1 text-xs text-muted-foreground",
                              isMine ? "pr-1" : "pl-9"
                            )}
                          >
                            {isMine ? t.chat.you : msg.sender_name} •{" "}
                            {formatRelativeDate(msg.created_at, lang)}
                          </span>
                        )}
                      </div>
                    );
                  })
                )}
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
              <div className="border-t border-border bg-card px-3 py-2.5 sm:px-4 space-y-2 shrink-0">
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
                ) : isRecording ? (
                  <div className="flex items-center justify-between gap-2 rounded-btn border border-destructive/40 bg-destructive-soft px-3 py-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full bg-destructive animate-pulse"
                        aria-hidden="true"
                      />
                      <span className="truncate text-sm font-semibold text-destructive-soft-fg">
                        {t.chat.recording}
                      </span>
                      <span className="shrink-0 text-sm font-bold text-destructive-soft-fg tabular-nums">
                        {formatTimer(recordElapsedSec)} / {formatTimer(MAX_VOICE_SEC)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={cancelVoiceRecording}
                        aria-label={t.chat.cancelRecording}
                        className="text-destructive-soft-fg hover:bg-destructive/15"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        <span className="hidden sm:inline">{t.chat.cancelRecording}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="cta"
                        size="sm"
                        onClick={stopAndSendVoiceRecording}
                        aria-label={t.chat.sendVoice}
                      >
                        <Send className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        <span>{t.chat.sendVoice}</span>
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Role-aware single-row scrollable quick replies */}
                    <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {quickReplies.map((qr) => (
                        <button
                          key={qr}
                          type="button"
                          disabled={sending || uploadingVoice}
                          onClick={() => void sendText(qr)}
                          className="inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center rounded-chip border border-border bg-chip-bg px-3 py-1 text-xs font-semibold text-chip-fg hover:opacity-85 transition-opacity disabled:opacity-50"
                        >
                          {qr}
                        </button>
                      ))}
                    </div>

                    <div className="relative">
                      <ChatEmojiPicker
                        open={emojiPickerOpen}
                        onClose={() => setEmojiPickerOpen(false)}
                        onSelect={handleInsertEmoji}
                        anchorRef={emojiButtonRef}
                      />
                      <form onSubmit={handleSubmit} noValidate className="flex items-end gap-2">
                        <Button
                          ref={emojiButtonRef}
                          type="button"
                          variant="outline"
                          disabled={sending || uploadingVoice || !canSend}
                          onClick={() => setEmojiPickerOpen((prev) => !prev)}
                          aria-label={t.chat.emojiButton}
                          aria-expanded={emojiPickerOpen}
                          className={cn(
                            "min-h-[44px] min-w-[44px] px-3 shrink-0",
                            emojiPickerOpen && "bg-chip-bg border-primary/50"
                          )}
                        >
                          <Smile className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
                        </Button>

                        <Textarea
                          ref={textareaRef}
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
                          disabled={uploadingVoice}
                          className="min-h-[44px] max-h-[110px] flex-1 resize-none py-2.5"
                        />

                        {canRecordVoice && (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={sending || uploadingVoice || !canSend}
                            onClick={() => void startVoiceRecording()}
                            aria-label={t.chat.recordVoice}
                            className="min-h-[44px] min-w-[44px] px-3 shrink-0"
                          >
                            {uploadingVoice ? (
                              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                            ) : (
                              <Mic className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
                            )}
                          </Button>
                        )}

                        <Button
                          type="submit"
                          variant="cta"
                          disabled={sending || uploadingVoice || !canSend || !draft.trim()}
                          aria-label={t.chat.send}
                          className="min-h-[44px] shrink-0"
                        >
                          {sending ? (
                            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                          ) : (
                            <Send className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                          )}
                          <span className="hidden sm:inline">{t.chat.send}</span>
                        </Button>
                      </form>
                    </div>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <p className="text-sm text-destructive khmer-safe">
                {error || t.chat.inboxEmpty}
              </p>
              <Button variant="outline" size="sm" onClick={backToInbox}>
                {t.chat.backToInbox}
              </Button>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={blockConfirmOpen}
        onOpenChange={(open) => {
          if (!open && !busyAction) setBlockConfirmOpen(false);
        }}
        title={t.confirm.blockChatTitle}
        description={t.chat.confirmBlock}
        variant="destructive"
        confirmLabel={t.chat.blockUser}
        cancelLabel={t.confirm.cancel}
        loading={busyAction}
        onConfirm={async () => {
          await executeToggleBlock(false);
          setBlockConfirmOpen(false);
        }}
      />
    </div>
  );
}
