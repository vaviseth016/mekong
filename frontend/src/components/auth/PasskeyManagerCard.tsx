"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Cloud,
  KeyRound,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import {
  browserSupportsWebAuthn,
  startRegistration,
} from "@simplewebauthn/browser";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input, Label } from "@/components/ui/input";
import { ApiClientError, bffFetch } from "@/lib/api/client";
import type { PasskeyItem, PasskeyOptionsResponse } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";

export function PasskeyManagerCard() {
  const { t } = useI18n();
  const [supported, setSupported] = useState<boolean | null>(null);
  const [items, setItems] = useState<PasskeyItem[]>([]);
  const [deviceName, setDeviceName] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [registering, setRegistering] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PasskeyItem | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPasskeys = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await bffFetch<{ items: PasskeyItem[] }>("users/me/passkeys");
      setItems(res.items || []);
    } catch {
      // Leave empty silently if session expired
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    setSupported(browserSupportsWebAuthn());
    void loadPasskeys();
  }, [loadPasskeys]);

  async function handleAddPasskey() {
    setRegistering(true);
    setMsg(null);
    setError(null);
    try {
      const opts = await bffFetch<PasskeyOptionsResponse>(
        "users/me/passkeys/register/options",
        { method: "POST", body: "{}" }
      );
      const credential = await startRegistration({
        optionsJSON: opts.options as unknown as Parameters<
          typeof startRegistration
        >[0]["optionsJSON"],
      });
      await bffFetch<PasskeyItem>("users/me/passkeys/register/verify", {
        method: "POST",
        body: JSON.stringify({
          challenge_id: opts.challenge_id,
          credential,
          device_name: deviceName.trim(),
        }),
      });
      setDeviceName("");
      setMsg(t.passkey.addedSuccess);
      await loadPasskeys();
    } catch (err) {
      const e = err as { name?: string; message?: string };
      if (e?.name === "NotAllowedError" || e?.name === "AbortError") {
        setError(t.passkey.cancelled);
      } else if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError(e?.message || t.passkey.registerFailed);
      }
    } finally {
      setRegistering(false);
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    setMsg(null);
    setError(null);
    try {
      await bffFetch(`users/me/passkeys/${id}`, { method: "DELETE" });
      setItems((prev) => prev.filter((item) => item.id !== id));
      setMsg(t.passkey.deletedSuccess);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Could not delete passkey."
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="rounded-card border border-border bg-card p-5 shadow-card space-y-4">
      <div className="space-y-1">
        <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
          <KeyRound className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
          <span>{t.passkey.managerTitle}</span>
        </h2>
        <p className="text-sm text-muted-foreground khmer-safe">
          {t.passkey.managerDesc}
        </p>
      </div>

      {supported === false ? (
        <Alert>
          <AlertDescription className="khmer-safe">
            {t.passkey.unsupported}
          </AlertDescription>
        </Alert>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1 min-w-0">
            <Label htmlFor="passkey-device-name">{t.passkey.deviceNameLabel}</Label>
            <Input
              id="passkey-device-name"
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder={t.passkey.deviceNamePlaceholder}
              maxLength={80}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            className="min-h-[44px] shrink-0"
            onClick={() => void handleAddPasskey()}
            disabled={registering || supported === null}
          >
            {registering ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{registering ? t.passkey.adding : t.passkey.addButton}</span>
          </Button>
        </div>
      )}

      {msg && (
        <Alert variant="verified">
          <AlertDescription>{msg}</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {loadingList ? (
        <div className="flex items-center justify-center py-4 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
        </div>
      ) : items.length === 0 ? (
        <p className="rounded-btn border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
          {t.passkey.empty}
        </p>
      ) : (
        <div className="divide-y divide-border">
          {items.map((pk) => (
            <div
              key={pk.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-1 last:pb-0"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-foreground">
                    {pk.device_name}
                  </span>
                  {pk.backed_up && (
                    <Badge variant="verified">
                      <Cloud className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                      <span>{t.passkey.syncedBadge}</span>
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {t.passkey.createdLabel}:{" "}
                  {new Date(pk.created_at).toLocaleDateString()} •{" "}
                  {t.passkey.lastUsedLabel}:{" "}
                  {pk.last_used_at
                    ? new Date(pk.last_used_at).toLocaleString()
                    : t.passkey.neverUsed}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={t.passkey.deleteLabel}
                disabled={deletingId === pk.id}
                onClick={() => setDeleteTarget(pk)}
                className="min-h-[44px] min-w-[44px] text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deletingId) setDeleteTarget(null);
        }}
        title={t.confirm.deletePasskeyTitle}
        description={t.confirm.deletePasskeyDesc}
        variant="destructive"
        confirmLabel={t.passkey.deleteLabel}
        cancelLabel={t.confirm.cancel}
        loading={Boolean(deleteTarget && deletingId === deleteTarget.id)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await handleDelete(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </section>
  );
}
