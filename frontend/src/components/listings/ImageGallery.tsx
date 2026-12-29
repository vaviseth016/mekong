"use client";

import Image from "next/image";
import { useState } from "react";
import { ChevronLeft, ChevronRight, ImageOff } from "lucide-react";
import type { ListingImageItem } from "@/lib/api/types";
import { cn } from "@/lib/utils";

interface ImageGalleryProps {
  images: ListingImageItem[];
  title: string;
  soldLabel?: string | null;
}

export function ImageGallery({ images, title, soldLabel }: ImageGalleryProps) {
  const [activeIdx, setActiveIdx] = useState(0);

  if (images.length === 0) {
    return (
      <div className="relative flex aspect-[4/3] w-full items-center justify-center rounded-card border border-border bg-muted text-muted-foreground">
        <ImageOff className="h-12 w-12" strokeWidth={1.5} aria-hidden="true" />
      </div>
    );
  }

  const active = images[activeIdx] || images[0];

  function prev() {
    setActiveIdx((i) => (i === 0 ? images.length - 1 : i - 1));
  }
  function next() {
    setActiveIdx((i) => (i === images.length - 1 ? 0 : i + 1));
  }

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-card border border-border bg-muted">
        <Image
          src={active.display_url || active.thumb_url}
          alt={`${title} - ${activeIdx + 1}`}
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 60vw"
          className="object-cover"
        />

        {soldLabel && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/55">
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
            <span className="absolute bottom-2 right-2 rounded-chip bg-slate-950/70 px-2.5 py-1 text-xs font-semibold text-white tabular-nums">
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
    </div>
  );
}
