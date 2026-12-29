"use client";

import Image from "next/image";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ImageOff,
  X,
  ZoomIn,
} from "lucide-react";
import type { ListingImageItem } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

interface ImageGalleryProps {
  images: ListingImageItem[];
  title: string;
  soldLabel?: string | null;
}

const SWIPE_THRESHOLD = 40;

export function ImageGallery({ images, title, soldLabel }: ImageGalleryProps) {
  const { t } = useI18n();
  const [activeIdx, setActiveIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const prev = useCallback(() => {
    setActiveIdx((i) => (i === 0 ? images.length - 1 : i - 1));
  }, [images.length]);

  const next = useCallback(() => {
    setActiveIdx((i) => (i === images.length - 1 ? 0 : i + 1));
  }, [images.length]);

  useEffect(() => {
    if (!lightboxOpen || images.length <= 1) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "ArrowLeft") prev();
      else if (e.key === "ArrowRight") next();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxOpen, images.length, prev, next]);

  function onTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  }

  function onTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current === null || images.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX !== "number") return;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) >= SWIPE_THRESHOLD) {
      if (delta > 0) prev();
      else next();
    }
  }

  if (images.length === 0) {
    return (
      <div className="relative flex aspect-[4/3] w-full items-center justify-center rounded-card border border-border bg-muted text-muted-foreground">
        <ImageOff className="h-12 w-12" strokeWidth={1.5} aria-hidden="true" />
      </div>
    );
  }

  const active = images[activeIdx] || images[0];

  return (
    <div className="space-y-3">
      <div
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        className="relative aspect-[4/3] w-full overflow-hidden rounded-card border border-border bg-muted"
      >
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label={t.listing.zoomImage}
          className="relative h-full w-full block cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <Image
            src={active.display_url || active.thumb_url}
            alt={`${title} - ${activeIdx + 1}`}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 60vw"
            className="object-cover"
          />
          <span
            aria-hidden="true"
            className="absolute left-2 top-2 inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full bg-slate-950/60 text-white backdrop-blur-sm"
          >
            <ZoomIn className="h-4 w-4" strokeWidth={1.75} />
          </span>
        </button>

        {soldLabel && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/55">
            <span className="rounded-chip bg-destructive px-5 py-2 text-base font-extrabold uppercase tracking-wide text-destructive-foreground">
              {soldLabel}
            </span>
          </div>
        )}

        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={prev}
              aria-label="Previous image"
              className="absolute left-2 top-1/2 -translate-y-1/2 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-card/85 text-foreground shadow-sm hover:bg-card"
            >
              <ChevronLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Next image"
              className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-card/85 text-foreground shadow-sm hover:bg-card"
            >
              <ChevronRight className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <span className="pointer-events-none absolute bottom-2 right-2 rounded-chip bg-slate-950/70 px-2.5 py-1 text-xs font-semibold text-white tabular-nums">
              {activeIdx + 1} / {images.length}
            </span>
          </>
        )}
      </div>

      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {images.map((img, idx) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setActiveIdx(idx)}
              aria-label={`View image ${idx + 1}`}
              className={cn(
                "relative h-16 w-16 shrink-0 overflow-hidden rounded-btn border-2 transition-colors",
                idx === activeIdx
                  ? "border-primary"
                  : "border-border opacity-75 hover:opacity-100"
              )}
            >
              <Image
                src={img.thumb_url || img.display_url}
                alt=""
                fill
                sizes="64px"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}

      <DialogPrimitive.Root open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm" />
          <DialogPrimitive.Content
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 focus:outline-none"
          >
            <DialogPrimitive.Title className="sr-only">
              {title} — {activeIdx + 1} / {images.length}
            </DialogPrimitive.Title>

            <DialogPrimitive.Close
              aria-label={t.listing.closeLightbox}
              className="absolute right-4 top-4 z-10 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-slate-900/80 text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
            </DialogPrimitive.Close>

            <div className="relative h-[80vh] w-full max-w-4xl">
              <Image
                src={active.display_url || active.thumb_url}
                alt={`${title} - ${activeIdx + 1}`}
                fill
                sizes="100vw"
                className="object-contain"
              />
            </div>

            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={prev}
                  aria-label="Previous image"
                  className="absolute left-4 top-1/2 -translate-y-1/2 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-slate-900/80 text-white hover:bg-slate-800"
                >
                  <ChevronLeft className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={next}
                  aria-label="Next image"
                  className="absolute right-4 top-1/2 -translate-y-1/2 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-slate-900/80 text-white hover:bg-slate-800"
                >
                  <ChevronRight className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
                </button>
                <span className="mt-3 rounded-chip bg-slate-900/80 px-3 py-1.5 text-sm font-semibold text-white tabular-nums">
                  {activeIdx + 1} / {images.length}
                </span>
              </>
            )}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
}
