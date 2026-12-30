"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  Ban,
  Bell,
  CheckCircle2,
  ClipboardList,
  Flag,
  LayoutDashboard,
  Link2,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  Shield,
  Trash2,
  XCircle,
  Zap,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { bffFetch, localizeApiError } from "@/lib/api/client";
import type {
  AdminAuditLogItem,
  AdminBlocklistItem,
  AdminIntegrationsStatus,
  AdminOverview,
  AdminReportItem,
  BoostOrderItem,
  PrivateUser,
} from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

type AdminTab = "overview" | "reports" | "boosts" | "blocklist";

interface AdminDashboardClientProps {
  adminUser: PrivateUser;
}

export function AdminDashboardClient({ adminUser }: AdminDashboardClientProps) {
  const { lang, t } = useI18n();
  const [tab, setTab] = useState<AdminTab>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [integrations, setIntegrations] = useState<AdminIntegrationsStatus | null>(null);
  const [integrationMsg, setIntegrationMsg] = useState<string | null>(null);
  const [integrationBusy, setIntegrationBusy] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogItem[]>([]);
  const [reports, setReports] = useState<AdminReportItem[]>([]);
  const [boosts, setBoosts] = useState<BoostOrderItem[]>([]);
  const [blocklist, setBlocklist] = useState<AdminBlocklistItem[]>([]);

  const [actionReasons, setActionReasons] = useState<Record<string, string>>({});
  const [blockType, setBlockType] = useState("phone");
  const [blockValue, setBlockValue] = useState("");
  const [blockReason, setBlockReason] = useState("");
  const [addingBlock, setAddingBlock] = useState(false);

  const loadTab = useCallback(async (target: AdminTab) => {
    setLoading(true);
    setError(null);
    try {
      if (target === "overview") {
        const [ov, logs, ints] = await Promise.all([
          bffFetch<AdminOverview>("admin/overview"),
          bffFetch<{ items: AdminAuditLogItem[] }>("admin/audit-logs?limit=100"),
          bffFetch<AdminIntegrationsStatus>("admin/integrations/status").catch(() => null),
        ]);
        setOverview(ov);
        setAuditLogs(logs.items || []);
        setIntegrations(ints);
      } else if (target === "reports") {
        const res = await bffFetch<{ items: AdminReportItem[] }>(
          "admin/reports?status=open"
        );
        setReports(res.items || []);
      } else if (target === "boosts") {
        const res = await bffFetch<{ items: BoostOrderItem[] }>(
          "admin/boosts?status=pending"
        );
        setBoosts(res.items || []);
      } else if (target === "blocklist") {
        const res = await bffFetch<{ items: AdminBlocklistItem[] }>(
          "admin/blocklist"
        );
        setBlocklist(res.items || []);
      }
    } catch (err) {
      setError(localizeApiError(err, lang, "Failed to load admin data."));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  async function handleIntegrationAction(
    actionKey: "webhook" | "alert" | "email",
    endpoint: string,
    successMessage: string
  ) {
    setIntegrationBusy(actionKey);
    setIntegrationMsg(null);
    setError(null);
    try {
      await bffFetch(endpoint, { method: "POST", body: "{}" });
      setIntegrationMsg(successMessage);
    } catch (err) {
      setError(localizeApiError(err, lang, "Integration action failed."));
    } finally {
      setIntegrationBusy(null);
    }
  }

  useEffect(() => {
    void loadTab(tab);
  }, [tab, loadTab]);

  async function handleReportAction(
    listingId: string,
    reportId: string,
    action: "restore" | "hide" | "remove" | "suspend_seller"
  ) {
    setBusyId(reportId);
    setError(null);
    try {
      await bffFetch(`admin/listings/${listingId}/action`, {
        method: "POST",
        body: JSON.stringify({
          action,
          reason: (actionReasons[reportId] || "").trim(),
          block_seller_contacts: action === "suspend_seller",
        }),
      });
      await loadTab("reports");
    } catch (err) {
      setError(localizeApiError(err, lang, "Action failed."));
    } finally {
      setBusyId(null);
    }
  }

  async function handleBoostAction(
    orderId: string,
    action: "approve" | "reject"
  ) {
    setBusyId(orderId);
    setError(null);
    try {
      await bffFetch(`admin/boosts/${orderId}/action`, {
        method: "POST",
        body: JSON.stringify({
          action,
          reason: (actionReasons[orderId] || "").trim(),
        }),
      });
      await loadTab("boosts");
    } catch (err) {
      setError(localizeApiError(err, lang, "Boost review failed."));
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddBlock(e: FormEvent) {
    e.preventDefault();
    if (!blockValue.trim()) return;
    setAddingBlock(true);
    setError(null);
    try {
      await bffFetch("admin/blocklist", {
        method: "POST",
        body: JSON.stringify({
          identifier_type: blockType,
          value: blockValue.trim(),
          reason: blockReason.trim(),
        }),
      });
      setBlockValue("");
      setBlockReason("");
      await loadTab("blocklist");
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not add blocklist item."));
    } finally {
      setAddingBlock(false);
    }
  }

  async function handleRemoveBlock(blockId: string) {
    setBusyId(blockId);
    setError(null);
    try {
      await bffFetch(`admin/blocklist/${blockId}`, { method: "DELETE" });
      setBlocklist((prev) => prev.filter((item) => item.id !== blockId));
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not remove item."));
    } finally {
      setBusyId(null);
    }
  }

  const tabs: Array<{ key: AdminTab; label: string; icon: React.ReactNode }> = [
    {
      key: "overview",
      label: t.admin.tabOverview,
      icon: <LayoutDashboard className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />,
    },
    {
      key: "reports",
      label: t.admin.tabReports,
      icon: <Flag className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />,
    },
    {
      key: "boosts",
      label: t.admin.tabBoosts,
      icon: <Zap className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />,
    },
    {
      key: "blocklist",
      label: t.admin.tabBlocklist,
      icon: <Ban className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <Shield className="h-6 w-6 text-primary" strokeWidth={1.75} aria-hidden="true" />
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">
            {t.admin.title}
          </h1>
          <Badge variant="outline">{adminUser.role}</Badge>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void loadTab(tab)}
          disabled={loading}
        >
          <RefreshCw
            className={cn("h-4 w-4", loading && "animate-spin")}
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>{t.admin.refresh}</span>
        </Button>
      </div>

      <nav
        aria-label={t.admin.title}
        className="flex flex-wrap gap-2"
      >
        {tabs.map((tb) => (
          <button
            key={tb.key}
            type="button"
            onClick={() => setTab(tb.key)}
            aria-pressed={tab === tb.key}
            className={cn(
              "inline-flex min-h-[44px] items-center gap-1.5 rounded-chip px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors",
              tab === tb.key
                ? "bg-primary text-primary-foreground"
                : "border border-border bg-card text-foreground hover:bg-muted"
            )}
          >
            {tb.icon}
            <span>{tb.label}</span>
          </button>
        ))}
      </nav>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-card border border-border bg-card py-12 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" strokeWidth={1.75} aria-hidden="true" />
        </div>
      ) : tab === "overview" ? (
        <div className="space-y-5">
          {overview && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: t.admin.kpiActiveListings, value: overview.active_listings },
                { label: t.admin.kpiOpenReports, value: overview.open_reports },
                { label: t.admin.kpiPendingBoosts, value: overview.pending_boosts },
                { label: t.admin.kpiRevenue, value: `$${overview.approved_boost_revenue_usd}` },
                { label: t.admin.kpiUsers, value: overview.total_users },
                { label: t.admin.kpiVerifiedPhone, value: overview.verified_phone_users },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-card border border-border bg-card p-3.5 shadow-card"
                >
                  <p className="text-xs font-medium text-muted-foreground">
                    {kpi.label}
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-foreground tabular-nums">
                    {kpi.value}
                  </p>
                </div>
              ))}
            </div>
          )}

          {integrations && (
            <section className="rounded-card border border-border bg-card p-4 sm:p-5 shadow-card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
                  <Link2 className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
                  <span>{t.admin.integrationsTitle}</span>
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-btn border border-border bg-muted/30 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Mail className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t.admin.emailService}</span>
                    </span>
                    <Badge variant={integrations.email_configured ? "verified" : "warning"}>
                      {integrations.email_configured ? t.admin.statusReady : t.admin.statusNotConfigured}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground break-all">
                    {integrations.email_backend}
                    {integrations.default_from_email ? ` • ${integrations.default_from_email}` : ""}
                  </p>
                </div>

                <div className="rounded-btn border border-border bg-muted/30 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Send className="h-3.5 w-3.5 text-telegram" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t.admin.telegramBot}</span>
                    </span>
                    <Badge variant={integrations.telegram_bot_configured ? "verified" : "warning"}>
                      {integrations.telegram_bot_configured ? t.admin.statusReady : t.admin.statusNotConfigured}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground break-all">
                    {integrations.telegram_bot_username ? `@${integrations.telegram_bot_username}` : "—"}
                  </p>
                </div>

                <div className="rounded-btn border border-border bg-muted/30 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Bell className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t.admin.adminAlerts}</span>
                    </span>
                    <Badge
                      variant={
                        integrations.admin_alert_backend === "telegram" &&
                        integrations.admin_telegram_chat_id_set
                          ? "verified"
                          : "warning"
                      }
                    >
                      {integrations.admin_alert_backend === "telegram" &&
                      integrations.admin_telegram_chat_id_set
                        ? t.admin.statusReady
                        : t.admin.statusNotConfigured}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {integrations.admin_alert_backend}
                  </p>
                </div>
              </div>

              {integrationMsg && (
                <Alert variant="verified">
                  <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                  <AlertDescription className="khmer-safe">{integrationMsg}</AlertDescription>
                </Alert>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!integrations.telegram_bot_configured || integrationBusy !== null}
                  onClick={() =>
                    void handleIntegrationAction(
                      "webhook",
                      "admin/telegram/setup-webhook",
                      t.admin.webhookRegisteredMsg
                    )
                  }
                >
                  {integrationBusy === "webhook" && (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{t.admin.setupWebhookBtn}</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={
                    integrations.admin_alert_backend !== "telegram" ||
                    !integrations.admin_telegram_chat_id_set ||
                    integrationBusy !== null
                  }
                  onClick={() =>
                    void handleIntegrationAction(
                      "alert",
                      "admin/telegram/test-alert",
                      t.admin.testAlertSentMsg
                    )
                  }
                >
                  {integrationBusy === "alert" && (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{t.admin.testAlertBtn}</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!integrations.email_configured || integrationBusy !== null}
                  onClick={() =>
                    void handleIntegrationAction(
                      "email",
                      "admin/email/test",
                      t.admin.testEmailSentMsg
                    )
                  }
                >
                  {integrationBusy === "email" && (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{t.admin.testEmailBtn}</span>
                </Button>
              </div>
            </section>
          )}

          <section className="rounded-card border border-border bg-card p-4 sm:p-5 shadow-card space-y-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
              <ClipboardList className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.admin.auditLogsTitle}</span>
            </h2>
            {auditLogs.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.admin.noLogs}</p>
            ) : (
              <div className="divide-y divide-border">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline">{log.action}</Badge>
                        <span className="font-semibold text-foreground">
                          {log.actor_name}
                        </span>
                      </div>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {new Date(log.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground break-all">
                      {log.target_type}: {log.target_id}
                      {log.reason ? ` — ${log.reason}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : tab === "reports" ? (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <div className="rounded-card border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              {t.admin.noReports}
            </div>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-card border border-border bg-card p-4 shadow-card space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <Link
                      href={`/l/${rep.listing_id}`}
                      className="text-sm font-bold text-primary hover:underline"
                    >
                      {rep.listing_title}
                    </Link>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="warning">{rep.reason}</Badge>
                      <Badge variant="muted">{rep.listing_status}</Badge>
                    </div>
                    {rep.details && (
                      <p className="text-sm text-muted-foreground khmer-safe">
                        {rep.details}
                      </p>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                    {new Date(rep.created_at).toLocaleString()}
                  </span>
                </div>

                <Input
                  value={actionReasons[rep.id] || ""}
                  onChange={(e) =>
                    setActionReasons((prev) => ({
                      ...prev,
                      [rep.id]: e.target.value,
                    }))
                  }
                  placeholder={t.admin.reasonPlaceholder}
                />

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busyId === rep.id}
                    onClick={() =>
                      void handleReportAction(rep.listing_id, rep.id, "restore")
                    }
                  >
                    {t.admin.actionRestore}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyId === rep.id}
                    onClick={() =>
                      void handleReportAction(rep.listing_id, rep.id, "hide")
                    }
                  >
                    {t.admin.actionHide}
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={busyId === rep.id}
                    onClick={() =>
                      void handleReportAction(rep.listing_id, rep.id, "remove")
                    }
                  >
                    {t.admin.actionRemove}
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={busyId === rep.id}
                    onClick={() =>
                      void handleReportAction(
                        rep.listing_id,
                        rep.id,
                        "suspend_seller"
                      )
                    }
                  >
                    {t.admin.actionSuspend}
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === "boosts" ? (
        <div className="space-y-3">
          {boosts.length === 0 ? (
            <div className="rounded-card border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              {t.admin.noBoosts}
            </div>
          ) : (
            boosts.map((order) => (
              <div
                key={order.id}
                className="rounded-card border border-border bg-card p-4 shadow-card space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-base font-extrabold text-foreground tabular-nums">
                      {order.reference_code}{" "}
                      <span className="text-price">(${order.amount_usd})</span>
                    </p>
                    <p className="text-sm font-semibold text-foreground">
                      {order.listing_title || order.listing_id}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {order.seller_name} • {order.package_type}
                    </p>
                  </div>
                  <Badge variant="warning">{order.status}</Badge>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-muted-foreground">
                    {t.admin.slipPreview}
                  </p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/bff/admin/boosts/${order.id}/slip`}
                    alt={`${t.admin.slipPreview} ${order.reference_code}`}
                    className="max-h-72 w-auto rounded-btn border border-border bg-muted object-contain"
                  />
                </div>

                <Input
                  value={actionReasons[order.id] || ""}
                  onChange={(e) =>
                    setActionReasons((prev) => ({
                      ...prev,
                      [order.id]: e.target.value,
                    }))
                  }
                  placeholder={t.admin.reasonPlaceholder}
                />

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyId === order.id}
                    onClick={() => void handleBoostAction(order.id, "approve")}
                  >
                    <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t.admin.actionApprove}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={busyId === order.id}
                    onClick={() => void handleBoostAction(order.id, "reject")}
                  >
                    <XCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t.admin.actionReject}</span>
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <form
            onSubmit={handleAddBlock}
            className="rounded-card border border-border bg-card p-4 shadow-card space-y-3"
          >
            <h2 className="text-base font-bold text-foreground">
              {t.admin.addBlockTitle}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label htmlFor="blk-type">{t.admin.blockType}</Label>
                <Select
                  id="blk-type"
                  value={blockType}
                  onChange={(e) => setBlockType(e.target.value)}
                >
                  <option value="phone">phone</option>
                  <option value="telegram">telegram</option>
                  <option value="email">email</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="blk-value">{t.admin.blockValue}</Label>
                <Input
                  id="blk-value"
                  value={blockValue}
                  onChange={(e) => setBlockValue(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label htmlFor="blk-reason">{t.admin.blockReason}</Label>
                <Input
                  id="blk-reason"
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                />
              </div>
            </div>
            <Button type="submit" disabled={addingBlock}>
              {addingBlock && (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{t.admin.addBlockBtn}</span>
            </Button>
          </form>

          {blocklist.length === 0 ? (
            <div className="rounded-card border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              {t.admin.noBlocklist}
            </div>
          ) : (
            <div className="rounded-card border border-border bg-card divide-y divide-border shadow-card">
              {blocklist.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-4"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline">{item.identifier_type}</Badge>
                      <span className="text-sm font-bold text-foreground tabular-nums break-all">
                        {item.value_normalized}
                      </span>
                    </div>
                    {item.reason && (
                      <p className="text-xs text-muted-foreground">{item.reason}</p>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busyId === item.id}
                    onClick={() => void handleRemoveBlock(item.id)}
                    className="text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t.admin.removeBlockBtn}</span>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
