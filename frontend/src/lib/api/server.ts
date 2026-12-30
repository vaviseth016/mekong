import { cookies, headers as nextHeaders } from "next/headers";
import { cache } from "react";
import { ACCESS_COOKIE, API_V1_BASE } from "./bff";
import type {
  CategoryItem,
  ListingDetailItem,
  ListingFeedResponse,
  LocationItem,
  PrivateUser,
  PublicSellerProfile,
  SellerReviewsResponse,
} from "./types";

async function resolveRequestAccessToken(): Promise<string | undefined> {
  try {
    const hdrs = await nextHeaders();
    const refreshed = hdrs.get("x-mekong-access");
    if (refreshed) return refreshed;
    const store = await cookies();
    return store.get(ACCESS_COOKIE)?.value;
  } catch {
    return undefined;
  }
}

async function ssrFetch<T>(
  path: string,
  options: { revalidate?: number; auth?: boolean } = {}
): Promise<T | null> {
  const headers = new Headers();
  if (options.auth) {
    const token = await resolveRequestAccessToken();
    if (!token) return null;
    headers.set("Authorization", `Bearer ${token}`);
  } else if (typeof options.revalidate !== "number") {
    const token = await resolveRequestAccessToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const res = await fetch(`${API_V1_BASE}/${path.replace(/^\/+/, "")}`, {
      headers,
      next:
        typeof options.revalidate === "number"
          ? { revalidate: options.revalidate }
          : undefined,
      cache: typeof options.revalidate === "number" ? "force-cache" : "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export const fetchCategoriesSSR = cache(async (): Promise<CategoryItem[]> => {
  const data = await ssrFetch<{ items: CategoryItem[] }>("categories/", {
    revalidate: 300,
  });
  return data?.items ?? [];
});

export const fetchLocationsSSR = cache(async (): Promise<LocationItem[]> => {
  const data = await ssrFetch<{ items: LocationItem[] }>("locations/", {
    revalidate: 300,
  });
  return data?.items ?? [];
});

export async function fetchListingsSSR(
  params: Record<string, string | number | undefined | null>,
  options: { revalidate?: number } = {}
): Promise<ListingFeedResponse> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      qs.set(k, String(v));
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  let useRevalidate: number | undefined = undefined;
  if (typeof options.revalidate === "number") {
    const token = await resolveRequestAccessToken();
    if (!token) {
      useRevalidate = options.revalidate;
    }
  }
  const data = await ssrFetch<ListingFeedResponse>(`listings/${suffix}`, {
    revalidate: useRevalidate,
  });
  return data ?? { items: [], next_cursor: null, has_more: false };
}

export const fetchListingDetailSSR = cache(
  async (slugOrId: string): Promise<ListingDetailItem | null> => {
    return ssrFetch<ListingDetailItem>(
      `listings/${encodeURIComponent(slugOrId)}`
    );
  }
);

export async function fetchSellerProfileSSR(
  sellerId: string
): Promise<PublicSellerProfile | null> {
  return ssrFetch<PublicSellerProfile>(
    `sellers/${encodeURIComponent(sellerId)}`,
    { auth: true }
  );
}

export async function fetchSellerReviewsSSR(
  sellerId: string
): Promise<SellerReviewsResponse> {
  const data = await ssrFetch<SellerReviewsResponse>(
    `sellers/${encodeURIComponent(sellerId)}/reviews?limit=20`
  );
  return (
    data ?? {
      items: [],
      summary: { reviews_count: 0, avg_rating: null, tag_counts: {} },
    }
  );
}

export const fetchCurrentUserSSR = cache(
  async (): Promise<PrivateUser | null> => {
    return ssrFetch<PrivateUser>("users/me", { auth: true });
  }
);
