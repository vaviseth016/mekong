"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, UserCheck, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { bffFetch, ApiClientError } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

interface FollowSellerButtonProps {
  sellerId: string;
  sellerRef?: string;
  initialFollowing: boolean;
  initialFollowersCount: number;
  currentUserId: string | null;
  size?: "sm" | "default";
  className?: string;
  showCount?: boolean;
  onChanged?: (following: boolean, followersCount: number) => void;
}

export function FollowSellerButton({
  sellerId,
  sellerRef,
  initialFollowing,
  initialFollowersCount,
  currentUserId,
  size = "sm",
  className,
  showCount = false,
  onChanged,
}: FollowSellerButtonProps) {
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const [following, setFollowing] = useState(initialFollowing);
  const [followersCount, setFollowersCount] = useState(initialFollowersCount);
  const [busy, setBusy] = useState(false);

  if (currentUserId && currentUserId === sellerId) {
    return null;
  }

  async function handleToggle() {
    if (!currentUserId) {
      router.push(`/login?next=${encodeURIComponent(pathname || "/")}`);
      return;
    }
    if (busy) return;
    setBusy(true);
    const targetRef = encodeURIComponent(sellerRef || sellerId);
    try {
      const res = await bffFetch<{ following: boolean; followers_count: number }>(
        `sellers/${targetRef}/follow`,
        {
          method: following ? "DELETE" : "POST",
          body: following ? undefined : "{}",
        }
      );
      setFollowing(res.following);
      setFollowersCount(res.followers_count);
      onChanged?.(res.following, res.followers_count);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.push(`/login?next=${encodeURIComponent(pathname || "/")}`);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      type="button"
      variant={following ? "secondary" : "default"}
      size={size}
      disabled={busy}
      onClick={() => void handleToggle()}
      aria-pressed={following}
      className={cn("min-h-[44px]", className)}
    >
      {busy ? (
        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
      ) : following ? (
        <UserCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <UserPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      )}
      <span>{following ? t.trust.following : t.trust.follow}</span>
      {showCount && (
        <span className="tabular-nums opacity-85">({followersCount})</span>
      )}
    </Button>
  );
}
