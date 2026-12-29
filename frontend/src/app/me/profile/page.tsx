"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  Loader2,
  LogOut,
  Package,
  Trash2,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { ProfileSkeleton } from "@/components/listings/ListingSkeleton";
import { ApiClientError, authPost, bffFetch } from "@/lib/api/client";
import type { LocationItem, PrivateUser } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";

export default function MyProfilePage() {
  const { lang, t } = useI18n();
  const router = useRouter();
  const [user, setUser] = useState<PrivateUser | null>(null);
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [telegram, setTelegram] = useState("");
  const [defaultProvinceId, setDefaultProvinceId] = useState("");

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    Promise.all([
      bffFetch<PrivateUser>("users/me"),
      bffFetch<{ items: LocationItem[] }>("locations/").catch(() => ({
        items: [],
      })),
    ])
      .then(([u, locs]) => {
        setUser(u);
        setDisplayName(u.display_name || "");
        setPhone(u.phone_e164 || "");
        setTelegram(u.telegram_username || "");
        setDefaultProvinceId(u.default_province_id || "");
        setLocations((locs.items || []).filter((l) => l.level === "province"));
      })
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setError(null);
    try {
      const updated = await bffFetch<PrivateUser>("users/me", {
        method: "PATCH",
        body: JSON.stringify({
          display_name: displayName.trim(),
          phone: phone.trim() || null,
          telegram: telegram.trim() || null,
          default_province_id: defaultProvinceId || null,
        }),
      });
      setUser(updated);
      setMsg(t.sell.saveChanges);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Update failed.");
    } finally {
      setSaving(false);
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
      setError(err instanceof ApiClientError ? err.message : "Failed to resend.");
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
      setError(err instanceof ApiClientError ? err.message : "Deletion failed.");
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return <ProfileSkeleton />;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md rounded-card border border-border bg-card p-6 text-center space-y-4">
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

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">
            {t.profile.title}
          </h1>
          {user.is_identity_verified ? (
            <Badge variant="verified">
              <BadgeCheck className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>{t.profile.verifiedStatus}</span>
            </Badge>
          ) : (
            <Badge variant="warning">{t.profile.unverifiedStatus}</Badge>
          )}
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/me/listings">
              <Package className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.nav.myListings}</span>
            </Link>
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={handleLogout}>
            <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{t.nav.logout}</span>
          </Button>
        </div>
      </div>

      {!user.is_identity_verified && user.email && (
        <Alert variant="warning">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <AlertDescription>{t.sell.verifyRequiredBanner}</AlertDescription>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResendVerify}
            >
              {t.profile.resendVerify}
            </Button>
          </div>
        </Alert>
      )}

      <form
        onSubmit={handleSave}
        className="rounded-card border border-border bg-card p-5 shadow-card space-y-4"
      >
        <div>
          <Label htmlFor="prof-name">{t.profile.displayName}</Label>
          <Input
            id="prof-name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
          />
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
        <div>
          <Label htmlFor="prof-prov">{t.profile.defaultProvince}</Label>
          <Select
            id="prof-prov"
            value={defaultProvinceId}
            onChange={(e) => setDefaultProvinceId(e.target.value)}
          >
            <option value="">—</option>
            {locations.map((p) => (
              <option key={p.id} value={p.id}>
                {lang === "km" ? p.name_km : p.name_en}
              </option>
            ))}
          </Select>
        </div>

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

        <Button type="submit" disabled={saving}>
          {saving && (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span>{t.profile.saveProfile}</span>
        </Button>
      </form>

      <section className="rounded-card border border-destructive/40 bg-card p-5 space-y-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-destructive">
          <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span>{t.profile.dangerZone}</span>
        </h2>
        <AlertTitle className="text-sm">{t.profile.deleteAccountTitle}</AlertTitle>
        <p className="text-sm text-muted-foreground khmer-safe">
          {t.profile.deleteAccountDesc}
        </p>
        <form onSubmit={handleDeleteAccount} className="space-y-3 pt-1">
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
      </section>
    </div>
  );
}
