"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AlertTriangle, HelpCircle, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel: string;
  variant?: "default" | "destructive";
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  variant = "default",
  loading = false,
  onConfirm,
}: ConfirmDialogProps) {
  const isDestructive = variant === "destructive";

  function handleOpenChange(next: boolean) {
    if (loading && !next) return;
    onOpenChange(next);
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[1px] transition-opacity duration-200" />
        <DialogPrimitive.Content
          onEscapeKeyDown={(e) => {
            if (loading) e.preventDefault();
          }}
          onPointerDownOutside={(e) => {
            if (loading) e.preventDefault();
          }}
          className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-card border border-border bg-card p-5 text-card-foreground shadow-2xl focus:outline-none space-y-4"
        >
          <div className="flex items-start gap-3.5 pr-8">
            <span
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                isDestructive
                  ? "bg-destructive-soft text-destructive-soft-fg"
                  : "bg-chip-bg text-chip-fg"
              )}
              aria-hidden="true"
            >
              {isDestructive ? (
                <AlertTriangle className="h-5 w-5" strokeWidth={1.75} />
              ) : (
                <HelpCircle className="h-5 w-5" strokeWidth={1.75} />
              )}
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <DialogPrimitive.Title className="text-base font-bold text-foreground khmer-safe">
                {title}
              </DialogPrimitive.Title>
              {description && (
                <DialogPrimitive.Description className="text-sm text-muted-foreground khmer-safe">
                  {description}
                </DialogPrimitive.Description>
              )}
            </div>
          </div>

          <DialogPrimitive.Close
            disabled={loading}
            aria-label={cancelLabel}
            className="absolute right-3 top-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </DialogPrimitive.Close>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={() => onOpenChange(false)}
              className="min-h-[44px] sm:min-w-[100px]"
            >
              {cancelLabel}
            </Button>
            <Button
              type="button"
              variant={isDestructive ? "destructive" : "default"}
              disabled={loading}
              onClick={() => void onConfirm()}
              className="min-h-[44px] sm:min-w-[110px]"
            >
              {loading && (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{confirmLabel}</span>
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
