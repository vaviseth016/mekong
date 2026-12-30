import type { MetadataRoute } from "next";
import {
  fetchCategoriesSSR,
  fetchListingsSSR,
  fetchLocationsSSR,
} from "@/lib/api/server";

export const dynamic = "force-dynamic";

const TOP_PROVINCE_SLUGS = [
  "phnom-penh",
  "siem-reap",
  "preah-sihanouk",
  "battambang",
  "kandal",
  "kampot",
];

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

  const [categories, locations, feed] = await Promise.all([
    fetchCategoriesSSR(),
    fetchLocationsSSR(),
    fetchListingsSSR({ limit: 40, sort: "newest" }),
  ]);

  const categoryEntries: MetadataRoute.Sitemap = categories.map((cat) => ({
    url: `${siteUrl}/c/${encodeURIComponent(cat.slug)}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.8,
  }));

  const rootCategories = categories.filter((c) => !c.parent_id);
  const topProvinces = TOP_PROVINCE_SLUGS.filter((slug) =>
    locations.some((loc) => loc.slug === slug)
  );
  const catLocationEntries: MetadataRoute.Sitemap = [];
  for (const cat of rootCategories) {
    for (const locSlug of topProvinces) {
      catLocationEntries.push({
        url: `${siteUrl}/c/${encodeURIComponent(cat.slug)}/${encodeURIComponent(locSlug)}`,
        lastModified: now,
        changeFrequency: "daily",
        priority: 0.75,
      });
    }
  }

  const listingEntries: MetadataRoute.Sitemap = feed.items.map((item) => ({
    url: `${siteUrl}${encodeURI(item.canonical_path)}`,
    lastModified: item.published_at ? new Date(item.published_at) : now,
    changeFrequency: "daily",
    priority: 0.7,
  }));

  return [...staticEntries, ...categoryEntries, ...catLocationEntries, ...listingEntries];
}
