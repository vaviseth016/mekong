"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, ChevronDown, ChevronUp } from "lucide-react";
import { CategoryIcon } from "@/components/listings/CategoryIcon";
import type { CategoryItem } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";

interface CategoryGridSectionProps {
  categories: CategoryItem[];
}

export function CategoryGridSection({ categories }: CategoryGridSectionProps) {
  const { lang, t } = useI18n();
  const [expanded, setExpanded] = useState(false);

  if (categories.length === 0) return null;

  const hasMore = categories.length > 8;
  const visible = expanded ? categories : categories.slice(0, 8);

  return (
    <section aria-labelledby="categories-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="categories-heading" className="text-base sm:text-lg font-bold text-foreground">
          {t.home.categories}
        </h2>
        <div className="flex items-center gap-3">
          {hasMore && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
              className="inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-primary transition-colors"
            >
              <span>
                {expanded
                  ? t.home.showLessCategories
                  : `${t.home.showMoreCategories} (${categories.length})`}
              </span>
              {expanded ? (
                <ChevronUp className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          )}
          <Link
            href="/search"
            className="inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-primary hover:underline"
          >
            <span>{t.home.allCategories}</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-4 sm:grid-cols-4 lg:grid-cols-8 gap-2 sm:gap-3">
        {visible.map((cat) => (
          <Link
            key={cat.id}
            href={`/c/${cat.slug}`}
            className="flex min-h-[82px] flex-col items-center justify-center gap-1.5 sm:gap-2 rounded-card border border-border bg-card px-1.5 py-2.5 sm:p-3 text-center shadow-card transition-colors hover:border-primary hover:bg-chip-bg/40"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-chip-bg text-chip-fg">
              <CategoryIcon icon={cat.icon || cat.slug} className="h-5 w-5" />
            </span>
            <span className="line-clamp-2 text-[12px] font-semibold leading-[1.35] text-foreground">
              {lang === "km" ? cat.name_km : cat.name_en}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
