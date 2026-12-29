"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { getMessages, LANG_COOKIE, type Lang, type Messages } from "./shared";

interface LanguageContextValue {
  lang: Lang;
  t: Messages;
  setLang: (next: Lang) => void;
  toggleLang: () => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({
  initialLang,
  children,
}: {
  initialLang: Lang;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [lang, setLangState] = useState<Lang>(initialLang);

  const setLang = useCallback(
    (next: Lang) => {
      setLangState(next);
      if (typeof document !== "undefined") {
        document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; SameSite=Lax`;
        document.documentElement.lang = next;
      }
      router.refresh();
    },
    [router]
  );

  const toggleLang = useCallback(() => {
    setLang(lang === "km" ? "en" : "km");
  }, [lang, setLang]);

  const value = useMemo<LanguageContextValue>(
    () => ({ lang, t: getMessages(lang), setLang, toggleLang }),
    [lang, setLang, toggleLang]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useI18n(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      lang: "km",
      t: getMessages("km"),
      setLang: () => {},
      toggleLang: () => {},
    };
  }
  return ctx;
}
