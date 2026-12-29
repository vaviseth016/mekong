import type { MetadataRoute } from "next";
import { fetchCategoriesSSR, fetchListingsSSR } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
  ).replace(/\/$/, "");
  const now = new Date();

  const staticEntries: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, lastModified: now, changeFrequency: "hourly", priority: 1 },
    { url: `${siteUrl}/search`, lastModified: now, changeFrequency: "hourly", priority: 0.9 },
    { url: `${siteUrl}/terms`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${siteUrl}/privacy`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${siteUrl}/safety`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
  ];

  const [categories, feed] = await Promise.all([
    fetchCategoriesSSR(),
    fetchListingsSSR({ limit: 40, sort: "newest" }),
  ]);

  const categoryEntries: MetadataRoute.Sitemap = categories.map((cat) => ({
    url: `${siteUrl}/c/${encodeURIComponent(cat.slug)}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.8,
  }));

  const listingEntries: MetadataRoute.Sitemap = feed.items.map((item) => ({
    url: `${siteUrl}${encodeURI(item.canonical_path)}`,
    lastModified: item.published_at ? new Date(item.published_at) : now,
    changeFrequency: "daily",
    priority: 0.7,
  }));

  return [...staticEntries, ...categoryEntries, ...listingEntries];
}
