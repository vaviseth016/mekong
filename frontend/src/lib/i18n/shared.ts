import km from "@/messages/km.json";
import en from "@/messages/en.json";

export type Lang = "km" | "en";
export type Messages = typeof km;

export const LANG_COOKIE = "mekong_lang";

export function normalizeLang(value: string | undefined | null): Lang {
  return value === "en" ? "en" : "km";
}

export function getMessages(lang: Lang): Messages {
  return lang === "en" ? (en as Messages) : km;
}
