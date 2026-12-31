"use client";

import { useEffect, useRef, useState } from "react";
import { Clock, Heart, ShoppingBag, Smile, ThumbsUp } from "lucide-react";
import {
  EMOJI_CATEGORIES,
  loadRecentEmojis,
  saveRecentEmoji,
  type EmojiCategoryId,
} from "@/components/chat/emojiData";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

interface ChatEmojiPickerProps {
  open: boolean;
  onClose: () => void;
  onSelect: (emoji: string) => void;
  anchorRef: React.RefObject<HTMLElement | null>;
}

const TAB_ITEMS: ReadonlyArray<{
  id: EmojiCategoryId;
  Icon: typeof Clock;
}> = [
  { id: "recent", Icon: Clock },
  { id: "faces", Icon: Smile },
  { id: "gestures", Icon: ThumbsUp },
  { id: "commerce", Icon: ShoppingBag },
  { id: "symbols", Icon: Heart },
];

export function ChatEmojiPicker({
  open,
  onClose,
  onSelect,
  anchorRef,
}: ChatEmojiPickerProps) {
  const { t } = useI18n();
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const [activeTab, setActiveTab] = useState<EmojiCategoryId>("faces");
  const [recentEmojis, setRecentEmojis] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setRecentEmojis(loadRecentEmojis());
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        onClose();
      }
    };

    const handlePointerDown = (ev: PointerEvent) => {
      const target = ev.target as Node | null;
      if (!target) return;
      if (pickerRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onClose();
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open, onClose, anchorRef]);

  if (!open) return null;

  const tabLabel = (id: EmojiCategoryId): string => {
    switch (id) {
      case "recent":
        return t.chat.emojiCatRecent;
      case "faces":
        return t.chat.emojiCatFaces;
      case "gestures":
        return t.chat.emojiCatGestures;
      case "commerce":
        return t.chat.emojiCatCommerce;
      case "symbols":
        return t.chat.emojiCatSymbols;
    }
  };

  const activeEmojis: readonly string[] =
    activeTab === "recent"
      ? recentEmojis
      : EMOJI_CATEGORIES.find((c) => c.id === activeTab)?.emojis ?? [];

  const handlePick = (emoji: string) => {
    setRecentEmojis(saveRecentEmoji(emoji));
    onSelect(emoji);
  };

  return (
    <div
      ref={pickerRef}
      role="dialog"
      aria-label={t.chat.emojiPickerLabel}
      className="absolute bottom-full left-0 z-30 mb-2 w-[312px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-card border border-border bg-card shadow-lg"
    >
      {/* Category tabs — Lucide SVG icons only */}
      <div
        role="tablist"
        aria-label={t.chat.emojiPickerLabel}
        className="flex items-center border-b border-border bg-muted/40"
      >
        {TAB_ITEMS.map(({ id, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={tabLabel(id)}
              title={tabLabel(id)}
              onClick={() => setActiveTab(id)}
              className={cn(
                "flex min-h-[40px] flex-1 items-center justify-center border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                isActive
                  ? "border-primary bg-chip-bg text-primary"
                  : "border-transparent text-muted-foreground hover:bg-muted/70 hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          );
        })}
      </div>

      {/* Category label */}
      <div className="px-3 pt-2 pb-1 text-[11px] font-semibold text-muted-foreground">
        {tabLabel(activeTab)}
      </div>

      {/* Emoji grid */}
      <div className="max-h-[212px] overflow-y-auto px-2 pb-2">
        {activeEmojis.length === 0 ? (
          <p className="px-2 py-8 text-center text-xs text-muted-foreground khmer-safe">
            {t.chat.emojiRecentEmpty}
          </p>
        ) : (
          <div className="grid grid-cols-8 gap-0.5">
            {activeEmojis.map((emoji) => (
              <button
                key={`${activeTab}-${emoji}`}
                type="button"
                onClick={() => handlePick(emoji)}
                aria-label={emoji}
                className="flex h-9 w-full items-center justify-center rounded-btn text-xl leading-none transition-transform hover:scale-110 hover:bg-chip-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
