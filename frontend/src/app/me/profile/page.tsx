"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChangeEvent, FormEvent, useRef, useState, useEffect } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  Bookmark,
  Camera,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Heart,
  Key,
  Loader2,
  LogOut,
  MessageCircle,
  Package,
  Shield,
  ShieldCheck,
  Store,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CustomSelect } from "@/components/ui/custom-select";
import { FieldError, Input, Label } from "@/components/ui/input";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { PasskeyManagerCard } from "@/components/auth/PasskeyManagerCard";
import { ProfileSkeleton } from "@/components/listings/ListingSkeleton";
import { ApiClientError, authPost, bffFetch, localizeApiError } from "@/lib/api/client";
import { compressAvatarImage } from "@/lib/media/compressImage";
import type {
  AccountSummary,
  LocationItem,
  PrivateUser,
  SavedSearchItem,
  TelegramLinkResponse,
} from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { formatJoinedDate } from "@/lib/utils";

export default function MyProfilePage() {
  const { lang, t } = useI18n();
  const router = useRouter();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const [user, setUser] = useState<PrivateUser | null>(null);
  const [summary, setSummary] = useState<AccountSummary | null>(null);
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [telegram, setTelegram] = useState("");
  const [defaultProvinceId, setDefaultProvinceId] = useState("");

  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [profileFieldErrors, setProfileFieldErrors] = useState<{ displayName?: string }>({});

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [changingPw, setChangingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwFieldErrors, setPwFieldErrors] = useState<{
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
  }>({});

  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [confirmRemoveAvatar, setConfirmRemoveAvatar] = useState(false);
  const [deleteSearchTarget, setDeleteSearchTarget] = useState<SavedSearchItem | null>(null);

  const [tgLink, setTgLink] = useState<TelegramLinkResponse | null>(null);
  const [generatingTg, setGeneratingTg] = useState(false);
  const [savedSearches, setSavedSearches] = useState<SavedSearchItem[]>([]);
  const [deletingSearchId, setDeletingSearchId] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      bffFetch<PrivateUser>("users/me"),
      bffFetch<AccountSummary>("users/me/summary").catch(() => null),
      bffFetch<{ items: LocationItem[] }>("locations/").catch(() => ({
        items: [],
      })),
      bffFetch<{ items: SavedSearchItem[] }>("me/saved-searches").catch(() => ({
        items: [],
      })),
    ])
      .then(([u, sum, locs, saved]) => {
        setUser(u);
        setSummary(sum);
        setDisplayName(u.display_name || "");
        setUsername(u.username || "");
        setPhone(u.phone_e164 || "");
        setTelegram(u.telegram_username || "");
        setDefaultProvinceId(u.default_province_id || "");
        setLocations((locs.items || []).filter((l) => l.level === "province"));
        setSavedSearches(saved.items || []);
      })
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  async function handleAvatarFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingAvatar(true);
    setMsg(null);
    setError(null);
    try {
      const readyFile = await compressAvatarImage(file);
      const form = new FormData();
      form.append("file", readyFile);
      const updated = await bffFetch<PrivateUser>("users/me/avatar", {
        method: "POST",
        body: form,
      });
      setUser(updated);
      setMsg(t.profile.avatarUpdated);
      router.refresh();
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not upload profile photo."));
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    setUploadingAvatar(true);
    setMsg(null);
    setError(null);
    try {
      const updated = await bffFetch<PrivateUser>("users/me/avatar", {
        method: "DELETE",
      });
      setUser(updated);
      setMsg(t.profile.avatarRemoved);
      router.refresh();
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not remove profile photo."));
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!displayName.trim()) {
      setProfileFieldErrors({ displayName: t.validation.required });
      window.document.getElementById("prof-name")?.focus();
      return;
    }
    setProfileFieldErrors({});
    setSaving(true);
    setMsg(null);
    setError(null);
    try {
      const updated = await bffFetch<PrivateUser>("users/me", {
        method: "PATCH",
        body: JSON.stringify({
          display_name: displayName.trim(),
          username: username.trim(),
          phone: phone.trim() || null,
          telegram: telegram.trim() || null,
          default_province_id: defaultProvinceId || null,
        }),
      });
      setUser(updated);
      setMsg(t.profile.profileSavedSuccess);
      router.refresh();
    } catch (err) {
      setError(localizeApiError(err, lang, "Update failed."));
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    setPwError(null);
    const nextErrors: {
      currentPassword?: string;
      newPassword?: string;
      confirmPassword?: string;
    } = {};
    if (!currentPassword) nextErrors.currentPassword = t.validation.required;
    if (!newPassword) {
      nextErrors.newPassword = t.validation.required;
    } else if (newPassword.length < 8) {
      nextErrors.newPassword = t.validation.passwordMin;
    }
    if (!confirmPassword) {
      nextErrors.confirmPassword = t.validation.required;
    } else if (newPassword && newPassword !== confirmPassword) {
      nextErrors.confirmPassword = t.profile.passwordMismatch;
    }
    if (Object.keys(nextErrors).length > 0) {
      setPwFieldErrors(nextErrors);
      const focusId = nextErrors.currentPassword
        ? "cur-pw"
        : nextErrors.newPassword
        ? "new-pw"
        : "confirm-pw";
      window.document.getElementById(focusId)?.focus();
      return;
    }
    setPwFieldErrors({});
    setChangingPw(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      const text = await res.text();
      const data = text ? JSON.parse(text) : {};
      if (!res.ok) {
        const nested = data?.error;
        const msgText =
          typeof nested === "object" && nested?.message
            ? Array.isArray(nested.details)
              ? nested.details.join(" ")
              : nested.message
            : data?.error || `Request failed (${res.status})`;
        const code = typeof nested === "object" && nested?.code ? nested.code : "HTTP_ERROR";
        throw new ApiClientError(msgText, res.status, code);
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwMsg(t.profile.passwordUpdated);
    } catch (err) {
      setPwError(localizeApiError(err, lang, "Could not change password."));
    } finally {
      setChangingPw(false);
    }
  }

  async function handleResendVerify() {
    if (!user?.email) return;
    setError(null);
    setMsg(null);
    try {
      await authPost("resend-verification", { email: user.email });
      setMsg(t.profile.resendVerify);
    } catch (err) {
      setError(localizeApiError(err, lang, "Failed to resend."));
    }
  }

  async function handleLogout() {
    await authPost("logout").catch(() => {});
    router.push("/");
    router.refresh();
  }

  async function handleDeleteAccount(e: FormEvent) {
    e.preventDefault();
    setDeleting(true);
    setError(null);
    try {
      await bffFetch("users/me", {
        method: "DELETE",
        body: JSON.stringify({ confirmation: deleteConfirm.trim() }),
      });
      await authPost("logout").catch(() => {});
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(localizeApiError(err, lang, "Deletion failed."));
    } finally {
      setDeleting(false);
    }
  }

  async function handleGenerateTelegramLink() {
    setGeneratingTg(true);
    setError(null);
    try {
      const data = await bffFetch<TelegramLinkResponse>("users/me/telegram-link", {
        method: "POST",
        body: "{}",
      });
      setTgLink(data);
    } catch (err) {
      setError(localizeApiError(err, lang, "Failed to generate Telegram link."));
    } finally {
      setGeneratingTg(false);
    }
  }

  async function handleDeleteSavedSearch(id: string) {
    setDeletingSearchId(id);
    setError(null);
    try {
      await bffFetch(`me/saved-searches/${id}`, { method: "DELETE" });
      setSavedSearches((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(localizeApiError(err, lang, "Failed to delete saved search."));
    } finally {
      setDeletingSearchId(null);
    }
  }

  function buildSavedSearchHref(params: Record<string, string>): string {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v) qs.set(k, v);
    }
    const str = qs.toString();
    return str ? `/search?${str}` : "/search";
  }

  if (loading) {
    return <ProfileSkeleton />;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md rounded-card border border-border bg-card p-6 text-center shadow-card space-y-4">
        <UserIcon className="mx-auto h-10 w-10 text-primary" strokeWidth={1.75} aria-hidden="true" />
        <h1 className="text-xl font-bold">{t.profile.title}</h1>
        <div className="flex justify-center gap-3">
          <Button asChild>
            <Link href="/login">{t.nav.login}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/register">{t.nav.register}</Link>
          </Button>
        </div>
      </div>
    );
  }

  const statItems = [
    { label: t.profile.tabActive, value: summary?.active_listings ?? 0, href: "/me/listings" },
    { label: t.profile.tabSold, value: summary?.sold_listings ?? 0, href: "/me/listings" },
    { label: t.nav.saved, value: summary?.favorites_count ?? 0, href: "/me/favorites" },
    {
      label: t.profile.quotaLabel,
      value: summary ? `${summary.daily_quota_used}/${summary.daily_quota_limit}` : "—",
      href: "/sell",
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* Account Hub Hero Card */}
      <section className="rounded-card border border-border bg-card p-5 sm:p-6 shadow-card space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="relative self-start">
            <UserAvatar
              src={user.avatar_url}
              name={user.display_name}
              size="xl"
              className="ring-2 ring-border"
            />
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              disabled={uploadingAvatar}
              aria-label={user.avatar_url ? t.profile.changePhoto : t.profile.uploadPhoto}
              title={user.avatar_url ? t.profile.changePhoto : t.profile.uploadPhoto}
              className="absolute -bottom-1 -right-1 inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow-sm hover:bg-primary-hover transition-colors disabled:opacity-60"
            >
              {uploadingAvatar ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} aria-hidden="true" />
              ) : (
                <Camera className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              )}
            </button>
            <input
              ref={avatarInputRef}
              id="avatar-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              onChange={(e) => void handleAvatarFile(e)}
              className="hidden"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-foreground truncate">
                {user.display_name}
              </h1>
              {user.is_identity_verified ? (
                <Badge variant="verified">
                  <BadgeCheck className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  <span>{t.profile.verifiedStatus}</span>
                </Badge>
              ) : (
                <Badge variant="warning">{t.profile.unverifiedStatus}</Badge>
              )}
              {user.is_phone_verified && (
                <Badge variant="verified">
                  <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  <span>{t.telegramVerify.verifiedBadge}</span>
                </Badge>
              )}
              {user.role !== "member" && (
                <Badge variant="outline" className="uppercase">
                  {user.role}
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground break-all">
              {user.email || (user.telegram_username ? `@${user.telegram_username}` : "—")}
              {" • "}
              {t.profile.joinedLabel} {formatJoinedDate(user.created_at, lang)}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploadingAvatar}
                onClick={() => avatarInputRef.current?.click()}
              >
                <Camera className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{user.avatar_url ? t.profile.changePhoto : t.profile.uploadPhoto}</span>
              </Button>
              {user.avatar_url && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={uploadingAvatar}
                  onClick={() => setConfirmRemoveAvatar(true)}
                  className="text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>{t.profile.removePhoto}</span>
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 sm:justify-end shrink-0">
            <Button asChild variant="outline" size="sm">
              <Link href={`/u/${user.username || user.id}`}>
                <Store className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.profile.publicShopBtn}</span>
              </Link>
            </Button>
            {(user.role === "admin" || user.role === "moderator") && (
              <Button asChild variant="secondary" size="sm">
                <Link href="/admin">
                  <Shield className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>{t.admin.navLabel}</span>
                </Link>
              </Button>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.nav.logout}</span>
            </Button>
          </div>
        </div>

        {/* Mini KPI stats + shortcuts */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          {statItems.map((st) => (
            <Link
              key={st.label}
              href={st.href}
              className="rounded-btn border border-border bg-muted/30 p-3 hover:border-primary/50 hover:bg-muted/60 transition-colors"
            >
              <p className="text-xs font-medium text-muted-foreground">{st.label}</p>
              <p className="mt-1 text-lg sm:text-xl font-extrabold text-foreground tabular-nums">
                {st.value}
              </p>
            </Link>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          <Button asChild variant="outline" size="sm">
            <Link href="/me/listings">
              <Package className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.nav.myListings}</span>
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/messages">
              <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>
                {t.nav.messages}
                {summary && summary.unread_messages > 0 ? ` (${summary.unread_messages})` : ""}
              </span>
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/me/favorites">
              <Heart className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.nav.saved}</span>
            </Link>
          </Button>
        </div>
      </section>

      {!user.is_identity_verified && user.email && (
        <Alert variant="warning">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <AlertDescription>{t.sell.verifyRequiredBanner}</AlertDescription>
            <Button type="button" variant="outline" size="sm" onClick={handleResendVerify}>
              {t.profile.resendVerify}
            </Button>
          </div>
        </Alert>
      )}

      {(msg || error) && (
        <div className="space-y-2">
          {msg && (
            <Alert variant="verified">
              <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
              <AlertDescription className="khmer-safe">{msg}</AlertDescription>
            </Alert>
          )}
          {error && (
            <Alert variant="destructive">
              <AlertDescription className="khmer-safe">{error}</AlertDescription>
            </Alert>
          )}
        </div>
      )}

      {/* 2-Column Account Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Edit profile form */}
          <form
            onSubmit={handleSave}
            noValidate
            className="rounded-card border border-border bg-card p-5 shadow-card space-y-4"
          >
            <h2 className="text-base font-bold text-foreground">{t.profile.title}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <Label htmlFor="prof-name" required>{t.profile.displayName}</Label>
                <Input
                  id="prof-name"
                  value={displayName}
                  invalid={Boolean(profileFieldErrors.displayName)}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    if (profileFieldErrors.displayName) setProfileFieldErrors({});
                  }}
                />
                <FieldError message={profileFieldErrors.displayName} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="prof-username">{t.profile.username}</Label>
                <Input
                  id="prof-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/^@/, ""))}
                  placeholder={t.profile.usernamePlaceholder}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {t.profile.usernameHint}{" "}
                  <span className="font-semibold text-primary">
                    /u/{username.trim() || user.id.slice(0, 8)}
                  </span>
                </p>
              </div>
              <div>
                <Label htmlFor="prof-phone">{t.profile.phone}</Label>
                <Input
                  id="prof-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+85512345678"
                  className="tabular-nums"
                />
              </div>
              <div>
                <Label htmlFor="prof-tg">{t.profile.telegram}</Label>
                <Input
                  id="prof-tg"
                  value={telegram}
                  onChange={(e) => setTelegram(e.target.value)}
                  placeholder="@username"
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="prof-prov">{t.profile.defaultProvince}</Label>
                <CustomSelect
                  id="prof-prov"
                  value={defaultProvinceId}
                  onValueChange={setDefaultProvinceId}
                  searchable
                  placeholder="—"
                  searchPlaceholder={t.search.selectSearchPlaceholder}
                  emptyText={t.search.selectNoMatch}
                  options={[
                    { value: "", label: "—" },
                    ...locations.map((p) => ({
                      value: p.id,
                      label: lang === "km" ? p.name_km : p.name_en,
                      searchText: `${p.name_km} ${p.name_en}`,
                    })),
                  ]}
                />
              </div>
            </div>
            <Button type="submit" disabled={saving}>
              {saving && (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{t.profile.saveProfile}</span>
            </Button>
          </form>

          {/* Change password card */}
          {user.email && (
            <form
              onSubmit={handleChangePassword}
              noValidate
              className="rounded-card border border-border bg-card p-5 shadow-card space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
                  <Key className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
                  <span>{t.profile.changePasswordTitle}</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setShowPw((prev) => !prev)}
                  aria-label={showPw ? t.auth.hidePassword : t.auth.showPassword}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-btn text-muted-foreground hover:bg-muted"
                >
                  {showPw ? (
                    <EyeOff className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  )}
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <Label htmlFor="cur-pw" required>{t.profile.currentPassword}</Label>
                  <Input
                    id="cur-pw"
                    type={showPw ? "text" : "password"}
                    autoComplete="current-password"
                    value={currentPassword}
                    invalid={Boolean(pwFieldErrors.currentPassword)}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      if (pwFieldErrors.currentPassword) {
                        setPwFieldErrors((prev) => ({ ...prev, currentPassword: undefined }));
                      }
                    }}
                  />
                  <FieldError message={pwFieldErrors.currentPassword} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="new-pw" required>{t.auth.newPassword}</Label>
                    <Input
                      id="new-pw"
                      type={showPw ? "text" : "password"}
                      autoComplete="new-password"
                      value={newPassword}
                      invalid={Boolean(pwFieldErrors.newPassword)}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (pwFieldErrors.newPassword) {
                          setPwFieldErrors((prev) => ({ ...prev, newPassword: undefined }));
                        }
                      }}
                    />
                    <FieldError message={pwFieldErrors.newPassword} />
                  </div>
                  <div>
                    <Label htmlFor="confirm-pw" required>{t.profile.confirmNewPassword}</Label>
                    <Input
                      id="confirm-pw"
                      type={showPw ? "text" : "password"}
                      autoComplete="new-password"
                      value={confirmPassword}
                      invalid={Boolean(pwFieldErrors.confirmPassword)}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (pwFieldErrors.confirmPassword) {
                          setPwFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                        }
                      }}
                    />
                    <FieldError message={pwFieldErrors.confirmPassword} />
                  </div>
                </div>
              </div>

              {pwMsg && (
                <Alert variant="verified">
                  <AlertDescription className="khmer-safe">{pwMsg}</AlertDescription>
                </Alert>
              )}
              {pwError && (
                <Alert variant="destructive">
                  <AlertDescription className="khmer-safe">{pwError}</AlertDescription>
                </Alert>
              )}

              <Button type="submit" variant="outline" disabled={changingPw}>
                {changingPw && (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>{t.profile.changePasswordTitle}</span>
              </Button>
            </form>
          )}

          {/* Collapsible Danger Zone */}
          <details className="rounded-card border border-destructive/40 bg-card p-5 group">
            <summary className="flex cursor-pointer items-center gap-2 text-base font-bold text-destructive list-none">
              <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.profile.dangerZone}</span>
            </summary>
            <div className="mt-3 space-y-3">
              <AlertTitle className="text-sm">{t.profile.deleteAccountTitle}</AlertTitle>
              <p className="text-sm text-muted-foreground khmer-safe">
                {t.profile.deleteAccountDesc}
              </p>
              <form onSubmit={handleDeleteAccount} noValidate className="space-y-3 pt-1">
                <div>
                  <Label htmlFor="del-confirm">{t.profile.deleteConfirmLabel}</Label>
                  <Input
                    id="del-confirm"
                    value={deleteConfirm}
                    onChange={(e) => setDeleteConfirm(e.target.value)}
                    placeholder="DELETE"
                    required
                  />
                </div>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={deleting || deleteConfirm.trim() !== "DELETE"}
                >
                  {deleting && (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{t.profile.deleteAccountBtn}</span>
                </Button>
              </form>
            </div>
          </details>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <PasskeyManagerCard />

          <section className="rounded-card border border-border bg-card p-5 shadow-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
                <ShieldCheck className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.telegramVerify.title}</span>
              </h2>
              {user.is_phone_verified ? (
                <Badge variant="verified">
                  <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  <span>{t.telegramVerify.verifiedBadge}</span>
                </Badge>
              ) : (
                <Badge variant="muted">{t.telegramVerify.notVerified}</Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground khmer-safe">
              {t.telegramVerify.desc}
            </p>
            {!user.is_phone_verified && (
              <div className="space-y-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleGenerateTelegramLink}
                  disabled={generatingTg}
                >
                  {generatingTg && (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>
                    {generatingTg
                      ? t.telegramVerify.generating
                      : t.telegramVerify.generateLink}
                  </span>
                </Button>

                {tgLink && (
                  <div className="rounded-btn border border-border bg-muted/50 p-3.5 space-y-2 text-sm">
                    {tgLink.deep_link_url ? (
                      <Button asChild size="sm">
                        <a
                          href={tgLink.deep_link_url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                          <span>{t.telegramVerify.openBot}</span>
                        </a>
                      </Button>
                    ) : (
                      <p className="text-xs text-muted-foreground khmer-safe">
                        {t.telegramVerify.botNotConfigured}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {t.telegramVerify.tokenLabel}:{" "}
                      <code className="rounded bg-card px-1.5 py-0.5 font-mono text-foreground border border-border break-all">
                        {tgLink.token}
                      </code>
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="rounded-card border border-border bg-card p-5 shadow-card space-y-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
              <Bookmark className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.savedSearch.sectionTitle}</span>
            </h2>
            <p className="text-xs text-muted-foreground khmer-safe">
              {t.savedSearch.sectionDesc}
            </p>
            {savedSearches.length === 0 ? (
              <p className="rounded-btn border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                {t.savedSearch.empty}
              </p>
            ) : (
              <div className="divide-y divide-border">
                {savedSearches.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-1 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        href={buildSavedSearchHref(s.query_params)}
                        className="block truncate text-sm font-semibold text-primary hover:underline"
                      >
                        {s.name}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {Object.entries(s.query_params)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(" • ")}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button asChild variant="outline" size="sm">
                        <Link href={buildSavedSearchHref(s.query_params)}>
                          {t.savedSearch.openSearch}
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={t.savedSearch.delete}
                        disabled={deletingSearchId === s.id}
                        onClick={() => setDeleteSearchTarget(s)}
                        className="text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmRemoveAvatar}
        onOpenChange={(open) => {
          if (!open && !uploadingAvatar) setConfirmRemoveAvatar(false);
        }}
        title={t.confirm.removePhotoTitle}
        description={t.confirm.removePhotoDesc}
        variant="destructive"
        confirmLabel={t.profile.removePhoto}
        cancelLabel={t.confirm.cancel}
        loading={uploadingAvatar}
        onConfirm={async () => {
          await handleRemoveAvatar();
          setConfirmRemoveAvatar(false);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteSearchTarget)}
        onOpenChange={(open) => {
          if (!open && !deletingSearchId) setDeleteSearchTarget(null);
        }}
        title={t.confirm.deleteSavedSearchTitle}
        description={t.confirm.deleteSavedSearchDesc}
        variant="destructive"
        confirmLabel={t.savedSearch.delete}
        cancelLabel={t.confirm.cancel}
        loading={Boolean(deleteSearchTarget && deletingSearchId === deleteSearchTarget.id)}
        onConfirm={async () => {
          if (!deleteSearchTarget) return;
          await handleDeleteSavedSearch(deleteSearchTarget.id);
          setDeleteSearchTarget(null);
        }}
      />
    </div>
  );
}
