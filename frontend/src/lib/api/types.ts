export type Currency = "USD" | "KHR";
export type PriceType = "fixed" | "negotiable" | "free";
export type ListingCondition = "new" | "like_new" | "used" | "refurbished" | "for_parts";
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

export interface AdminCategoryItem extends CategoryItem {
  is_active: boolean;
  listing_count: number;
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

export type TrustTier = "new" | "verified" | "trusted" | "top_seller";

export interface SellerSummary {
  id: string;
  username?: string | null;
  display_name: string;
  is_verified_contact: boolean;
  is_phone_verified?: boolean;
  avatar_url?: string;
  joined_at?: string;
  trust_tier?: TrustTier;
  is_official_shop?: boolean;
  followers_count?: number;
  reviews_count?: number;
  avg_rating?: number | null;
  response_rate_pct?: number | null;
  avg_response_minutes?: number | null;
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
  original_price_amount?: string | null;
  discount_percent?: number;
  price_dropped_at?: string | null;
  price_type: PriceType;
  condition: ListingCondition;
  attributes: Record<string, unknown>;
  status: ListingStatus;
  category: ListingRefTag;
  location: ListingRefTag;
  seller: SellerSummary;
  cover_image: ListingImageItem | null;
  is_favorited: boolean;
  is_featured?: boolean;
  featured_tier?: string;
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
  original_price_amount?: string | null;
  discount_percent?: number;
  price_dropped_at?: string | null;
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
  username?: string | null;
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
  is_phone_verified?: boolean;
  phone_verified_at?: string | null;
  email_verified_at: string | null;
  status: string;
  created_at: string;
}

export interface EligibleReviewConversation {
  conversation_id: string;
  listing_id: string | null;
  listing_title: string;
}

export interface SellerReviewItem {
  id: string;
  seller_id: string;
  reviewer: {
    id: string;
    username?: string | null;
    display_name: string;
    avatar_url: string;
  };
  listing_id: string | null;
  listing_title: string;
  rating: number;
  tags: string[];
  comment: string;
  created_at: string;
}

export interface SellerReviewsResponse {
  items: SellerReviewItem[];
  summary: {
    reviews_count: number;
    avg_rating: number | null;
    tag_counts: Record<string, number>;
  };
}

export interface PublicSellerProfile {
  id: string;
  username?: string | null;
  display_name: string;
  avatar_url: string;
  default_province_id: string | null;
  default_province_km?: string;
  default_province_en?: string;
  is_verified_contact: boolean;
  is_phone_verified?: boolean;
  is_official_shop?: boolean;
  trust_tier?: TrustTier;
  followers_count?: number;
  is_following?: boolean;
  reviews_count?: number;
  avg_rating?: number | null;
  response_rate_pct?: number | null;
  avg_response_minutes?: number | null;
  eligible_conversations?: EligibleReviewConversation[];
  joined_at: string;
  active_listings_count: number;
  sold_listings_count: number;
}

export interface AccountSummary {
  active_listings: number;
  sold_listings: number;
  expired_listings: number;
  hidden_listings: number;
  draft_listings: number;
  total_views: number;
  favorites_count: number;
  unread_messages: number;
  daily_quota_limit: number;
  daily_quota_used: number;
}

export interface RevealContactResponse {
  phone_e164?: string | null;
  tel_uri?: string | null;
  telegram_username?: string | null;
  telegram_url?: string | null;
}

export interface NestedApiError {
  code?: string;
  message?: string;
  details?:
    | string[]
    | Record<string, string[] | string>
    | Array<{ msg?: string; loc?: Array<string | number> }>;
}

export interface ApiErrorPayload {
  error?: string | NestedApiError;
  code?: string;
  message?: string;
  detail?: string | Array<{ msg?: string; loc?: Array<string | number> }>;
}

export interface TelegramLinkResponse {
  token: string;
  bot_username: string;
  deep_link_url: string;
  expires_in_seconds: number;
}

export interface BoostPackageItem {
  code: "top_bump" | "category_featured" | "home_featured" | string;
  name_km: string;
  name_en: string;
  price_usd: string;
  duration_days: number;
  description_km: string;
  description_en: string;
}

export interface BoostPackagesResponse {
  items: BoostPackageItem[];
  khqr: {
    merchant_name: string;
    account_hint: string;
    image_url?: string;
  };
}

export interface BoostOrderItem {
  id: string;
  listing_id: string;
  listing_title?: string;
  listing_canonical_path?: string;
  seller_id: string;
  seller_name: string;
  package_type: string;
  amount_usd: string;
  reference_code: string;
  status: "pending" | "approved" | "rejected" | "expired" | "revoked" | string;
  starts_at: string | null;
  expires_at: string | null;
  reviewed_at: string | null;
  rejection_reason: string;
  created_at: string;
}

export interface SavedSearchItem {
  id: string;
  name: string;
  query_params: Record<string, string>;
  is_active: boolean;
  last_notified_at: string | null;
  created_at: string;
}

export interface AdminOverview {
  active_listings: number;
  total_listings?: number;
  new_listings_7d?: number;
  open_reports: number;
  pending_boosts: number;
  approved_boost_revenue_usd: string;
  total_users: number;
  new_users_7d?: number;
  verified_phone_users: number;
  active_conversations?: number;
}

export interface AdminReportItem {
  id: string;
  listing_id: string;
  listing_title: string;
  listing_canonical_path?: string;
  listing_status: string;
  reporter_id: string;
  reason: string;
  details: string;
  status: string;
  created_at: string;
}

export interface AdminUserItem {
  id: string;
  email: string | null;
  display_name: string;
  avatar_url: string;
  phone_e164: string | null;
  telegram_username: string | null;
  role: string;
  status: string;
  is_identity_verified: boolean;
  is_phone_verified: boolean;
  is_official_shop?: boolean;
  email_verified_at: string | null;
  active_listings_count: number;
  created_at: string;
}

export interface AdminListingItem {
  id: string;
  short_code: string;
  title: string;
  canonical_path: string;
  price_amount: string;
  currency: Currency;
  status: ListingStatus;
  seller_name: string;
  seller_email: string | null;
  view_count: number;
  created_at: string;
}

export interface AdminBlocklistItem {
  id: string;
  identifier_type: string;
  value_normalized: string;
  reason: string;
  expires_at: string | null;
  created_at: string;
}

export interface AdminAuditLogItem {
  id: string;
  actor_name: string;
  actor_email: string | null;
  action: string;
  target_type: string;
  target_id: string;
  reason: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AdminIntegrationsStatus {
  email_backend: string;
  email_configured: boolean;
  default_from_email: string;
  telegram_bot_username: string;
  telegram_bot_configured: boolean;
  telegram_webhook_secret_set: boolean;
  admin_alert_backend: string;
  admin_telegram_chat_id_set: boolean;
  expected_webhook_url: string;
}

export interface PasskeyItem {
  id: string;
  device_name: string;
  backed_up: boolean;
  transports: string[];
  created_at: string;
  last_used_at: string | null;
}

export interface PasskeyOptionsResponse {
  challenge_id: string;
  options: Record<string, unknown>;
}

export interface ChatParticipant {
  id: string;
  username?: string | null;
  display_name: string;
  avatar_url: string;
  is_verified_contact: boolean;
  is_phone_verified?: boolean;
  is_active: boolean;
}

export interface ChatListingSnapshot {
  id: string | null;
  title: string;
  price: string;
  thumb_url: string | null;
  canonical_path: string | null;
  is_available: boolean;
}

export interface ChatConversationItem {
  id: string;
  listing: ChatListingSnapshot;
  counterparty: ChatParticipant;
  role: "buyer" | "seller";
  status: "active" | "blocked";
  blocked_by_me: boolean;
  unread_count: number;
  last_message_preview: string;
  last_message_at: string | null;
  created_at: string;
}

export interface ChatMessageReactionSummary {
  emoji: string;
  count: number;
  reacted_by_me: boolean;
}

export interface ChatReactionUpdate {
  message_id: string;
  reactions: ChatMessageReactionSummary[];
}

export interface ChatReactResponse {
  message_id: string;
  reactions: ChatMessageReactionSummary[];
}

export interface ChatMessageItem {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_name: string;
  message_type: "text" | "audio" | "system";
  body: string;
  media_url?: string | null;
  media_mime?: string | null;
  media_duration_sec?: number | null;
  reactions?: ChatMessageReactionSummary[];
  created_at: string;
}

export interface ChatMessagesResponse {
  conversation: ChatConversationItem;
  items: ChatMessageItem[];
  reaction_updates?: ChatReactionUpdate[];
  server_time?: string;
  has_more: boolean;
}

export interface ChatUnreadCountResponse {
  unread_count: number;
}
