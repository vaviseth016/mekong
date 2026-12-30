"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";

type AvatarSize = "sm" | "md" | "lg" | "xl";

const SIZE_CLASSES: Record<AvatarSize, string> = {
  sm: "h-8 w-8 text-xs",
  md: "h-11 w-11 text-sm",
  lg: "h-14 w-14 text-base",
  xl: "h-20 w-20 sm:h-24 sm:w-24 text-2xl",
};

const SIZE_PX: Record<AvatarSize, string> = {
  sm: "32px",
  md: "44px",
  lg: "56px",
  xl: "96px",
};

function getInitials(name: string): string {
  const cleaned = (name || "").trim();
  if (!cleaned) return "M";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (Array.from(parts[0])[0] + Array.from(parts[1])[0]).toUpperCase();
  }
  return Array.from(cleaned).slice(0, 2).join("").toUpperCase();
}

interface UserAvatarProps {
  src?: string | null;
  name: string;
  size?: AvatarSize;
  className?: string;
}

export function UserAvatar({
  src,
  name,
  size = "md",
  className,
}: UserAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const validSrc = src && src.trim() && src !== failedSrc ? src.trim() : null;

  return (
    <div
      className={cn(
        "relative shrink-0 overflow-hidden rounded-full border border-border bg-chip-bg text-chip-fg flex items-center justify-center font-extrabold select-none",
        SIZE_CLASSES[size],
        className
      )}
    >
      {validSrc ? (
        <Image
          src={validSrc}
          alt={name || "User avatar"}
          fill
          sizes={SIZE_PX[size]}
          className="object-cover"
          onError={() => setFailedSrc(validSrc)}
        />
      ) : (
        <span aria-hidden="true">{getInitials(name)}</span>
      )}
    </div>
  );
}
