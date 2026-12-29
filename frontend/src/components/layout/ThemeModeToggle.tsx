"use client";

import { useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useI18n } from "@/lib/i18n/LanguageProvider";

const COLOR_MODE_COOKIE = "mekong_color_mode";

interface ThemeModeToggleProps {
  initialDark: boolean;
}

export function ThemeModeToggle({ initialDark }: ThemeModeToggleProps) {
  const { t } = useI18n();
  const [dark, setDark] = useState(initialDark);

  function toggle() {
    const next = !dark;
    setDark(next);
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", next);
      document.cookie = `${COLOR_MODE_COOKIE}=${next ? "dark" : "light"}; path=/; max-age=31536000; SameSite=Lax`;
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={t.header.toggleDarkMode}
      aria-pressed={dark}
      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-btn border border-current/20 hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {dark ? (
        <Sun className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      )}
    </button>
  );
}
