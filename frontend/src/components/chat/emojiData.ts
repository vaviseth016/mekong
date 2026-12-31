export const REACTION_EMOJIS = ["❤️", "👍", "😂", "😮", "🙏"] as const;

export type EmojiCategoryId = "recent" | "faces" | "gestures" | "commerce" | "symbols";

export interface EmojiCategory {
  id: Exclude<EmojiCategoryId, "recent">;
  emojis: readonly string[];
}

// Curated non-ZWJ emojis (zero U+200D) for 100% cross-device rendering
// and compatibility with backend normalize_khmer_text() ZWJ stripping.
export const EMOJI_CATEGORIES: readonly EmojiCategory[] = [
  {
    id: "faces",
    emojis: [
      "😀", "😄", "😁", "😆", "😅", "😂", "🤣", "😊",
      "😍", "🥰", "😘", "😋", "😎", "🤔", "😮", "😯",
      "😢", "😭", "😤", "😳", "🥺", "😌", "😴", "🥳",
    ],
  },
  {
    id: "gestures",
    emojis: [
      "🙏", "👍", "👎", "👌", "🤝", "👏", "🙌", "👋",
      "✌️", "🤞", "💪", "🫶", "☝️", "👉", "👈", "👆",
      "👇", "🫡", "🤗", "🤩",
    ],
  },
  {
    id: "commerce",
    emojis: [
      "💰", "💵", "💸", "💳", "🏷️", "🛒", "🛍️", "📦",
      "🚚", "📍", "🏠", "🏢", "🚗", "🏍️", "🚲", "📱",
      "💻", "⌚", "📷", "🎧", "🛋️", "👕", "👟", "🎁",
    ],
  },
  {
    id: "symbols",
    emojis: [
      "❤️", "💚", "💛", "💙", "🤍", "🔥", "✨", "🎉",
      "💯", "✅", "❌", "❓", "❗", "⭐", "🌟", "⚡",
      "🕒", "📅", "📞", "🔔",
    ],
  },
] as const;

const RECENT_STORAGE_KEY = "mekong_chat_recent_emojis_v1";
const MAX_RECENT = 16;

export function loadRecentEmojis(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string" && item.length > 0)
      .slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

export function saveRecentEmoji(emoji: string): string[] {
  const next = [emoji, ...loadRecentEmojis().filter((e) => e !== emoji)].slice(
    0,
    MAX_RECENT
  );
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota/private-mode errors inside WebViews
    }
  }
  return next;
}

const SINGLE_EMOJI_RE = /^(?:\p{Extended_Pictographic}\uFE0F?)$/u;

function splitGraphemes(text: string): string[] {
  if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(segmenter.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

export function isJumboEmojiMessage(body: string): boolean {
  const compact = (body || "").replace(/\s+/g, "");
  if (!compact) return false;
  const clusters = splitGraphemes(compact);
  if (clusters.length < 1 || clusters.length > 3) return false;
  return clusters.every((cluster) => SINGLE_EMOJI_RE.test(cluster));
}
