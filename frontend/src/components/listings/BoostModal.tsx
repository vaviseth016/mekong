"use client";

import { FormEvent, useEffect, useState } from "react";
import { CheckCircle2, Loader2, QrCode, Upload, Zap } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { bffFetch, localizeApiError } from "@/lib/api/client";
import { compressSlipImage } from "@/lib/media/compressImage";
import type {
  BoostOrderItem,
  BoostPackageItem,
  BoostPackagesResponse,
} from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

interface BoostModalProps {
  listingId: string | null;
  listingTitle: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitted?: (order: BoostOrderItem) => void;
}

export function BoostModal({
  listingId,
  listingTitle,
  open,
  onOpenChange,
  onSubmitted,
}: BoostModalProps) {
  const { lang, t } = useI18n();
  const [packages, setPackages] = useState<BoostPackageItem[]>([]);
  const [khqr, setKhqr] = useState<BoostPackagesResponse["khqr"] | null>(null);
  const [selectedPkg, setSelectedPkg] = useState<string>("top_bump");
  const [file, setFile] = useState<File | null>(null);
  const [loadingPkgs, setLoadingPkgs] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<BoostOrderItem | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setCreatedOrder(null);
    setFile(null);
    if (packages.length > 0) return;

    setLoadingPkgs(true);
    bffFetch<BoostPackagesResponse>("boosts/packages")
      .then((res) => {
        setPackages(res.items || []);
        setKhqr(res.khqr || null);
        if (res.items && res.items.length > 0) {
          setSelectedPkg(res.items[0].code);
        }
      })
      .catch((err) => {
        setError(localizeApiError(err, lang, "Failed to load boost packages."));
      })
      .finally(() => setLoadingPkgs(false));
  }, [open, packages.length, lang]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!listingId) return;
    if (!file) {
      setError(t.boost.slipRequired);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const readyFile = await compressSlipImage(file);
      const fd = new FormData();
      fd.append("listing_id", listingId);
      fd.append("package_type", selectedPkg);
      fd.append("file", readyFile);
      const order = await bffFetch<BoostOrderItem>("boosts/orders", {
        method: "POST",
        body: fd,
      });
      setCreatedOrder(order);
      onSubmitted?.(order);
    } catch (err) {
      setError(localizeApiError(err, lang, "Failed to submit boost request."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="mx-auto max-w-xl">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-cta" strokeWidth={1.75} aria-hidden="true" />
            <span>{t.boost.modalTitle}</span>
          </SheetTitle>
          <SheetDescription className="khmer-safe">
            {listingTitle} — {t.boost.modalDesc}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-4 p-4">
          {createdOrder ? (
            <div className="space-y-4">
              <Alert variant="verified">
                <CheckCircle2
                  className="h-5 w-5 shrink-0 mt-0.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <AlertTitle>{t.boost.successTitle}</AlertTitle>
                  <AlertDescription className="khmer-safe">
                    {t.boost.pendingNotice}
                  </AlertDescription>
                </div>
              </Alert>

              <div className="rounded-card border border-border bg-muted/50 p-4 text-center space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t.boost.referenceCodeLabel}
                </p>
                <p className="text-2xl font-extrabold tracking-wider text-foreground tabular-nums">
                  {createdOrder.reference_code}
                </p>
                <p className="text-sm font-semibold text-price tabular-nums">
                  ${createdOrder.amount_usd}
                </p>
              </div>

              <Button
                type="button"
                className="w-full"
                onClick={() => onOpenChange(false)}
              >
                {t.boost.close}
              </Button>
            </div>
          ) : loadingPkgs ? (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="space-y-2">
                <p className="text-sm font-bold text-foreground">
                  {t.boost.selectPackage}
                  <span className="ml-0.5 font-bold text-destructive" aria-hidden="true">
                    *
                  </span>
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {packages.map((pkg) => {
                    const active = selectedPkg === pkg.code;
                    return (
                      <button
                        key={pkg.code}
                        type="button"
                        onClick={() => setSelectedPkg(pkg.code)}
                        className={cn(
                          "flex min-h-[64px] w-full items-start justify-between gap-3 rounded-card border p-3 text-left transition-colors",
                          active
                            ? "border-primary bg-primary/5 ring-1 ring-primary"
                            : "border-border bg-card hover:bg-muted/50"
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-foreground">
                            {lang === "km" ? pkg.name_km : pkg.name_en}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground khmer-safe">
                            {lang === "km"
                              ? pkg.description_km
                              : pkg.description_en}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-base font-extrabold text-price tabular-nums">
                            ${pkg.price_usd}
                          </p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {pkg.duration_days > 0
                              ? `${pkg.duration_days} ${t.boost.days}`
                              : t.boost.oneTime}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {khqr && (
                <div className="rounded-card border border-border bg-muted/40 p-3.5 space-y-2">
                  <p className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                    <QrCode className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t.boost.khqrTitle}</span>
                  </p>
                  <div className="text-xs space-y-1 text-foreground">
                    <p>
                      <span className="text-muted-foreground">
                        {t.boost.merchantLabel}:{" "}
                      </span>
                      <span className="font-semibold">{khqr.merchant_name}</span>
                    </p>
                    <p>
                      <span className="text-muted-foreground">
                        {t.boost.accountLabel}:{" "}
                      </span>
                      <span className="font-semibold">{khqr.account_hint}</span>
                    </p>
                  </div>
                  {khqr.image_url && (
                    <div className="pt-1 flex justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={khqr.image_url}
                        alt={t.boost.khqrTitle}
                        className="max-h-52 w-auto rounded-btn border border-border bg-white p-1"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="boost-slip-input"
                  className="block text-sm font-bold text-foreground"
                >
                  {t.boost.uploadSlipLabel}
                  <span className="ml-0.5 font-bold text-destructive" aria-hidden="true">
                    *
                  </span>
                </label>
                <label
                  htmlFor="boost-slip-input"
                  className="flex min-h-[60px] cursor-pointer items-center justify-center gap-2 rounded-card border border-dashed border-border-strong bg-card px-4 py-3 text-sm font-medium text-foreground hover:bg-muted/50"
                >
                  <Upload className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">
                    {file ? file.name : t.boost.uploadSlipHint}
                  </span>
                </label>
                <input
                  id="boost-slip-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </div>

              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <div className="flex gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  className="flex-1"
                >
                  {t.boost.close}
                </Button>
                <Button
                  type="submit"
                  variant="cta"
                  disabled={submitting}
                  className="flex-1"
                >
                  {submitting && (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{submitting ? t.boost.submitting : t.boost.submit}</span>
                </Button>
              </div>
            </form>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
