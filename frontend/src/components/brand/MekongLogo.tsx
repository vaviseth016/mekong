"use client";

import { cn } from "@/lib/utils";

interface MekongLogoProps {
  size?: number;
  className?: string;
  showWordmark?: boolean;
  label?: string;
}

/**
 * Official Mekong vector mark (viewBox 0 0 40 40).
 * Adapts automatically between Preset 1 (river-teal) and Preset 2 (retail-giant)
 * using semantic CSS variables from tokens.css.
 */
export function MekongLogo({
  size = 36,
  className,
  showWordmark = false,
  label = "Mekong",
}: MekongLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2 shrink-0", className)}>
      <svg
        viewBox="0 0 40 40"
        width={size}
        height={size}
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={label}
        className="shrink-0"
      >
        <rect
          width="40"
          height="40"
          rx="10"
          style={{ fill: "var(--color-primary)" }}
        />
        <path
          d="M9 28V13.5L20 23L31 13.5V28"
          fill="none"
          stroke="var(--color-primary-foreground)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M9 31.5C13 29.2 16.5 33.2 20 31C23.5 28.8 27 32.8 31 30.5"
          fill="none"
          style={{ stroke: "var(--color-accent-gold)" }}
          strokeWidth="2.3"
          strokeLinecap="round"
        />
      </svg>
      {showWordmark && (
        <span className="flex flex-col leading-tight">
          <span className="text-base font-extrabold tracking-tight">
            {label}
          </span>
        </span>
      )}
    </span>
  );
}
