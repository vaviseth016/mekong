"use client";

import { FormEvent, useState } from "react";
import { Flag, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CustomSelect } from "@/components/ui/custom-select";
import { Label, Textarea } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { bffFetch, ApiClientError } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/LanguageProvider";

const REASONS = [
  "scam",
  "fake_price",
  "already_sold",
  "duplicate_spam",
  "prohibited_item",
  "other",
] as const;

export function ReportModal({ listingId }: { listingId: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>("scam");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await bffFetch(`listings/${listingId}/report`, {
        method: "POST",
        body: JSON.stringify({ reason, details: details.trim() }),
      });
      setSuccess(true);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        setError(t.report.loginRequired);
      } else if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError("Failed to submit report.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="text-muted-foreground">
          <Flag className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span>{t.listing.report}</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom">
        <SheetHeader>
          <SheetTitle>{t.report.title}</SheetTitle>
        </SheetHeader>
        <div className="mx-auto w-full max-w-lg p-4">
          {success ? (
            <Alert variant="verified">
              <AlertDescription>{t.report.success}</AlertDescription>
            </Alert>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <Label htmlFor="report-reason" required>{t.report.reasonLabel}</Label>
                <CustomSelect
                  id="report-reason"
                  value={reason}
                  onValueChange={setReason}
                  required
                  options={REASONS.map((r) => ({
                    value: r,
                    label: t.report.reasons[r],
                  }))}
                />
              </div>
              <div>
                <Label htmlFor="report-details">{t.report.detailsLabel}</Label>
                <Textarea
                  id="report-details"
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  maxLength={500}
                />
              </div>
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                  className="flex-1"
                >
                  {t.report.cancel}
                </Button>
                <Button type="submit" disabled={submitting} className="flex-1">
                  {submitting && (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{t.report.submit}</span>
                </Button>
              </div>
            </form>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
