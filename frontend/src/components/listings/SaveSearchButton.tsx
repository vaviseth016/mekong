"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bookmark, BookmarkCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiClientError, bffFetch } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/LanguageProvider";

interface SaveSearchButtonProps {
  queryParams: Record<string, string | undefined>;
  defaultName: string;
}

export function SaveSearchButton({
  queryParams,
  defaultName,
}: SaveSearchButtonProps) {
  const { t } = useI18n();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    if (saving || saved) return;
    setSaving(true);
    setError(null);
    const cleaned: Record<string, string> = {};
    for (const [k, v] of Object.entries(queryParams)) {
      if (v && String(v).trim() !== "") {
        cleaned[k] = String(v).trim();
      }
    }
    try {
      await bffFetch("me/saved-searches", {
        method: "POST",
        body: JSON.stringify({
          name: (defaultName || "Saved search").slice(0, 120),
          query_params: cleaned,
        }),
      });
      setSaved(true);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.push("/login");
        return;
      }
      setError(
        err instanceof ApiClientError ? err.message : "Could not save search."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <Button
        type="button"
        variant={saved ? "secondary" : "outline"}
        size="sm"
        disabled={saving || saved}
        onClick={handleSave}
        className="min-h-[44px]"
      >
        {saving ? (
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
        ) : saved ? (
          <BookmarkCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Bookmark className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        )}
        <span>
          {saving
            ? t.savedSearch.saving
            : saved
            ? t.savedSearch.saved
            : t.savedSearch.saveButton}
        </span>
      </Button>
      {error && (
        <span className="text-xs font-medium text-destructive">{error}</span>
      )}
    </div>
  );
}
