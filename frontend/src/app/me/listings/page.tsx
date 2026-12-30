"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Edit3,
  Eye,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Zap,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { BoostModal } from "@/components/listings/BoostModal";
import { ListingCard } from "@/components/listings/ListingCard";
import { ListingGridSkeleton } from "@/components/listings/ListingSkeleton";
import { ApiClientError, bffFetch, localizeApiError } from "@/lib/api/client";
import type {
  AccountSummary,
  BoostOrderItem,
  ListingCardItem,
  ListingStatus,
} from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

const TABS: Array<{
  key: ListingStatus;
  labelKey: keyof ReturnType<typeof useI18n>["t"]["profile"];
  summaryKey: keyof AccountSummary;
}> = [
  { key: "active", labelKey: "tabActive", summaryKey: "active_listings" },
  { key: "sold", labelKey: "tabSold", summaryKey: "sold_listings" },
  { key: "expired", labelKey: "tabExpired", summaryKey: "expired_listings" },
  { key: "hidden", labelKey: "tabHidden", summaryKey: "hidden_listings" },
  { key: "draft", labelKey: "tabDraft", summaryKey: "draft_listings" },
];

export default function MyListingsPage() {
  const { lang, t } = useI18n();
  const [tab, setTab] = useState<ListingStatus>("active");
  const [items, setItems] = useState<ListingCardItem[]>([]);
  const [summary, setSummary] = useState<AccountSummary | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [unauth, setUnauth] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ListingCardItem | null>(null);
  const [boostTarget, setBoostTarget] = useState<ListingCardItem | null>(null);
  const [boostOrders, setBoostOrders] = useState<BoostOrderItem[]>([]);
  const requestSeqRef = useRef(0);
  const activeTabRef = useRef<ListingStatus>(tab);
  activeTabRef.current = tab;

  const loadMeta = useCallback(async () => {
    const [sumRes, boostRes] = await Promise.all([
      bffFetch<AccountSummary>("users/me/summary").catch(() => null),
      bffFetch<{ items: BoostOrderItem[] }>("me/boosts").catch(() => ({
        items: [],
      })),
    ]);
    if (sumRes) setSummary(sumRes);
    setBoostOrders(boostRes.items || []);
  }, []);

  const load = useCallback(
    async (status: ListingStatus) => {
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
        } else {
          setError(localizeApiError(err, lang, "Failed to load listings."));
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [lang]
  );

  useEffect(() => {
    void load(tab);
  }, [tab, load]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.short_code.toLowerCase().includes(q)
    );
  }, [items, searchQuery]);

  async function doAction(id: string, action: "mark-sold" | "renew" | "delete") {
    setBusyId(id);
    setError(null);
    try {
      if (action === "delete") {
        await bffFetch(`listings/${id}`, { method: "DELETE" });
      } else {
        await bffFetch(`listings/${id}/${action}`, { method: "POST", body: "{}" });
      }
      await Promise.all([load(activeTabRef.current), loadMeta()]);
    } catch (err) {
      setError(localizeApiError(err, lang, "Action failed."));
    } finally {
      setBusyId(null);
    }
  }

  function formatPackageName(code: string): string {
    if (code === "home_featured") {
      return lang === "km" ? "ពិសេសលើទំព័រដើម (7 ថ្ងៃ)" : "Home Featured (7d)";
    }
    if (code === "category_featured") {
      return lang === "km" ? "ពិសេសក្នុងប្រភេទ (7 ថ្ងៃ)" : "Category Featured (7d)";
    }
    if (code === "top_bump") {
      return lang === "km" ? "រុញឡើងកំពូល Feed" : "Top Bump";
    }
    return code;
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

      {/* Seller KPI bar */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-card border border-border bg-card p-3.5 shadow-card">
            <p className="text-xs font-medium text-muted-foreground">{t.profile.tabActive}</p>
            <p className="mt-1 text-xl font-extrabold text-primary tabular-nums">
              {summary.active_listings}
            </p>
          </div>
          <div className="rounded-card border border-border bg-card p-3.5 shadow-card">
            <p className="text-xs font-medium text-muted-foreground">{t.profile.tabSold}</p>
            <p className="mt-1 text-xl font-extrabold text-foreground tabular-nums">
              {summary.sold_listings}
            </p>
          </div>
          <div className="rounded-card border border-border bg-card p-3.5 shadow-card">
            <p className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <Eye className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.profile.totalViews}</span>
            </p>
            <p className="mt-1 text-xl font-extrabold text-foreground tabular-nums">
              {summary.total_views.toLocaleString()}
            </p>
          </div>
          <div className="rounded-card border border-border bg-card p-3.5 shadow-card">
            <p className="text-xs font-medium text-muted-foreground">{t.profile.quotaLabel}</p>
            <p className="mt-1 text-xl font-extrabold text-foreground tabular-nums">
              {summary.daily_quota_used}/{summary.daily_quota_limit}
            </p>
          </div>
        </div>
      )}

      {/* Status tabs with counts + quick search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {TABS.map((tb) => {
            const count = summary ? summary[tb.summaryKey] : null;
            return (
              <button
                key={tb.key}
                type="button"
                aria-label={t.profile[tb.labelKey]}
                onClick={() => setTab(tb.key)}
                className={cn(
                  "inline-flex min-h-[44px] items-center gap-1.5 rounded-chip px-3.5 py-1.5 text-sm font-semibold transition-colors",
                  tab === tb.key
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-card text-foreground hover:bg-muted"
                )}
              >
                <span>{t.profile[tb.labelKey]}</span>
                {typeof count === "number" && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums leading-none",
                      tab === tb.key
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.profile.searchMyListings}
            className="pl-9"
          />
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription className="khmer-safe">{error}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <ListingGridSkeleton
          count={6}
          columnsClass="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        />
      ) : filteredItems.length === 0 ? (
        <div className="rounded-card border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          {t.profile.emptyListings}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => (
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
                    title={t.listing.renew}
                    aria-label={t.listing.renew}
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
                  onClick={() => setDeleteTarget(item)}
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
                    {order.listing_canonical_path ? (
                      <Link
                        href={order.listing_canonical_path}
                        className="block truncate text-sm font-semibold text-primary hover:underline"
                      >
                        {order.listing_title || order.listing_id}
                      </Link>
                    ) : (
                      <p className="truncate text-sm font-semibold text-foreground">
                        {order.listing_title || order.listing_id}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {order.reference_code} • ${order.amount_usd} •{" "}
                      {formatPackageName(order.package_type)}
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !busyId) setDeleteTarget(null);
        }}
        title={t.confirm.deleteListingTitle}
        description={t.confirm.deleteListingDesc}
        variant="destructive"
        confirmLabel={t.listing.delete}
        cancelLabel={t.confirm.cancel}
        loading={Boolean(deleteTarget && busyId === deleteTarget.id)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await doAction(deleteTarget.id, "delete");
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
