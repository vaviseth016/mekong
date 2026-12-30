"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";
import {
  Clock,
  ImageOff,
  Loader2,
  MapPin,
  Search,
  Tag,
  TrendingUp,
  X,
} from "lucide-react";
import { CustomSelect } from "@/components/ui/custom-select";
import type { LocationItem, SearchSuggestResponse } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { formatPriceDisplay } from "@/lib/utils";

const RECENT_KEY = "mekong_recent_searches";
const MAX_RECENT = 5;
const POPULAR_TERMS = ["Prius", "iPhone", "Honda Dream", "Condo"];

function readRecentSearches(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string").slice(0, MAX_RECENT)
      : [];
  } catch {
    return [];
  }
}

function saveRecentSearch(term: string): string[] {
  const clean = term.trim();
  if (!clean || typeof window === "undefined") return readRecentSearches();
  const next = [
    clean,
    ...readRecentSearches().filter((t) => t.toLowerCase() !== clean.toLowerCase()),
  ].slice(0, MAX_RECENT);
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  return next;
}

export function HeaderSearchBar({ locations }: { locations: LocationItem[] }) {
  const { lang, t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const urlQ = searchParams.get("q") || "";
  const urlLoc = searchParams.get("location") || "";

  const [query, setQuery] = useState(urlQ);
  const [locationSlug, setLocationSlug] = useState(urlLoc);
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [suggest, setSuggest] = useState<SearchSuggestResponse>({
    categories: [],
    listings: [],
  });
  const [loading, setLoading] = useState(false);
  const [activeSuggestIdx, setActiveSuggestIdx] = useState(-1);

  const provinces = locations.filter((l) => l.level === "province");

  useEffect(() => {
    setQuery(urlQ);
    setLocationSlug(urlLoc);
  }, [urlQ, urlLoc]);

  useEffect(() => {
    setRecent(readRecentSearches());
  }, []);

  useEffect(() => {
    function onOutsideClick(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onOutsideClick);
    return () => document.removeEventListener("mousedown", onOutsideClick);
  }, []);

  // Debounced live autocomplete (250ms) with AbortController
  useEffect(() => {
    const trimmed = query.trim();
    if (!open || !trimmed) {
      setSuggest({ categories: [], listings: [] });
      setActiveSuggestIdx(-1);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/bff/listings/suggest?q=${encodeURIComponent(trimmed)}&limit=6`,
          { signal: controller.signal, credentials: "same-origin" }
        );
        if (res.ok) {
          const data = (await res.json()) as SearchSuggestResponse;
          setSuggest({
            categories: data.categories || [],
            listings: data.listings || [],
          });
          setActiveSuggestIdx(-1);
        }
      } catch {
        // Aborted or transient network issue
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  function submitSearch(term: string, loc: string = locationSlug) {
    const clean = term.trim();
    if (clean) {
      setRecent(saveRecentSearch(clean));
    }
    const params = new URLSearchParams();
    if (clean) params.set("q", clean);
    if (loc) params.set("location", loc);
    const qs = params.toString();
    setOpen(false);
    router.push(qs ? `/search?${qs}` : "/search");
  }

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    submitSearch(query);
  }

  function clearRecent() {
    setRecent([]);
    try {
      window.localStorage.removeItem(RECENT_KEY);
    } catch {
      // Ignore
    }
  }

  const trimmed = query.trim();
  const hasSuggestions =
    suggest.categories.length > 0 || suggest.listings.length > 0;

  return (
    <div ref={wrapperRef} className="relative flex-1 min-w-0">
      <form
        onSubmit={handleSearch}
        className="flex w-full items-center rounded-btn border border-border-strong search-input-surface text-foreground overflow-visible focus-within:ring-2 focus-within:ring-ring"
        role="search"
      >
        <div className="relative hidden lg:flex items-center border-r border-border pl-2.5 pr-1 shrink-0">
          <MapPin
            className="h-4 w-4 text-muted-foreground shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <CustomSelect
            variant="ghost"
            searchable
            align="left"
            aria-label={t.search.location}
            value={locationSlug}
            onValueChange={setLocationSlug}
            placeholder={t.header.allLocations}
            searchPlaceholder={t.search.selectSearchPlaceholder}
            emptyText={t.search.selectNoMatch}
            triggerClassName="max-w-[155px]"
            dropdownClassName="w-[260px]"
            options={[
              { value: "", label: t.header.allLocations },
              ...provinces.map((p) => ({
                value: p.slug,
                label: lang === "km" ? p.name_km : p.name_en,
                searchText: `${p.name_km} ${p.name_en}`,
              })),
            ]}
          />
        </div>

        <input
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              setActiveSuggestIdx(-1);
            } else if (e.key === "ArrowDown" && open && suggest.listings.length > 0) {
              e.preventDefault();
              setActiveSuggestIdx((i) =>
                i < suggest.listings.length - 1 ? i + 1 : 0
              );
            } else if (e.key === "ArrowUp" && open && suggest.listings.length > 0) {
              e.preventDefault();
              setActiveSuggestIdx((i) =>
                i > 0 ? i - 1 : suggest.listings.length - 1
              );
            } else if (
              e.key === "Enter" &&
              open &&
              activeSuggestIdx >= 0 &&
              suggest.listings[activeSuggestIdx]
            ) {
              e.preventDefault();
              const picked = suggest.listings[activeSuggestIdx];
              setOpen(false);
              setActiveSuggestIdx(-1);
              router.push(picked.canonical_path);
            }
          }}
          placeholder={t.header.searchPlaceholder}
          aria-label={t.header.searchPlaceholder}
          aria-expanded={open}
          autoComplete="off"
          className="min-h-[44px] flex-1 min-w-0 bg-transparent px-3 text-[15px] text-foreground placeholder:text-muted-foreground focus:outline-none"
        />

        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSuggest({ categories: [], listings: [] });
            }}
            aria-label={t.search.clearSearch}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted-foreground hover:text-foreground transition-colors shrink-0"
          >
            <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </button>
        )}

        <button
          type="submit"
          aria-label={t.nav.search}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-r-[calc(var(--btn-radius)-1px)] search-btn-surface transition-opacity hover:opacity-95 shrink-0 px-3"
        >
          <Search className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </form>

      {open && (
        <div
          role="listbox"
          aria-label={t.search.suggestions}
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 rounded-card border border-border bg-card text-card-foreground shadow-xl overflow-hidden max-h-[70vh] overflow-y-auto"
        >
          {!trimmed ? (
            <div className="p-3 space-y-3">
              {recent.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
                      <Clock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t.search.recentSearches}</span>
                    </span>
                    <button
                      type="button"
                      onClick={clearRecent}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      {t.search.clearRecent}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recent.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => {
                          setQuery(term);
                          submitSearch(term);
                        }}
                        className="inline-flex min-h-[44px] items-center rounded-chip bg-muted px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-border transition-colors"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 px-1 text-xs font-bold text-muted-foreground">
                  <TrendingUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{t.search.popularSearches}</span>
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {POPULAR_TERMS.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => {
                        setQuery(term);
                        submitSearch(term);
                      }}
                      className="inline-flex min-h-[44px] items-center rounded-chip bg-chip-bg px-3.5 py-1.5 text-xs font-semibold text-chip-fg hover:opacity-85 transition-opacity"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : loading && !hasSuggestions ? (
            <div className="flex items-center justify-center gap-2 px-4 py-5 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.home.loading}</span>
            </div>
          ) : !hasSuggestions ? (
            <button
              type="button"
              onClick={() => submitSearch(query)}
              className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm text-foreground hover:bg-muted"
            >
              <Search className="h-4 w-4 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate">
                {t.nav.search}: <strong>{trimmed}</strong>
              </span>
            </button>
          ) : (
            <div className="divide-y divide-border">
              {suggest.categories.length > 0 && (
                <div className="p-2 flex flex-wrap gap-1.5">
                  {suggest.categories.map((cat) => (
                    <Link
                      key={cat.id}
                      href={`/c/${cat.slug}`}
                      onClick={() => setOpen(false)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-chip bg-chip-bg px-3.5 py-1.5 text-xs font-semibold text-chip-fg hover:opacity-85"
                    >
                      <Tag className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>{lang === "km" ? cat.name_km : cat.name_en}</span>
                    </Link>
                  ))}
                </div>
              )}

              {suggest.listings.length > 0 && (
                <ul className="py-1">
                  {suggest.listings.map((item, idx) => {
                    const price = formatPriceDisplay(
                      item.price_amount,
                      item.currency,
                      item.price_normalized_usd,
                      item.price_type,
                      lang
                    );
                    const isActive = idx === activeSuggestIdx;
                    return (
                      <li key={item.id} role="option" aria-selected={isActive}>
                        <Link
                          href={item.canonical_path}
                          onClick={() => {
                            setOpen(false);
                            setActiveSuggestIdx(-1);
                          }}
                          className={`flex items-center gap-3 px-3 py-2 transition-colors ${
                            isActive ? "bg-muted" : "hover:bg-muted"
                          }`}
                        >
                          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-btn bg-muted flex items-center justify-center">
                            {item.thumb_url ? (
                              <Image
                                src={item.thumb_url}
                                alt=""
                                fill
                                sizes="40px"
                                className="object-cover"
                              />
                            ) : (
                              <ImageOff className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {item.title}
                            </p>
                            <p className="flex items-center gap-2 text-xs text-muted-foreground">
                              <span className="font-bold text-price tabular-nums">
                                {price.primary}
                              </span>
                              <span className="truncate">
                                {lang === "km" ? item.location_km : item.location_en}
                              </span>
                            </p>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}

              <button
                type="button"
                onClick={() => submitSearch(query)}
                className="flex w-full items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-primary hover:bg-muted transition-colors"
              >
                <Search className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                <span>
                  {t.nav.search}: &ldquo;{trimmed}&rdquo;
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
