import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-chip px-2.5 py-1.5 text-xs font-semibold leading-[1.35] whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "bg-chip-bg text-chip-fg",
        muted: "bg-muted text-muted-foreground",
        verified: "bg-verified-soft text-verified-soft-fg",
        warning: "bg-warning-bg text-warning-fg border border-warning-border/50",
        destructive: "bg-destructive text-destructive-foreground",
        cta: "bg-promo-soft text-promo-soft-fg",
        outline: "border border-border-strong text-foreground bg-card",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
