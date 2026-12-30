import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { CategoryItem, LocationItem } from "@/lib/api/types";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export const FX_KHR_PER_USD = 4100;

const KHMER_DIGIT_MAP: Record<string, string> = {
  "០": "0",
  "១": "1",
  "២": "2",
  "៣": "3",
  "៤": "4",
  "៥": "5",
  "៦": "6",
  "៧": "7",
  "៨": "8",
  "៩": "9",
};

export function foldKhmerDigits(input: string): string {
  return input.replace(/[០-៩]/g, (ch) => KHMER_DIGIT_MAP[ch] ?? ch);
}

export function normalizeNumericInput(input: string): string {
  return foldKhmerDigits(input)
    .replace(/[\u200B-\u200D\uFEFF,\s]/g, "")
    .trim();
}

export function formatUsd(amount: string | number): string {
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  if (!Number.isFinite(num)) return "$0";
  const hasCents = Math.abs(num % 1) > 0.001;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(num);
}

export function formatKhr(amount: string | number): string {
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  if (!Number.isFinite(num)) return "0 ៛";
  const rounded = Math.round(num);
  return `${new Intl.NumberFormat("en-US").format(rounded)} ៛`;
}

export interface FormattedPrice {
  primary: string;
  secondary: string | null;
}

export function formatPriceDisplay(
  priceAmount: string | number,
  currency: string,
  priceNormalizedUsd: string | number,
  priceType: string,
  lang: "km" | "en" = "km"
): FormattedPrice {
  if (priceType === "free") {
    return {
      primary: lang === "km" ? "ឥតគិតថ្លៃ" : "Free",
      secondary: null,
    };
  }
  const raw = typeof priceAmount === "string" ? parseFloat(priceAmount) : priceAmount;
  const usd =
    typeof priceNormalizedUsd === "string"
      ? parseFloat(priceNormalizedUsd)
      : priceNormalizedUsd;

  if (currency === "KHR") {
    return {
      primary: formatKhr(raw),
      secondary: Number.isFinite(usd) && usd > 0 ? `≈ ${formatUsd(usd)}` : null,
    };
  }
  const khrApprox = Number.isFinite(raw) ? raw * FX_KHR_PER_USD : 0;
  return {
    primary: formatUsd(raw),
    secondary: khrApprox > 0 ? `≈ ${formatKhr(khrApprox)}` : null,
  };
}

export function formatRelativeDate(iso: string | null, lang: "km" | "en"): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return lang === "km" ? "មុននេះបន្តិច" : "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60)
    return lang === "km" ? `${diffMin} នាទីមុន` : `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24)
    return lang === "km" ? `${diffHour} ម៉ោងមុន` : `${diffHour}h ago`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30)
    return lang === "km" ? `${diffDay} ថ្ងៃមុន` : `${diffDay}d ago`;
  return date.toLocaleDateString(lang === "km" ? "km-KH" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatJoinedDate(iso: string | null, lang: "km" | "en"): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(lang === "km" ? "km-KH" : "en-US", {
    year: "numeric",
    month: "long",
  });
}

export function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => execCommandCopy(text));
  }
  return Promise.resolve(execCommandCopy(text));
}

function execCommandCopy(text: string): boolean {
  if (typeof document === "undefined") return false;
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function extractSmartSpecChips(
  attributes: Record<string, unknown> | undefined
): string[] {
  if (!attributes) return [];
  const chips: string[] = [];
  const year = attributes.year;
  const mileage = attributes.mileage_km;
  const storage = attributes.storage_gb;
  const battery = attributes.battery_health;
  const area = attributes.area_sqm;
  const bedrooms = attributes.bedrooms;
  const floor = attributes.floor;
  const ram = attributes.ram_gb;
  const transmission = attributes.transmission;
  const brand = attributes.brand;

  if (year) chips.push(String(year));
  if (mileage !== undefined && mileage !== null && mileage !== "") {
    const m = Number(mileage);
    chips.push(
      Number.isFinite(m) ? `${new Intl.NumberFormat("en-US").format(m)} km` : `${mileage} km`
    );
  }
  if (storage) chips.push(`${storage}GB`);
  if (battery) chips.push(`${battery}%`);
  if (ram) chips.push(`${ram}GB RAM`);
  if (area) chips.push(`${area} m²`);
  if (bedrooms) chips.push(`${bedrooms} BR`);
  if (floor !== undefined && floor !== null && floor !== "") chips.push(`F${floor}`);
  if (chips.length < 2 && transmission) chips.push(String(transmission));
  if (chips.length === 0 && brand) chips.push(String(brand));

  return chips.slice(0, 3);
}

function compareByOrderThenName(
  a: { sort_order?: number; name_en: string },
  b: { sort_order?: number; name_en: string }
): number {
  const diff = (a.sort_order ?? 0) - (b.sort_order ?? 0);
  return diff !== 0 ? diff : a.name_en.localeCompare(b.name_en);
}

export function groupCategoriesByParent(
  categories: CategoryItem[]
): Array<{ root: CategoryItem; children: CategoryItem[] }> {
  const roots = categories.filter((c) => !c.parent_id).sort(compareByOrderThenName);
  const childrenByParent = new Map<string, CategoryItem[]>();
  for (const cat of categories) {
    if (cat.parent_id) {
      const list = childrenByParent.get(cat.parent_id) ?? [];
      list.push(cat);
      childrenByParent.set(cat.parent_id, list);
    }
  }
  return roots.map((root) => ({
    root,
    children: (childrenByParent.get(root.id) ?? []).sort(compareByOrderThenName),
  }));
}

export function groupLocationsByProvince(
  locations: LocationItem[]
): Array<{ province: LocationItem; districts: LocationItem[] }> {
  const provinces = locations
    .filter((l) => l.level === "province" || !l.parent_id)
    .sort(compareByOrderThenName);
  const districtsByParent = new Map<string, LocationItem[]>();
  for (const loc of locations) {
    if (loc.parent_id) {
      const list = districtsByParent.get(loc.parent_id) ?? [];
      list.push(loc);
      districtsByParent.set(loc.parent_id, list);
    }
  }
  return provinces.map((province) => ({
    province,
    districts: (districtsByParent.get(province.id) ?? []).sort(compareByOrderThenName),
  }));
}
