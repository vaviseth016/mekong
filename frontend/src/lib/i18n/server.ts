import { cookies } from "next/headers";
import { LANG_COOKIE, normalizeLang, type Lang, type Messages, getMessages } from "./shared";

export async function getServerLang(): Promise<Lang> {
  const store = await cookies();
  return normalizeLang(store.get(LANG_COOKIE)?.value);
}

export async function getServerI18n(): Promise<{ lang: Lang; t: Messages }> {
  const lang = await getServerLang();
  return { lang, t: getMessages(lang) };
}
