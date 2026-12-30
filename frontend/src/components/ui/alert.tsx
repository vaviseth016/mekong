import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const alertVariants = cva(
  "relative flex w-full gap-3 rounded-card border p-4 text-[15px] leading-[1.65]",
  {
    variants: {
      variant: {
        default: "border-border bg-card text-foreground",
        warning:
          "border-warning-border bg-warning-bg text-warning-fg",
        destructive:
          "border-destructive/40 bg-destructive-soft text-destructive-soft-fg",
        verified:
          "border-verified/30 bg-verified-soft text-verified-soft-fg",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {}

export function Alert({ className, variant, ...props }: AlertProps) {
  return (
    <div
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  );
}

export function AlertTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("font-bold leading-[1.5]", className)} {...props} />;
}

export function AlertDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-[14px] leading-[1.65]", className)} {...props} />;
}
