"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Edit3,
  Plus,
  RefreshCw,
  Trash2,
  Zap,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BoostModal } from "@/components/listings/BoostModal";
import { ListingCard } from "@/components/listings/ListingCard";
import { ListingGridSkeleton } from "@/components/listings/ListingSkeleton";
import { ApiClientError, bffFetch } from "@/lib/api/client";
import type {
  BoostOrderItem,
  ListingCardItem,
  ListingStatus,
} from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

const TABS: Array<{ key: ListingStatus; labelKey: keyof ReturnType<typeof useI18n>["t"]["profile"] }> = [
  { key: "active", labelKey: "tabActive" },
  { key: "sold", labelKey: "tabSold" },
  { key: "expired", labelKey: "tabExpired" },
  { key: "hidden", labelKey: "tabHidden" },
  { key: "draft", labelKey: "tabDraft" },
];

export default function MyListingsPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<ListingStatus>("active");
  const [items, setItems] = useState<ListingCardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauth, setUnauth] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [boostTarget, setBoostTarget] = useState<ListingCardItem | null>(null);
  const [boostOrders, setBoostOrders] = useState<BoostOrderItem[]>([]);
  const requestSeqRef = useRef(0);
  const activeTabRef = useRef<ListingStatus>(tab);
  activeTabRef.current = tab;

  const loadBoosts = useCallback(async () => {
    try {
      const data = await bffFetch<{ items: BoostOrderItem[] }>("me/boosts");
      setBoostOrders(data.items || []);
    } catch {
      // Non-critical secondary list
    }
  }, []);

  const load = useCallback(async (status: ListingStatus) => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    setUnauth(false);
    try {
      const data = await bffFetch<{ items: ListingCardItem[] }>(
        `me/listings/?status=${status}`
      );
      if (seq !== requestSeqRef.current) return;
      setItems(data.items || []);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      if (err instanceof ApiClientError && err.status === 401) {
        setUnauth(true);
      } else if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError("Failed to load listings.");
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void load(tab);
  }, [tab, load]);

  useEffect(() => {
    void loadBoosts();
  }, [loadBoosts]);

  async function doAction(id: string, action: "mark-sold" | "renew" | "delete") {
    if (action === "delete" && !window.confirm(t.listing.confirmDelete)) {
      return;
    }
    setBusyId(id);
    setError(null);
    try {
      if (action === "delete") {
        await bffFetch(`listings/${id}`, { method: "DELETE" });
      } else {
        await bffFetch(`listings/${id}/${action}`, { method: "POST", body: "{}" });
      }
      await load(activeTabRef.current);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  }

  if (unauth) {
    return (
      <div className="mx-auto max-w-md rounded-card border border-border bg-card p-6 text-center space-y-4">
        <h1 className="text-xl font-bold">{t.profile.myListingsTitle}</h1>
        <Button asChild>
          <Link href="/login">{t.nav.login}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-bold text-foreground">
          {t.profile.myListingsTitle}
        </h1>
        <Button asChild variant="cta">
          <Link href="/sell">
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>{t.nav.sell}</span>
          </Link>
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((tb) => (
          <button
            key={tb.key}
            type="button"
            onClick={() => setTab(tb.key)}
            className={cn(
              "inline-flex min-h-[44px] items-center rounded-chip px-4 py-1.5 text-sm font-semibold transition-colors",
              tab === tb.key
                ? "bg-primary text-primary-foreground"
                : "border border-border bg-card text-foreground hover:bg-muted"
            )}
          >
            {t.profile[tb.labelKey]}
          </button>
        ))}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <ListingGridSkeleton
          count={6}
          columnsClass="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        />
      ) : items.length === 0 ? (
        <div className="rounded-card border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          {t.profile.emptyListings}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => (
            <div key={item.id} className="flex flex-col gap-2">
              <ListingCard listing={item} showStatusBadge />
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm" className="flex-1">
                  <Link href={`/listings/${item.id}/edit`}>
                    <Edit3 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t.listing.edit}</span>
                  </Link>
                </Button>
                {item.status === "active" && (
                  <Button
                    type="button"
                    variant="cta"
                    size="sm"
                    onClick={() => setBoostTarget(item)}
                  >
                    <Zap className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t.boost.buttonLabel}</span>
                  </Button>
                )}
                {item.status === "active" && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busyId === item.id}
                    onClick={() => void doAction(item.id, "mark-sold")}
                    className="flex-1"
                  >
                    <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t.listing.markSold}</span>
                  </Button>
                )}
                {(item.status === "expired" || item.status === "active") && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyId === item.id}
                    onClick={() => void doAction(item.id, "renew")}
                  >
                    <RefreshCw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={t.listing.delete}
                  disabled={busyId === item.id}
                  onClick={() => void doAction(item.id, "delete")}
                  className="text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {boostOrders.length > 0 && (
        <section className="rounded-card border border-border bg-card p-4 sm:p-5 shadow-card space-y-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
            <Zap className="h-4 w-4 text-cta" strokeWidth={1.75} aria-hidden="true" />
            <span>{t.boost.myBoostsTitle}</span>
          </h2>
          <div className="divide-y divide-border">
            {boostOrders.map((order) => {
              const badgeVariant =
                order.status === "approved"
                  ? "verified"
                  : order.status === "pending"
                  ? "warning"
                  : order.status === "rejected" || order.status === "revoked"
                  ? "destructive"
                  : "muted";
              const statusLabel =
                order.status === "approved"
                  ? t.boost.statusApproved
                  : order.status === "pending"
                  ? t.boost.statusPending
                  : order.status === "rejected"
                  ? t.boost.statusRejected
                  : order.status === "revoked"
                  ? t.boost.statusRevoked
                  : t.boost.statusExpired;
              return (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {order.listing_title || order.listing_id}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {order.reference_code} • ${order.amount_usd} • {order.package_type}
                    </p>
                  </div>
                  <Badge variant={badgeVariant}>{statusLabel}</Badge>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <BoostModal
        listingId={boostTarget?.id || null}
        listingTitle={boostTarget?.title || ""}
        open={Boolean(boostTarget)}
        onOpenChange={(open) => {
          if (!open) setBoostTarget(null);
        }}
        onSubmitted={(order) => {
          setBoostOrders((prev) => [order, ...prev]);
        }}
      />
    </div>
  );
}
