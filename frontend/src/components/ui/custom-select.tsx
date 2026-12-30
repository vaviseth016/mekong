"use client";

import * as React from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface CustomSelectOption {
  value: string;
  label: string;
  triggerLabel?: string;
  group?: string;
  icon?: React.ReactNode;
  searchText?: string;
  disabled?: boolean;
}

export interface CustomSelectProps {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: CustomSelectOption[];
  groupIcons?: Record<string, React.ReactNode>;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  searchable?: boolean;
  disabled?: boolean;
  required?: boolean;
  invalid?: boolean;
  "aria-label"?: string;
  triggerClassName?: string;
  dropdownClassName?: string;
  align?: "left" | "right";
  variant?: "default" | "ghost";
}

interface OptionSection {
  group: string | null;
  items: { option: CustomSelectOption; flatIndex: number }[];
}

export function CustomSelect({
  id,
  value,
  onValueChange,
  options,
  groupIcons,
  placeholder = "—",
  searchPlaceholder = "Search...",
  emptyText = "No matching options",
  searchable = false,
  disabled = false,
  required = false,
  invalid = false,
  "aria-label": ariaLabel,
  triggerClassName,
  dropdownClassName,
  align = "left",
  variant = "default",
}: CustomSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [openUp, setOpenUp] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);

  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const listboxRef = React.useRef<HTMLDivElement>(null);
  const listboxId = React.useId();

  const selectedOption = React.useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const filteredOptions = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const haystack = [opt.label, opt.triggerLabel, opt.group, opt.searchText]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [options, query]);

  const sections = React.useMemo<OptionSection[]>(() => {
    const ungrouped: { option: CustomSelectOption; flatIndex: number }[] = [];
    const groupMap = new Map<string, { option: CustomSelectOption; flatIndex: number }[]>();

    filteredOptions.forEach((opt) => {
      if (!opt.group) {
        ungrouped.push({ option: opt, flatIndex: 0 });
      } else {
        const list = groupMap.get(opt.group) ?? [];
        list.push({ option: opt, flatIndex: 0 });
        groupMap.set(opt.group, list);
      }
    });

    const out: OptionSection[] = [];
    let cursor = 0;
    if (ungrouped.length > 0) {
      out.push({
        group: null,
        items: ungrouped.map((entry) => ({ option: entry.option, flatIndex: cursor++ })),
      });
    }
    groupMap.forEach((items, groupName) => {
      out.push({
        group: groupName,
        items: items.map((entry) => ({ option: entry.option, flatIndex: cursor++ })),
      });
    });
    return out;
  }, [filteredOptions]);

  const orderedFlatOptions = React.useMemo(
    () => sections.flatMap((sec) => sec.items.map((item) => item.option)),
    [sections]
  );

  function closeDropdown(restoreFocus = false) {
    setOpen(false);
    setQuery("");
    setActiveIndex(-1);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }

  function openDropdown() {
    if (disabled) return;
    if (triggerRef.current && typeof window !== "undefined") {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setOpenUp(spaceBelow < 260 && rect.top > spaceBelow);
    }
    setOpen(true);
    setQuery("");
    const currentIdx = options.findIndex((opt) => opt.value === value && !opt.disabled);
    setActiveIndex(currentIdx >= 0 ? currentIdx : 0);
  }

  React.useEffect(() => {
    if (!open) return;
    function handleMouseDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        closeDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, [open]);

  React.useEffect(() => {
    if (open && searchable) {
      const timer = window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [open, searchable]);

  React.useEffect(() => {
    if (!open) return;
    if (orderedFlatOptions.length === 0) {
      setActiveIndex(-1);
      return;
    }
    setActiveIndex((prev) => {
      if (prev >= 0 && prev < orderedFlatOptions.length) return prev;
      const selIdx = orderedFlatOptions.findIndex((opt) => opt.value === value && !opt.disabled);
      return selIdx >= 0 ? selIdx : 0;
    });
  }, [open, orderedFlatOptions, value]);

  React.useEffect(() => {
    if (!open || activeIndex < 0 || !listboxRef.current) return;
    const el = listboxRef.current.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`
    );
    el?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  function moveActive(delta: 1 | -1) {
    const len = orderedFlatOptions.length;
    if (len === 0) return;
    let next = activeIndex;
    for (let i = 0; i < len; i++) {
      next = (next + delta + len) % len;
      if (!orderedFlatOptions[next]?.disabled) {
        setActiveIndex(next);
        return;
      }
    }
  }

  function handleSelectOption(opt: CustomSelectOption) {
    if (opt.disabled) return;
    onValueChange(opt.value);
    closeDropdown(true);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (disabled) return;
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openDropdown();
      }
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeDropdown(true);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      moveActive(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      moveActive(-1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = orderedFlatOptions[activeIndex];
      if (target && !target.disabled) {
        handleSelectOption(target);
      }
    }
  }

  const displayText = selectedOption
    ? selectedOption.triggerLabel ?? selectedOption.label
    : placeholder;

  return (
    <div ref={rootRef} className="relative w-full" onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listboxId : undefined}
        aria-required={required ? "true" : undefined}
        aria-invalid={invalid ? "true" : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? closeDropdown(false) : openDropdown())}
        className={cn(
          variant === "default"
            ? "flex min-h-[44px] w-full items-center justify-between gap-2 rounded-btn border border-border-strong bg-card px-3.5 py-2 text-left text-[15px] leading-[1.6] text-foreground transition-colors hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            : "flex min-h-[44px] items-center justify-between gap-1.5 bg-transparent px-1.5 text-left text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
          invalid && "border-destructive focus-visible:ring-destructive",
          triggerClassName
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {selectedOption?.icon && (
            <span className="shrink-0">{selectedOption.icon}</span>
          )}
          <span
            className={cn(
              "truncate",
              !selectedOption && "text-muted-foreground"
            )}
          >
            {displayText}
          </span>
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150",
            open && "rotate-180"
          )}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          className={cn(
            "absolute z-50 w-full min-w-[220px] rounded-card border border-border bg-card text-card-foreground shadow-xl overflow-hidden",
            align === "right" ? "right-0" : "left-0",
            openUp ? "bottom-[calc(100%+6px)]" : "top-[calc(100%+6px)]",
            dropdownClassName
          )}
        >
          {searchable && (
            <div className="flex items-center gap-2 border-b border-border px-2.5 py-2 bg-card">
              <Search
                className="h-4 w-4 shrink-0 text-muted-foreground"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="w-full min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          <div
            ref={listboxRef}
            id={listboxId}
            role="listbox"
            className="max-h-[260px] overflow-y-auto p-1.5 mekong-scroll"
          >
            {sections.length === 0 ? (
              <p className="px-3 py-5 text-center text-xs text-muted-foreground">
                {emptyText}
              </p>
            ) : (
              sections.map((section, secIdx) => (
                <div
                  key={section.group ?? `__ungrouped_${secIdx}`}
                  role={section.group ? "group" : undefined}
                  aria-label={section.group ?? undefined}
                >
                  {section.group && (
                    <div className="sticky top-0 z-10 mt-1 first:mt-0 mb-0.5 flex items-center gap-1.5 rounded-md bg-muted/85 backdrop-blur-sm px-2.5 py-1.5 text-xs font-bold text-muted-foreground">
                      {groupIcons?.[section.group] && (
                        <span className="shrink-0">{groupIcons[section.group]}</span>
                      )}
                      <span className="truncate">{section.group}</span>
                    </div>
                  )}
                  {section.items.map(({ option, flatIndex }) => {
                    const isSelected = option.value === value;
                    const isActive = flatIndex === activeIndex;
                    return (
                      <button
                        key={`${option.group ?? "root"}::${option.value}`}
                        type="button"
                        role="option"
                        data-option-index={flatIndex}
                        aria-selected={isSelected}
                        disabled={option.disabled}
                        onMouseEnter={() => {
                          if (!option.disabled) setActiveIndex(flatIndex);
                        }}
                        onClick={() => handleSelectOption(option)}
                        className={cn(
                          "flex w-full min-h-[40px] items-center justify-between gap-2 rounded-btn py-2 pr-2.5 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                          section.group ? "pl-5" : "pl-2.5",
                          isSelected
                            ? "bg-chip-bg text-chip-fg font-semibold"
                            : isActive
                            ? "bg-muted text-foreground"
                            : "text-foreground hover:bg-muted"
                        )}
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-2">
                          {option.icon && (
                            <span className="shrink-0">{option.icon}</span>
                          )}
                          <span className="truncate">{option.label}</span>
                        </span>
                        {isSelected && (
                          <Check
                            className="h-4 w-4 shrink-0 text-primary"
                            strokeWidth={2.25}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
