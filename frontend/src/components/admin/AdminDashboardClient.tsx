"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  BadgeCheck,
  Ban,
  Bell,
  CheckCircle2,
  ClipboardList,
  Crown,
  Flag,
  FolderTree,
  LayoutDashboard,
  Link2,
  Loader2,
  Mail,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CustomSelect } from "@/components/ui/custom-select";
import { FieldError, Input, Label } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { CATEGORY_ICON_OPTIONS, CategoryIcon } from "@/components/listings/CategoryIcon";
import { bffFetch, localizeApiError } from "@/lib/api/client";
import type {
  AdminAuditLogItem,
  AdminBlocklistItem,
  AdminCategoryItem,
  AdminIntegrationsStatus,
  AdminListingItem,
  AdminOverview,
  AdminReportItem,
  AdminUserItem,
  BoostOrderItem,
  PrivateUser,
} from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { cn, formatJoinedDate } from "@/lib/utils";

type AdminTab =
  | "overview"
  | "users"
  | "listings"
  | "categories"
  | "reports"
  | "boosts"
  | "blocklist";

interface AdminDashboardClientProps {
  adminUser: PrivateUser;
}

export function AdminDashboardClient({ adminUser }: AdminDashboardClientProps) {
  const { lang, t } = useI18n();
  const isSuperAdmin = adminUser.role === "admin";
  const [tab, setTab] = useState<AdminTab>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [integrations, setIntegrations] = useState<AdminIntegrationsStatus | null>(null);
  const [integrationBusy, setIntegrationBusy] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogItem[]>([]);
  const [logSearch, setLogSearch] = useState("");

  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("all");
  const [userStatusFilter, setUserStatusFilter] = useState("all");

  const [listings, setListings] = useState<AdminListingItem[]>([]);
  const [listingSearch, setListingSearch] = useState("");
  const [listingStatusFilter, setListingStatusFilter] = useState("all");

  const [reports, setReports] = useState<AdminReportItem[]>([]);
  const [reportStatusFilter, setReportStatusFilter] = useState("open");

  const [boosts, setBoosts] = useState<BoostOrderItem[]>([]);
  const [boostStatusFilter, setBoostStatusFilter] = useState("pending");

  const [blocklist, setBlocklist] = useState<AdminBlocklistItem[]>([]);
  const [actionReasons, setActionReasons] = useState<Record<string, string>>({});
  const [blockType, setBlockType] = useState("phone");
  const [blockValue, setBlockValue] = useState("");
  const [blockReason, setBlockReason] = useState("");
  const [addingBlock, setAddingBlock] = useState(false);

  const [adminCategories, setAdminCategories] = useState<AdminCategoryItem[]>([]);
  const [catDrawerOpen, setCatDrawerOpen] = useState(false);
  const [catSearch, setCatSearch] = useState("");
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catNameKm, setCatNameKm] = useState("");
  const [catNameEn, setCatNameEn] = useState("");
  const [catSlug, setCatSlug] = useState("");
  const [catParentId, setCatParentId] = useState("");
  const [catIcon, setCatIcon] = useState("grid");
  const [catSortOrder, setCatSortOrder] = useState("0");
  const [catActive, setCatActive] = useState(true);
  const [savingCat, setSavingCat] = useState(false);
  const [catFieldErrors, setCatFieldErrors] = useState<{ nameKm?: string; nameEn?: string }>({});
  const [blockFieldErrors, setBlockFieldErrors] = useState<{ value?: string }>({});
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    variant: "default" | "destructive";
    confirmLabel?: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const loadTab = useCallback(
    async (target: AdminTab) => {
      setLoading(true);
      setError(null);
      try {
        if (target === "overview") {
          const qs = logSearch.trim()
            ? `&q=${encodeURIComponent(logSearch.trim())}`
            : "";
          const [ov, logs, ints] = await Promise.all([
            bffFetch<AdminOverview>("admin/overview"),
            bffFetch<{ items: AdminAuditLogItem[] }>(`admin/audit-logs?limit=100${qs}`),
            bffFetch<AdminIntegrationsStatus>("admin/integrations/status").catch(() => null),
          ]);
          setOverview(ov);
          setAuditLogs(logs.items || []);
          setIntegrations(ints);
        } else if (target === "users") {
          const params = new URLSearchParams();
          if (userSearch.trim()) params.set("q", userSearch.trim());
          params.set("role", userRoleFilter);
          params.set("status", userStatusFilter);
          const res = await bffFetch<{ items: AdminUserItem[] }>(
            `admin/users?${params.toString()}`
          );
          setUsers(res.items || []);
        } else if (target === "listings") {
          const params = new URLSearchParams();
          if (listingSearch.trim()) params.set("q", listingSearch.trim());
          params.set("status", listingStatusFilter);
          const res = await bffFetch<{ items: AdminListingItem[] }>(
            `admin/listings?${params.toString()}`
          );
          setListings(res.items || []);
        } else if (target === "reports") {
          const res = await bffFetch<{ items: AdminReportItem[] }>(
            `admin/reports?status=${encodeURIComponent(reportStatusFilter)}`
          );
          setReports(res.items || []);
        } else if (target === "boosts") {
          const res = await bffFetch<{ items: BoostOrderItem[] }>(
            `admin/boosts?status=${encodeURIComponent(boostStatusFilter)}`
          );
          setBoosts(res.items || []);
        } else if (target === "blocklist") {
          const res = await bffFetch<{ items: AdminBlocklistItem[] }>("admin/blocklist");
          setBlocklist(res.items || []);
        } else if (target === "categories") {
          const res = await bffFetch<{ items: AdminCategoryItem[] }>("admin/categories");
          setAdminCategories(res.items || []);
        }
      } catch (err) {
        setError(localizeApiError(err, lang, "Failed to load admin data."));
      } finally {
        setLoading(false);
      }
    },
    [
      lang,
      logSearch,
      userSearch,
      userRoleFilter,
      userStatusFilter,
      listingSearch,
      listingStatusFilter,
      reportStatusFilter,
      boostStatusFilter,
    ]
  );

  useEffect(() => {
    void loadTab(tab);
  }, [tab, userRoleFilter, userStatusFilter, listingStatusFilter, reportStatusFilter, boostStatusFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleIntegrationAction(
    actionKey: "webhook" | "alert" | "email",
    endpoint: string,
    msg: string
  ) {
    setIntegrationBusy(actionKey);
    setSuccessMsg(null);
    setError(null);
    try {
      await bffFetch(endpoint, { method: "POST", body: "{}" });
      setSuccessMsg(msg);
    } catch (err) {
      setError(localizeApiError(err, lang, "Integration action failed."));
    } finally {
      setIntegrationBusy(null);
    }
  }

  function resetCategoryForm() {
    setEditingCatId(null);
    setCatNameKm("");
    setCatNameEn("");
    setCatSlug("");
    setCatParentId("");
    setCatIcon("grid");
    setCatSortOrder("0");
    setCatActive(true);
    setCatFieldErrors({});
  }

  function openCreateCategory() {
    resetCategoryForm();
    setSuccessMsg(null);
    setError(null);
    setCatDrawerOpen(true);
  }

  async function handleSaveCategory(e: FormEvent) {
    e.preventDefault();
    const nextErrors: { nameKm?: string; nameEn?: string } = {};
    if (!catNameKm.trim()) nextErrors.nameKm = t.validation.required;
    if (!catNameEn.trim()) nextErrors.nameEn = t.validation.required;
    if (Object.keys(nextErrors).length > 0) {
      setCatFieldErrors(nextErrors);
      const focusId = nextErrors.nameKm ? "cat-name-km" : "cat-name-en";
      window.document.getElementById(focusId)?.focus();
      return;
    }
    setCatFieldErrors({});
    setSavingCat(true);
    setSuccessMsg(null);
    setError(null);
    try {
      const payload = {
        name_km: catNameKm.trim(),
        name_en: catNameEn.trim(),
        slug: catSlug.trim(),
        icon: catIcon,
        sort_order: Number.parseInt(catSortOrder, 10) || 0,
        is_active: catActive,
        ...(editingCatId
          ? catParentId
            ? { parent_id: catParentId }
            : { clear_parent: true }
          : { parent_id: catParentId || null }),
      };
      if (editingCatId) {
        await bffFetch(`admin/categories/${editingCatId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setSuccessMsg(t.admin.catUpdated);
      } else {
        await bffFetch("admin/categories", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSuccessMsg(t.admin.catCreated);
      }
      resetCategoryForm();
      setCatDrawerOpen(false);
      await loadTab("categories");
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not save category."));
    } finally {
      setSavingCat(false);
    }
  }

  function startEditCategory(cat: AdminCategoryItem) {
    setEditingCatId(cat.id);
    setCatNameKm(cat.name_km);
    setCatNameEn(cat.name_en);
    setCatSlug(cat.slug);
    setCatParentId(cat.parent_id || "");
    setCatIcon(cat.icon || "grid");
    setCatSortOrder(String(cat.sort_order ?? 0));
    setCatActive(cat.is_active);
    setCatFieldErrors({});
    setSuccessMsg(null);
    setError(null);
    setCatDrawerOpen(true);
  }

  function requestToggleCategoryActive(cat: AdminCategoryItem) {
    setPendingConfirm({
      title: cat.is_active ? t.confirm.disableCatTitle : t.confirm.enableCatTitle,
      description: cat.is_active ? t.confirm.disableCatDesc : t.confirm.enableCatDesc,
      variant: cat.is_active ? "destructive" : "default",
      confirmLabel: cat.is_active ? t.admin.catDisableBtn : t.admin.catEnableBtn,
      onConfirm: () => handleToggleCategoryActive(cat),
    });
  }

  function requestUserStatus(userId: string, action: "suspend" | "unsuspend") {
    setPendingConfirm({
      title: action === "suspend" ? t.confirm.suspendUserTitle : t.confirm.unsuspendUserTitle,
      description: action === "suspend" ? t.confirm.suspendUserDesc : t.confirm.unsuspendUserDesc,
      variant: action === "suspend" ? "destructive" : "default",
      confirmLabel: action === "suspend" ? t.admin.suspendBtn : t.admin.unsuspendBtn,
      onConfirm: () => handleUserStatus(userId, action),
    });
  }

  function requestUserRole(userId: string, currentRole: string, nextRole: string) {
    if (nextRole === currentRole) return;
    setPendingConfirm({
      title: t.confirm.changeRoleTitle,
      description: t.confirm.changeRoleDesc.replace("{role}", nextRole),
      variant: "default",
      confirmLabel: t.confirm.confirm,
      onConfirm: () => handleUserRole(userId, nextRole),
    });
  }

  function requestListingModeration(
    busyKey: string,
    listingId: string,
    action: "hide" | "remove" | "restore",
    refreshTab: "listings" | "reports"
  ) {
    if (action === "restore") {
      void handleListingAction(busyKey, listingId, action, refreshTab);
      return;
    }
    setPendingConfirm({
      title: action === "remove" ? t.confirm.removeListingTitle : t.confirm.hideListingTitle,
      description: action === "remove" ? t.confirm.removeListingDesc : t.confirm.hideListingDesc,
      variant: action === "remove" ? "destructive" : "default",
      confirmLabel: action === "remove" ? t.admin.actionRemove : t.admin.actionHide,
      onConfirm: () => handleListingAction(busyKey, listingId, action, refreshTab),
    });
  }

  function requestRemoveBlock(blockId: string) {
    setPendingConfirm({
      title: t.confirm.removeBlockTitle,
      description: t.confirm.removeBlockDesc,
      variant: "destructive",
      confirmLabel: t.admin.removeBlockBtn,
      onConfirm: () => handleRemoveBlock(blockId),
    });
  }

  async function handleToggleCategoryActive(cat: AdminCategoryItem) {
    setBusyId(cat.id);
    setError(null);
    setSuccessMsg(null);
    try {
      await bffFetch(`admin/categories/${cat.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !cat.is_active }),
      });
      setSuccessMsg(t.admin.catUpdated);
      await loadTab("categories");
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not update category."));
    } finally {
      setBusyId(null);
    }
  }

  async function handleVerifyUserEmail(userId: string) {
    setBusyId(userId);
    setError(null);
    try {
      await bffFetch(`admin/users/${userId}/verify-email`, {
        method: "POST",
        body: "{}",
      });
      await loadTab("users");
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not verify email."));
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleOfficialShop(userId: string, nextValue: boolean) {
    setBusyId(userId);
    setError(null);
    try {
      await bffFetch(`admin/users/${userId}/official-shop`, {
        method: "POST",
        body: JSON.stringify({ is_official_shop: nextValue }),
      });
      await loadTab("users");
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not update official shop badge."));
    } finally {
      setBusyId(null);
    }
  }

  async function handleUserStatus(userId: string, action: "suspend" | "unsuspend") {
    setBusyId(userId);
    setError(null);
    try {
      await bffFetch(`admin/users/${userId}/status`, {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      await loadTab("users");
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not update user status."));
    } finally {
      setBusyId(null);
    }
  }

  async function handleUserRole(userId: string, role: string) {
    setBusyId(userId);
    setError(null);
    try {
      await bffFetch(`admin/users/${userId}/role`, {
        method: "POST",
        body: JSON.stringify({ role }),
      });
      await loadTab("users");
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not update role."));
    } finally {
      setBusyId(null);
    }
  }

  async function handleListingAction(
    listingId: string,
    busyKey: string,
    action: "restore" | "hide" | "remove" | "suspend_seller",
    refreshTab: "reports" | "listings"
  ) {
    setBusyId(busyKey);
    setError(null);
    try {
      await bffFetch(`admin/listings/${listingId}/action`, {
        method: "POST",
        body: JSON.stringify({
          action,
          reason: (actionReasons[busyKey] || "").trim(),
          block_seller_contacts: action === "suspend_seller",
        }),
      });
      await loadTab(refreshTab);
    } catch (err) {
      setError(localizeApiError(err, lang, "Action failed."));
    } finally {
      setBusyId(null);
    }
  }

  async function handleBoostAction(orderId: string, action: "approve" | "reject") {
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
    if (!blockValue.trim()) {
      setBlockFieldErrors({ value: t.validation.required });
      window.document.getElementById("blk-value")?.focus();
      return;
    }
    setBlockFieldErrors({});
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

  const tabs: Array<{
    key: AdminTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      key: "overview",
      label: t.admin.tabOverview,
      icon: <LayoutDashboard className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />,
    },
    {
      key: "users",
      label: t.admin.tabUsers,
      icon: <Users className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />,
    },
    {
      key: "listings",
      label: t.admin.tabListings,
      icon: <Package className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />,
    },
    {
      key: "reports",
      label: t.admin.tabReports,
      icon: <Flag className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />,
      badge: overview?.open_reports || 0,
    },
    {
      key: "boosts",
      label: t.admin.tabBoosts,
      icon: <Zap className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />,
      badge: overview?.pending_boosts || 0,
    },
    {
      key: "blocklist",
      label: t.admin.tabBlocklist,
      icon: <Ban className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />,
    },
    {
      key: "categories",
      label: t.admin.tabCategories,
      icon: <FolderTree className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />,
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
          <Badge variant="outline" className="uppercase">{adminUser.role}</Badge>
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

      <nav aria-label={t.admin.title} className="flex flex-wrap gap-2">
        {tabs.map((tb) => (
          <button
            key={tb.key}
            type="button"
            onClick={() => {
              setSuccessMsg(null);
              setTab(tb.key);
            }}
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
            {tb.badge && tb.badge > 0 ? (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums",
                  tab === tb.key
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-cta text-cta-foreground"
                )}
              >
                {tb.badge}
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      {successMsg && (
        <Alert variant="verified">
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          <AlertDescription className="khmer-safe">{successMsg}</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription className="khmer-safe">{error}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-card border border-border bg-card py-12 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" strokeWidth={1.75} aria-hidden="true" />
        </div>
      ) : tab === "overview" ? (
        <div className="space-y-5">
          {overview && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  {
                    label: t.admin.kpiActiveListings,
                    value: overview.active_listings,
                    icon: Package,
                    target: "listings" as AdminTab,
                  },
                  {
                    label: t.admin.kpiOpenReports,
                    value: overview.open_reports,
                    icon: Flag,
                    target: "reports" as AdminTab,
                  },
                  {
                    label: t.admin.kpiPendingBoosts,
                    value: overview.pending_boosts,
                    icon: Zap,
                    target: "boosts" as AdminTab,
                  },
                  {
                    label: t.admin.kpiRevenue,
                    value: `$${overview.approved_boost_revenue_usd}`,
                    icon: Zap,
                    target: "boosts" as AdminTab,
                  },
                  {
                    label: t.admin.kpiUsers,
                    value: overview.total_users,
                    icon: Users,
                    target: "users" as AdminTab,
                  },
                  {
                    label: t.admin.kpiVerifiedPhone,
                    value: overview.verified_phone_users,
                    icon: ShieldCheck,
                    target: "users" as AdminTab,
                  },
                ].map((kpi) => {
                  const Icon = kpi.icon;
                  return (
                    <button
                      key={kpi.label}
                      type="button"
                      onClick={() => setTab(kpi.target)}
                      className="text-left rounded-card border border-border bg-card p-3.5 shadow-card hover:border-primary/50 hover:bg-muted/30 transition-colors"
                    >
                      <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <Icon className="h-3.5 w-3.5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span className="truncate">{kpi.label}</span>
                      </p>
                      <p className="mt-1 text-xl font-extrabold text-foreground tabular-nums">
                        {kpi.value}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-card border border-border bg-muted/30 p-3.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground">{t.admin.kpiNewUsers7d}</span>
                  <span className="text-lg font-extrabold text-foreground tabular-nums">
                    {overview.new_users_7d ?? 0}
                  </span>
                </div>
                <div className="rounded-card border border-border bg-muted/30 p-3.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground">{t.admin.kpiNewListings7d}</span>
                  <span className="text-lg font-extrabold text-foreground tabular-nums">
                    {overview.new_listings_7d ?? 0}
                  </span>
                </div>
                <div className="rounded-card border border-border bg-muted/30 p-3.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                    <MessageCircle className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t.admin.kpiActiveChats}</span>
                  </span>
                  <span className="text-lg font-extrabold text-foreground tabular-nums">
                    {overview.active_conversations ?? 0}
                  </span>
                </div>
              </div>
            </>
          )}

          {integrations && (
            <section className="rounded-card border border-border bg-card p-4 sm:p-5 shadow-card space-y-4">
              <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
                <Link2 className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.admin.integrationsTitle}</span>
              </h2>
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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
                <ClipboardList className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.admin.auditLogsTitle}</span>
              </h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void loadTab("overview");
                }}
                className="flex gap-2 w-full sm:w-auto"
              >
                <div className="relative flex-1 sm:w-64">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <Input
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder={t.admin.filterLogsPlaceholder}
                    className="pl-9"
                  />
                </div>
                <Button type="submit" variant="outline" size="sm">
                  {t.nav.search}
                </Button>
              </form>
            </div>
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
      ) : tab === "users" ? (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadTab("users");
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder={t.admin.searchUsersPlaceholder}
                className="pl-9"
              />
            </div>
            <div className="sm:w-40 shrink-0">
              <CustomSelect
                aria-label={t.admin.roleLabel}
                value={userRoleFilter}
                onValueChange={setUserRoleFilter}
                options={[
                  { value: "all", label: t.admin.filterAll },
                  { value: "member", label: "member" },
                  { value: "moderator", label: "moderator" },
                  { value: "admin", label: "admin" },
                ]}
              />
            </div>
            <div className="sm:w-40 shrink-0">
              <CustomSelect
                value={userStatusFilter}
                onValueChange={setUserStatusFilter}
                options={[
                  { value: "all", label: t.admin.filterAll },
                  { value: "active", label: "active" },
                  { value: "suspended", label: "suspended" },
                ]}
              />
            </div>
            <Button type="submit" variant="outline">
              {t.nav.search}
            </Button>
          </form>

          {users.length === 0 ? (
            <div className="rounded-card border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              {t.admin.noUsers}
            </div>
          ) : (
            <div className="space-y-3">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="rounded-card border border-border bg-card p-4 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <UserAvatar src={u.avatar_url} name={u.display_name} size="md" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={`/u/${u.id}`}
                          className="text-sm font-bold text-foreground hover:text-primary hover:underline truncate"
                        >
                          {u.display_name}
                        </Link>
                        <Badge variant="outline" className="uppercase">{u.role}</Badge>
                        <Badge variant={u.status === "active" ? "verified" : "destructive"}>
                          {u.status}
                        </Badge>
                        {u.is_identity_verified ? (
                          <Badge variant="verified">
                            <BadgeCheck className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                            <span>{t.admin.verifiedLabel}</span>
                          </Badge>
                        ) : (
                          <Badge variant="warning">{t.admin.unverifiedLabel}</Badge>
                        )}
                        {u.is_official_shop && (
                          <span className="inline-flex items-center gap-1 rounded-chip border gold-badge-surface px-2 py-0.5 text-[11px] font-bold">
                            <Crown className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                            <span>{t.trust.officialShopBadge}</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground break-all tabular-nums">
                        {u.email || "—"}
                        {u.phone_e164 ? ` • ${u.phone_e164}` : ""}
                        {u.telegram_username ? ` • @${u.telegram_username}` : ""}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {t.profile.joinedLabel}: {formatJoinedDate(u.created_at, lang)} •{" "}
                        {t.listing.activeItems}: {u.active_listings_count}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isSuperAdmin && (
                      <Button
                        type="button"
                        variant={u.is_official_shop ? "secondary" : "outline"}
                        size="sm"
                        disabled={busyId === u.id}
                        onClick={() =>
                          void handleToggleOfficialShop(u.id, !u.is_official_shop)
                        }
                      >
                        <Crown
                          className="h-4 w-4 gold-icon-accent"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>
                          {u.is_official_shop
                            ? t.trust.officialShopRevoke
                            : t.trust.officialShopGrant}
                        </span>
                      </Button>
                    )}
                    {isSuperAdmin && u.email && !u.email_verified_at && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busyId === u.id}
                        onClick={() => void handleVerifyUserEmail(u.id)}
                      >
                        <CheckCircle2 className="h-4 w-4 text-verified" strokeWidth={1.75} aria-hidden="true" />
                        <span>{t.admin.verifyEmailBtn}</span>
                      </Button>
                    )}
                    {isSuperAdmin && u.id !== adminUser.id && (
                      <div className="w-36 shrink-0">
                        <CustomSelect
                          aria-label={t.admin.roleLabel}
                          value={u.role}
                          disabled={busyId === u.id}
                          onValueChange={(val) => requestUserRole(u.id, u.role, val)}
                          align="right"
                          triggerClassName="min-h-[38px] py-1.5 text-xs"
                          dropdownClassName="min-w-[150px]"
                          options={[
                            { value: "member", label: "member" },
                            { value: "moderator", label: "moderator" },
                            { value: "admin", label: "admin" },
                          ]}
                        />
                      </div>
                    )}
                    {u.id !== adminUser.id && u.status !== "deleted" && (
                      <Button
                        type="button"
                        variant={u.status === "active" ? "destructive" : "secondary"}
                        size="sm"
                        disabled={busyId === u.id}
                        onClick={() =>
                          requestUserStatus(
                            u.id,
                            u.status === "active" ? "suspend" : "unsuspend"
                          )
                        }
                      >
                        {u.status === "active" ? t.admin.suspendBtn : t.admin.unsuspendBtn}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : tab === "listings" ? (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadTab("listings");
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                value={listingSearch}
                onChange={(e) => setListingSearch(e.target.value)}
                placeholder={t.admin.searchListingsPlaceholder}
                className="pl-9"
              />
            </div>
            <div className="sm:w-44 shrink-0">
              <CustomSelect
                value={listingStatusFilter}
                onValueChange={setListingStatusFilter}
                options={[
                  { value: "all", label: t.admin.filterAll },
                  { value: "active", label: "active" },
                  { value: "hidden", label: "hidden" },
                  { value: "sold", label: "sold" },
                  { value: "removed", label: "removed" },
                  { value: "expired", label: "expired" },
                ]}
              />
            </div>
            <Button type="submit" variant="outline">
              {t.nav.search}
            </Button>
          </form>

          {listings.length === 0 ? (
            <div className="rounded-card border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              {t.admin.noListings}
            </div>
          ) : (
            <div className="space-y-3">
              {listings.map((lst) => (
                <div
                  key={lst.id}
                  className="rounded-card border border-border bg-card p-4 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={lst.canonical_path}
                        className="text-sm font-bold text-primary hover:underline truncate"
                      >
                        {lst.title}
                      </Link>
                      <Badge variant={lst.status === "active" ? "verified" : lst.status === "hidden" ? "warning" : "muted"}>
                        {lst.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {lst.short_code} • {lst.currency} {lst.price_amount} • {lst.seller_name}
                      {lst.seller_email ? ` (${lst.seller_email})` : ""} • {lst.view_count} {t.listing.views}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {lst.status !== "active" && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={busyId === lst.id}
                        onClick={() => void handleListingAction(lst.id, lst.id, "restore", "listings")}
                      >
                        {t.admin.actionRestore}
                      </Button>
                    )}
                    {lst.status === "active" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busyId === lst.id}
                        onClick={() => requestListingModeration(lst.id, lst.id, "hide", "listings")}
                      >
                        {t.admin.actionHide}
                      </Button>
                    )}
                    {lst.status !== "removed" && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={busyId === lst.id}
                        onClick={() => requestListingModeration(lst.id, lst.id, "remove", "listings")}
                      >
                        {t.admin.actionRemove}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : tab === "reports" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {[
              { value: "open", label: t.admin.filterOpen },
              { value: "reviewed", label: t.admin.filterReviewed },
              { value: "dismissed", label: t.admin.filterDismissed },
              { value: "all", label: t.admin.filterAll },
            ].map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setReportStatusFilter(f.value)}
                className={cn(
                  "inline-flex min-h-[44px] items-center rounded-chip px-3 py-1 text-xs font-semibold",
                  reportStatusFilter === f.value
                    ? "bg-foreground text-background"
                    : "border border-border bg-card text-foreground hover:bg-muted"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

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
                      href={rep.listing_canonical_path || `/l/${rep.listing_id}`}
                      className="text-sm font-bold text-primary hover:underline"
                    >
                      {rep.listing_title}
                    </Link>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="warning">{rep.reason}</Badge>
                      <Badge variant="muted">{rep.listing_status}</Badge>
                      <Badge variant="outline">{rep.status}</Badge>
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

                {rep.status === "open" && (
                  <>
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
                          void handleListingAction(rep.listing_id, rep.id, "restore", "reports")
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
                          void handleListingAction(rep.listing_id, rep.id, "hide", "reports")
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
                          void handleListingAction(rep.listing_id, rep.id, "remove", "reports")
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
                          void handleListingAction(rep.listing_id, rep.id, "suspend_seller", "reports")
                        }
                      >
                        {t.admin.actionSuspend}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      ) : tab === "boosts" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {[
              { value: "pending", label: t.admin.filterPending },
              { value: "approved", label: t.admin.filterApproved },
              { value: "rejected", label: t.admin.filterRejected },
              { value: "all", label: t.admin.filterAll },
            ].map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setBoostStatusFilter(f.value)}
                className={cn(
                  "inline-flex min-h-[44px] items-center rounded-chip px-3 py-1 text-xs font-semibold",
                  boostStatusFilter === f.value
                    ? "bg-foreground text-background"
                    : "border border-border bg-card text-foreground hover:bg-muted"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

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
                  <Badge variant={order.status === "approved" ? "verified" : order.status === "pending" ? "warning" : "destructive"}>
                    {order.status}
                  </Badge>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-muted-foreground">
                    {t.admin.slipPreview}
                  </p>
                  <div className="overflow-hidden rounded-btn border border-border bg-muted max-w-xs">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/bff/admin/boosts/${order.id}/slip`}
                      alt={order.reference_code}
                      className="w-full h-auto object-contain max-h-72"
                    />
                  </div>
                </div>

                {order.status === "pending" && (
                  <>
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
                        variant="cta"
                        size="sm"
                        disabled={busyId === order.id}
                        onClick={() => void handleBoostAction(order.id, "approve")}
                      >
                        <CheckCircle2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                        <span>{t.admin.actionApprove}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={busyId === order.id}
                        onClick={() => void handleBoostAction(order.id, "reject")}
                      >
                        <XCircle className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                        <span>{t.admin.actionReject}</span>
                      </Button>
                    </div>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      ) : tab === "categories" ? (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                value={catSearch}
                onChange={(e) => setCatSearch(e.target.value)}
                placeholder={t.admin.catSearchPlaceholder}
                className="pl-9"
              />
            </div>
            {isSuperAdmin && (
              <Button type="button" onClick={openCreateCategory} className="shrink-0">
                <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                <span>{t.admin.catNewBtn}</span>
              </Button>
            )}
          </div>

          <div className="space-y-3">
            {adminCategories
              .filter((c) => !c.parent_id)
              .filter((root) => {
                const q = catSearch.trim().toLowerCase();
                if (!q) return true;
                const rootHit = `${root.name_km} ${root.name_en} ${root.slug}`.toLowerCase().includes(q);
                const subHit = adminCategories
                  .filter((c) => c.parent_id === root.id)
                  .some((sub) => `${sub.name_km} ${sub.name_en} ${sub.slug}`.toLowerCase().includes(q));
                return rootHit || subHit;
              })
              .map((root) => {
                const q = catSearch.trim().toLowerCase();
                const allSubs = adminCategories.filter((c) => c.parent_id === root.id);
                const rootHit =
                  !q || `${root.name_km} ${root.name_en} ${root.slug}`.toLowerCase().includes(q);
                const subs = rootHit
                  ? allSubs
                  : allSubs.filter((sub) =>
                      `${sub.name_km} ${sub.name_en} ${sub.slug}`.toLowerCase().includes(q)
                    );
                return (
                  <div
                    key={root.id}
                    className="rounded-card border border-border bg-card shadow-card overflow-hidden"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 bg-muted/30">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-chip-bg text-chip-fg">
                          <CategoryIcon icon={root.icon || root.slug} className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-foreground">
                              {root.name_km} ({root.name_en})
                            </span>
                            {!root.is_active && (
                              <Badge variant="muted">{t.admin.catInactiveBadge}</Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            /c/{root.slug} • #{root.sort_order} • {root.listing_count}{" "}
                            {t.admin.catListingsCount}
                          </p>
                        </div>
                      </div>
                      {isSuperAdmin && (
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => startEditCategory(root)}
                          >
                            <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span>{t.admin.catFormEdit}</span>
                          </Button>
                          <Button
                            type="button"
                            variant={root.is_active ? "secondary" : "outline"}
                            size="sm"
                            disabled={busyId === root.id}
                            onClick={() => requestToggleCategoryActive(root)}
                          >
                            {root.is_active ? t.admin.catDisableBtn : t.admin.catEnableBtn}
                          </Button>
                        </div>
                      )}
                    </div>

                    {subs.length > 0 && (
                      <div className="divide-y divide-border">
                        {subs.map((sub) => (
                          <div
                            key={sub.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 pl-10"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-foreground">
                                  {sub.name_km} ({sub.name_en})
                                </span>
                                {!sub.is_active && (
                                  <Badge variant="muted">{t.admin.catInactiveBadge}</Badge>
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground tabular-nums">
                                /c/{sub.slug} • #{sub.sort_order} • {sub.listing_count}{" "}
                                {t.admin.catListingsCount}
                              </p>
                            </div>
                            {isSuperAdmin && (
                              <div className="flex items-center gap-2">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  aria-label={t.admin.catFormEdit}
                                  onClick={() => startEditCategory(sub)}
                                >
                                  <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                                </Button>
                                <Button
                                  type="button"
                                  variant={sub.is_active ? "outline" : "secondary"}
                                  size="sm"
                                  disabled={busyId === sub.id}
                                  onClick={() => requestToggleCategoryActive(sub)}
                                >
                                  {sub.is_active ? t.admin.catDisableBtn : t.admin.catEnableBtn}
                                </Button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>

          {isSuperAdmin && (
            <Sheet
              open={catDrawerOpen}
              onOpenChange={(open) => {
                setCatDrawerOpen(open);
                if (!open) setCatFieldErrors({});
              }}
            >
              <SheetContent side="right" className="w-full max-w-md flex flex-col">
                <SheetHeader>
                  <SheetTitle className="flex items-center gap-2">
                    <CategoryIcon icon={catIcon} className="h-5 w-5 text-primary shrink-0" />
                    <span>{editingCatId ? t.admin.catFormEdit : t.admin.catFormCreate}</span>
                  </SheetTitle>
                </SheetHeader>
                <form
                  onSubmit={handleSaveCategory}
                  noValidate
                  className="flex flex-1 flex-col justify-between gap-5 p-4 overflow-y-auto mekong-scroll"
                >
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="cat-name-km" required>{t.admin.catNameKm}</Label>
                      <Input
                        id="cat-name-km"
                        value={catNameKm}
                        invalid={Boolean(catFieldErrors.nameKm)}
                        onChange={(e) => {
                          setCatNameKm(e.target.value);
                          if (catFieldErrors.nameKm) {
                            setCatFieldErrors((prev) => ({ ...prev, nameKm: undefined }));
                          }
                        }}
                      />
                      <FieldError message={catFieldErrors.nameKm} />
                    </div>
                    <div>
                      <Label htmlFor="cat-name-en" required>{t.admin.catNameEn}</Label>
                      <Input
                        id="cat-name-en"
                        value={catNameEn}
                        invalid={Boolean(catFieldErrors.nameEn)}
                        onChange={(e) => {
                          setCatNameEn(e.target.value);
                          if (catFieldErrors.nameEn) {
                            setCatFieldErrors((prev) => ({ ...prev, nameEn: undefined }));
                          }
                        }}
                      />
                      <FieldError message={catFieldErrors.nameEn} />
                    </div>
                    <div>
                      <Label htmlFor="cat-slug">{t.admin.catSlug}</Label>
                      <Input
                        id="cat-slug"
                        value={catSlug}
                        onChange={(e) => setCatSlug(e.target.value.toLowerCase())}
                        placeholder="auto-generated"
                      />
                    </div>
                    <div>
                      <Label htmlFor="cat-parent">{t.admin.catParent}</Label>
                      <CustomSelect
                        id="cat-parent"
                        value={catParentId}
                        onValueChange={setCatParentId}
                        searchable
                        placeholder={t.admin.catRootOption}
                        searchPlaceholder={t.search.selectSearchPlaceholder}
                        emptyText={t.search.selectNoMatch}
                        options={[
                          { value: "", label: t.admin.catRootOption },
                          ...adminCategories
                            .filter((c) => !c.parent_id && c.id !== editingCatId)
                            .map((root) => ({
                              value: root.id,
                              label: lang === "km" ? root.name_km : root.name_en,
                              icon: (
                                <CategoryIcon
                                  icon={root.icon || root.slug}
                                  className="h-4 w-4 text-primary shrink-0"
                                />
                              ),
                              searchText: `${root.name_km} ${root.name_en} ${root.slug}`,
                            })),
                        ]}
                      />
                    </div>
                    <div>
                      <Label htmlFor="cat-icon">{t.admin.catIcon}</Label>
                      <CustomSelect
                        id="cat-icon"
                        value={catIcon}
                        onValueChange={setCatIcon}
                        searchable
                        searchPlaceholder={t.search.selectSearchPlaceholder}
                        emptyText={t.search.selectNoMatch}
                        options={CATEGORY_ICON_OPTIONS.map((ic) => ({
                          value: ic,
                          label: ic,
                          icon: (
                            <CategoryIcon
                              icon={ic}
                              className="h-4 w-4 text-primary shrink-0"
                            />
                          ),
                        }))}
                      />
                    </div>
                    <div>
                      <Label htmlFor="cat-sort">{t.admin.catSortOrder}</Label>
                      <Input
                        id="cat-sort"
                        type="number"
                        min={0}
                        max={999}
                        value={catSortOrder}
                        onChange={(e) => setCatSortOrder(e.target.value)}
                      />
                    </div>
                    <div className="inline-flex min-h-[44px] items-center gap-2.5 pt-1">
                      <Switch
                        id="cat-active"
                        checked={catActive}
                        onCheckedChange={setCatActive}
                      />
                      <label
                        htmlFor="cat-active"
                        className="text-sm font-medium text-foreground cursor-pointer"
                      >
                        {t.admin.catActive}
                      </label>
                    </div>
                  </div>

                  <div className="flex gap-2 border-t border-border pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setCatDrawerOpen(false)}
                      className="flex-1"
                    >
                      {t.confirm.cancel}
                    </Button>
                    <Button type="submit" disabled={savingCat} className="flex-1">
                      {savingCat && (
                        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      <span>{t.admin.catSave}</span>
                    </Button>
                  </div>
                </form>
              </SheetContent>
            </Sheet>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <form
            onSubmit={handleAddBlock}
            noValidate
            className="rounded-card border border-border bg-card p-4 shadow-card space-y-3"
          >
            <h2 className="text-base font-bold text-foreground">
              {t.admin.addBlockTitle}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label htmlFor="blk-type" required>{t.admin.blockType}</Label>
                <CustomSelect
                  id="blk-type"
                  value={blockType}
                  onValueChange={setBlockType}
                  required
                  options={[
                    { value: "phone", label: "phone" },
                    { value: "telegram", label: "telegram" },
                    { value: "email_domain", label: "email_domain" },
                  ]}
                />
              </div>
              <div>
                <Label htmlFor="blk-value" required>{t.admin.blockValue}</Label>
                <Input
                  id="blk-value"
                  value={blockValue}
                  invalid={Boolean(blockFieldErrors.value)}
                  onChange={(e) => {
                    setBlockValue(e.target.value);
                    if (blockFieldErrors.value) setBlockFieldErrors({});
                  }}
                />
                <FieldError message={blockFieldErrors.value} />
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
              {blocklist.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3.5"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline">{b.identifier_type}</Badge>
                      <span className="text-sm font-semibold text-foreground break-all">
                        {b.value_normalized}
                      </span>
                    </div>
                    {b.reason && (
                      <p className="text-xs text-muted-foreground">{b.reason}</p>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busyId === b.id}
                    onClick={() => requestRemoveBlock(b.id)}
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

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        onOpenChange={(open) => {
          if (!open && !confirmLoading) setPendingConfirm(null);
        }}
        title={pendingConfirm?.title || ""}
        description={pendingConfirm?.description}
        variant={pendingConfirm?.variant || "default"}
        confirmLabel={pendingConfirm?.confirmLabel || t.confirm.confirm}
        cancelLabel={t.confirm.cancel}
        loading={confirmLoading}
        onConfirm={async () => {
          if (!pendingConfirm) return;
          setConfirmLoading(true);
          try {
            await pendingConfirm.onConfirm();
          } finally {
            setConfirmLoading(false);
            setPendingConfirm(null);
          }
        }}
      />
    </div>
  );
}
