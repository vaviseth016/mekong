"use client";

import { FormEvent, useState } from "react";
import { Loader2, MessageCircle, ShieldCheck, Star } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/input";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { bffFetch, localizeApiError } from "@/lib/api/client";
import type {
  EligibleReviewConversation,
  SellerReviewItem,
  SellerReviewsResponse,
} from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { cn, formatRelativeDate } from "@/lib/utils";

const REVIEW_TAG_KEYS = [
  "item_as_described",
  "fast_reply",
  "punctual_meetup",
  "fair_price",
  "friendly_seller",
] as const;

type ReviewTagKey = (typeof REVIEW_TAG_KEYS)[number];

interface SellerReviewsSectionProps {
  sellerId: string;
  sellerRef: string;
  currentUserId: string | null;
  initialReviews: SellerReviewsResponse;
  initialEligibleConversations: EligibleReviewConversation[];
}

function getTagLabel(tag: string, t: ReturnType<typeof useI18n>["t"]): string {
  const tags = t.trust.tags as Record<string, string>;
  return tags[tag] || tag.replace(/_/g, " ");
}

function StarDisplay({ rating, size = "sm" }: { rating: number; size?: "sm" | "md" }) {
  const iconClass = size === "md" ? "h-5 w-5" : "h-3.5 w-3.5";
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating}/5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={cn(
            iconClass,
            n <= Math.round(rating)
              ? "fill-amber-400 text-amber-500"
              : "text-muted-foreground/40"
          )}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export function SellerReviewsSection({
  sellerId,
  sellerRef,
  currentUserId,
  initialReviews,
  initialEligibleConversations,
}: SellerReviewsSectionProps) {
  const { lang, t } = useI18n();
  const [items, setItems] = useState<SellerReviewItem[]>(initialReviews.items || []);
  const [reviewsCount, setReviewsCount] = useState(
    initialReviews.summary?.reviews_count ?? 0
  );
  const [avgRating, setAvgRating] = useState<number | null>(
    initialReviews.summary?.avg_rating ?? null
  );
  const [eligible, setEligible] = useState<EligibleReviewConversation[]>(
    initialEligibleConversations || []
  );

  const [selectedConvId, setSelectedConvId] = useState<string>(
    initialEligibleConversations?.[0]?.conversation_id || ""
  );
  const [rating, setRating] = useState<number>(5);
  const [selectedTags, setSelectedTags] = useState<ReviewTagKey[]>([]);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const isOwnShop = Boolean(currentUserId && currentUserId === sellerId);

  function toggleTag(tag: ReviewTagKey) {
    setSelectedTags((prev) => {
      if (prev.includes(tag)) return prev.filter((item) => item !== tag);
      if (prev.length >= 4) return prev;
      return [...prev, tag];
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedConvId || submitting) return;
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await bffFetch<{
        review: SellerReviewItem;
        trust: { reviews_count: number; avg_rating: number | null };
      }>(`sellers/${encodeURIComponent(sellerRef)}/reviews`, {
        method: "POST",
        body: JSON.stringify({
          conversation_id: selectedConvId,
          rating,
          tags: selectedTags,
          comment: comment.trim(),
        }),
      });
      setItems((prev) => [res.review, ...prev]);
      setReviewsCount(res.trust.reviews_count);
      setAvgRating(res.trust.avg_rating);
      const nextEligible = eligible.filter(
        (c) => c.conversation_id !== selectedConvId
      );
      setEligible(nextEligible);
      setSelectedConvId(nextEligible[0]?.conversation_id || "");
      setSelectedTags([]);
      setComment("");
      setRating(5);
      setSuccess(t.trust.reviewSubmitted);
    } catch (err) {
      setError(localizeApiError(err, lang, "Could not submit review."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      id="reviews"
      aria-labelledby="seller-reviews-heading"
      className="space-y-4 rounded-card border border-border bg-card p-4 sm:p-6 shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="space-y-0.5">
          <h2
            id="seller-reviews-heading"
            className="flex items-center gap-2 text-base sm:text-lg font-bold text-foreground"
          >
            <ShieldCheck className="h-5 w-5 text-primary" strokeWidth={1.75} aria-hidden="true" />
            <span>{t.trust.reviewsTitle}</span>
          </h2>
          <p className="text-xs text-muted-foreground khmer-safe">
            {t.trust.chatRequiredHint}
          </p>
        </div>

        {avgRating !== null && reviewsCount > 0 && (
          <div className="flex items-center gap-2 rounded-btn border border-border bg-muted/40 px-3 py-1.5">
            <span className="text-lg font-extrabold text-foreground tabular-nums">
              {avgRating.toFixed(1)}
            </span>
            <div className="flex flex-col">
              <StarDisplay rating={avgRating} size="sm" />
              <span className="text-xs text-muted-foreground tabular-nums">
                {reviewsCount} {t.trust.reviewCountLabel}
              </span>
            </div>
          </div>
        )}
      </div>

      {success && (
        <Alert variant="verified">
          <AlertDescription className="khmer-safe">{success}</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription className="khmer-safe">{error}</AlertDescription>
        </Alert>
      )}

      {!isOwnShop && eligible.length > 0 && (
        <form
          onSubmit={handleSubmit}
          className="rounded-btn border border-primary/25 bg-chip-bg/40 p-4 space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-foreground">
            <MessageCircle className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
            <span>{t.trust.rateSeller}</span>
          </div>

          {eligible.length > 1 && (
            <div>
              <Label htmlFor="review-conv-select">{t.trust.selectChatLabel}</Label>
              <Select
                id="review-conv-select"
                value={selectedConvId}
                onChange={(e) => setSelectedConvId(e.target.value)}
              >
                {eligible.map((c) => (
                  <option key={c.conversation_id} value={c.conversation_id}>
                    {c.listing_title || t.chat.deletedListing}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div>
            <Label>{t.trust.ratingLabel}</Label>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  aria-label={`${n} / 5`}
                  aria-pressed={rating === n}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-btn hover:bg-muted transition-colors"
                >
                  <Star
                    className={cn(
                      "h-6 w-6",
                      n <= rating
                        ? "fill-amber-400 text-amber-500"
                        : "text-muted-foreground/40"
                    )}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </button>
              ))}
              <span className="ml-2 text-sm font-bold text-foreground tabular-nums">
                {rating}/5
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>{t.trust.tagsLabel}</Label>
            <div className="flex flex-wrap gap-2">
              {REVIEW_TAG_KEYS.map((tagKey) => {
                const active = selectedTags.includes(tagKey);
                return (
                  <button
                    key={tagKey}
                    type="button"
                    onClick={() => toggleTag(tagKey)}
                    aria-pressed={active}
                    className={cn(
                      "inline-flex min-h-[38px] items-center rounded-chip border px-3 py-1 text-xs font-semibold transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-foreground hover:border-primary"
                    )}
                  >
                    {getTagLabel(tagKey, t)}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <Label htmlFor="review-comment">{t.trust.commentLabel}</Label>
            <Textarea
              id="review-comment"
              rows={2}
              maxLength={500}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={t.trust.commentPlaceholder}
              className="min-h-[76px]"
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={submitting || !selectedConvId}>
              {submitting && (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{submitting ? t.trust.submittingReview : t.trust.submitReview}</span>
            </Button>
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground khmer-safe">
          {t.trust.noReviewsYet}
        </p>
      ) : (
        <div className="divide-y divide-border">
          {items.map((rev) => (
            <article key={rev.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <UserAvatar
                    src={rev.reviewer.avatar_url}
                    name={rev.reviewer.display_name}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-bold text-foreground">
                        {rev.reviewer.display_name}
                      </span>
                      <StarDisplay rating={rev.rating} size="sm" />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatRelativeDate(rev.created_at, lang)}
                      {rev.listing_title ? ` • ${rev.listing_title}` : ""}
                    </p>
                  </div>
                </div>
              </div>

              {rev.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pl-10">
                  {rev.tags.map((tag) => (
                    <Badge key={tag} variant="default" className="text-[11px] py-0 px-2">
                      {getTagLabel(tag, t)}
                    </Badge>
                  ))}
                </div>
              )}

              {rev.comment && (
                <p className="pl-10 text-sm leading-[1.65] text-foreground whitespace-pre-line">
                  {rev.comment}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
