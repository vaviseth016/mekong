import { cookies } from "next/headers";
import { ACCESS_COOKIE, API_V1_BASE } from "./bff";
import type {
  CategoryItem,
  ListingDetailItem,
  ListingFeedResponse,
  LocationItem,
  PrivateUser,
  PublicSellerProfile,
} from "./types";

async function ssrFetch<T>(
  path: string,
  options: { revalidate?: number; auth?: boolean } = {}
): Promise<T | null> {
  const headers = new Headers();
  if (options.auth) {
    const store = await cookies();
    const token = store.get(ACCESS_COOKIE)?.value;
    if (!token) return null;
    headers.set("Authorization", `Bearer ${token}`);
  } else {
    try {
      const store = await cookies();
      const token = store.get(ACCESS_COOKIE)?.value;
      if (token) headers.set("Authorization", `Bearer ${token}`);
    } catch {
      // Static generation without request scope
    }
  }

  try {
    const res = await fetch(`${API_V1_BASE}/${path.replace(/^\/+/, "")}`, {
      headers,
      next:
        typeof options.revalidate === "number"
          ? { revalidate: options.revalidate }
          : undefined,
      cache: typeof options.revalidate === "number" ? "force-cache" : "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function fetchCategoriesSSR(): Promise<CategoryItem[]> {
  const data = await ssrFetch<{ items: CategoryItem[] }>("categories/", {
    revalidate: 300,
  });
  return data?.items ?? [];
}

export async function fetchLocationsSSR(): Promise<LocationItem[]> {
  const data = await ssrFetch<{ items: LocationItem[] }>("locations/", {
    revalidate: 300,
  });
  return data?.items ?? [];
}

export async function fetchListingsSSR(
  params: Record<string, string | number | undefined | null>
): Promise<ListingFeedResponse> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      qs.set(k, String(v));
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  const data = await ssrFetch<ListingFeedResponse>(`listings/${suffix}`);
  return data ?? { items: [], next_cursor: null, has_more: false };
}

export async function fetchListingDetailSSR(
  slugOrId: string
): Promise<ListingDetailItem | null> {
  return ssrFetch<ListingDetailItem>(
    `listings/${encodeURIComponent(slugOrId)}`
  );
}

export async function fetchSellerProfileSSR(
  sellerId: string
): Promise<PublicSellerProfile | null> {
  return ssrFetch<PublicSellerProfile>(
    `sellers/${encodeURIComponent(sellerId)}`
  );
}

export async function fetchCurrentUserSSR(): Promise<PrivateUser | null> {
  return ssrFetch<PrivateUser>("users/me", { auth: true });
}
