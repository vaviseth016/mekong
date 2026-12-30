"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";

type AvatarSize = "xs" | "sm" | "md";

interface ChatAvatarProps {
  name: string;
  avatarUrl?: string | null;
  size?: AvatarSize;
  className?: string;
}

const SIZE_CLASSES: Record<AvatarSize, { box: string; text: string; imgSizes: string }> = {
  xs: { box: "h-[22px] w-[22px]", text: "text-[10px]", imgSizes: "22px" },
  sm: { box: "h-7 w-7", text: "text-xs", imgSizes: "28px" },
  md: { box: "h-10 w-10", text: "text-sm", imgSizes: "40px" },
};

// High-contrast, WCAG-AA safe color pairs (light & dark mode legible)
const INITIAL_PALETTE = [
  "bg-teal-700 text-white",
  "bg-sky-700 text-white",
  "bg-amber-700 text-white",
  "bg-indigo-700 text-white",
  "bg-emerald-700 text-white",
  "bg-rose-700 text-white",
  "bg-slate-700 text-white",
  "bg-cyan-700 text-white",
];

function getInitial(name: string): string {
  const trimmed = (name || "").trim();
  if (!trimmed) return "M";
  const chars = Array.from(trimmed);
  const first = chars[0] || "M";
  return /[a-z]/.test(first) ? first.toUpperCase() : first;
}

function getColorClass(name: string): string {
  const str = (name || "").trim();
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return INITIAL_PALETTE[hash % INITIAL_PALETTE.length];
}

export function ChatAvatar({
  name,
  avatarUrl,
  size = "sm",
  className,
}: ChatAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const spec = SIZE_CLASSES[size];
  const validSrc =
    avatarUrl && avatarUrl.trim() && avatarUrl.trim() !== failedSrc
      ? avatarUrl.trim()
      : null;

  if (validSrc) {
    return (
      <span
        className={cn(
          "relative inline-block shrink-0 overflow-hidden rounded-full bg-muted border border-border",
          spec.box,
          className
        )}
      >
        <Image
          src={validSrc}
          alt={name || "User"}
          fill
          sizes={spec.imgSizes}
          className="object-cover"
          onError={() => setFailedSrc(validSrc)}
        />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full font-bold leading-none",
        spec.box,
        spec.text,
        getColorClass(name),
        className
      )}
    >
      {getInitial(name)}
    </span>
  );
}
