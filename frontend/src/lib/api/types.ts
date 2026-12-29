export type Currency = "USD" | "KHR";
export type PriceType = "fixed" | "negotiable" | "free";
export type ListingCondition = "new" | "like_new" | "used" | "for_parts";
export type ListingStatus = "draft" | "active" | "sold" | "expired" | "hidden" | "removed";

export interface CategoryAttributeFieldSpec {
  type: "string" | "int" | "number" | "enum";
  choices?: string[];
  min?: number;
  max?: number;
  max_length?: number;
  label_km?: string;
  label_en?: string;
}

export interface CategoryItem {
  id: string;
  parent_id: string | null;
  slug: string;
  name_km: string;
  name_en: string;
  icon: string;
  sort_order: number;
  attribute_schema: {
    fields?: Record<string, CategoryAttributeFieldSpec>;
  };
}

export interface LocationItem {
  id: string;
  parent_id: string | null;
  level: string;
  slug: string;
  name_km: string;
  name_en: string;
  sort_order: number;
}

export interface ListingImageItem {
  id: string;
  status: string;
  display_url: string;
  thumb_url: string;
  width: number;
  height: number;
  size_bytes: number;
  sort_order: number;
}

export interface ListingRefTag {
  id: string;
  slug: string;
  name_km: string;
  name_en: string;
}

export interface SellerSummary {
  id: string;
  display_name: string;
  is_verified_contact: boolean;
  avatar_url?: string;
  joined_at?: string;
}

export interface ListingCardItem {
  id: string;
  short_code: string;
  slug: string;
  canonical_path: string;
  title: string;
  price_amount: string;
  currency: Currency;
  price_normalized_usd: string;
  price_type: PriceType;
  condition: ListingCondition;
  attributes: Record<string, unknown>;
  status: ListingStatus;
  category: ListingRefTag;
  location: ListingRefTag;
  seller: SellerSummary;
  cover_image: ListingImageItem | null;
  is_favorited: boolean;
  published_at: string | null;
  expires_at: string | null;
}

export interface ListingDetailItem extends ListingCardItem {
  description: string;
  images: ListingImageItem[];
  view_count: number;
  allow_phone: boolean;
  allow_telegram: boolean;
  has_phone: boolean;
  has_telegram: boolean;
  sold_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ListingFeedResponse {
  items: ListingCardItem[];
  next_cursor: string | null;
  has_more: boolean;
  total_count?: number;
}

export interface SearchSuggestCategory {
  id: string;
  slug: string;
  name_km: string;
  name_en: string;
}

export interface SearchSuggestListing {
  id: string;
  title: string;
  canonical_path: string;
  price_amount: string;
  currency: Currency;
  price_normalized_usd: string;
  price_type: PriceType;
  location_km: string;
  location_en: string;
  thumb_url: string | null;
}

export interface SearchSuggestResponse {
  categories: SearchSuggestCategory[];
  listings: SearchSuggestListing[];
}

export interface PrivateUser {
  id: string;
  email: string | null;
  telegram_id: number | null;
  role: string;
  display_name: string;
  avatar_url: string;
  phone_e164: string | null;
  telegram_username: string | null;
  default_province_id: string | null;
  is_identity_verified: boolean;
  is_verified_contact: boolean;
  email_verified_at: string | null;
  status: string;
  created_at: string;
}

export interface PublicSellerProfile {
  id: string;
  display_name: string;
  avatar_url: string;
  default_province_id: string | null;
  is_verified_contact: boolean;
  joined_at: string;
  active_listings_count: number;
  sold_listings_count: number;
}

export interface RevealContactResponse {
  phone_e164?: string | null;
  tel_uri?: string | null;
  telegram_username?: string | null;
  telegram_url?: string | null;
}

export interface ApiErrorPayload {
  error?: string;
  code?: string;
  detail?: string | Array<{ msg?: string; loc?: string[] }>;
}
