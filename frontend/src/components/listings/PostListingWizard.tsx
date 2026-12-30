"use client";

import Image from "next/image";
import Link from "next/link";
import { ChangeEvent, FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  MapPin,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CustomSelect, CustomSelectOption } from "@/components/ui/custom-select";
import { FieldError, Input, Label, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ShareCard } from "./ShareCard";
import { CategoryIcon } from "./CategoryIcon";
import { bffFetch, localizeApiError } from "@/lib/api/client";
import { compressListingImage } from "@/lib/media/compressImage";
import type {
  CategoryItem,
  Currency,
  ListingCondition,
  ListingDetailItem,
  ListingImageItem,
  LocationItem,
  PriceType,
  PrivateUser,
} from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import {
  FX_KHR_PER_USD,
  cn,
  formatKhr,
  formatUsd,
  groupCategoriesByParent,
  groupLocationsByProvince,
  normalizeNumericInput,
} from "@/lib/utils";

interface PostListingWizardProps {
  mode: "create" | "edit";
  categories: CategoryItem[];
  locations: LocationItem[];
  user: PrivateUser | null;
  existing?: ListingDetailItem;
}

const DRAFT_STORAGE_KEY = "mekong_sell_draft_v1";

export function PostListingWizard({
  mode,
  categories,
  locations,
  user,
  existing,
}: PostListingWizardProps) {
  const { lang, t } = useI18n();
  const [step, setStep] = useState(mode === "edit" ? 2 : 1);
  const draftHydratedRef = useRef(false);

  const [images, setImages] = useState<ListingImageItem[]>(
    existing?.images ?? []
  );
  const [uploading, setUploading] = useState(false);

  const [categoryId, setCategoryId] = useState(
    existing?.category.id ?? ""
  );
  const [attributes, setAttributes] = useState<Record<string, string>>(
    () => {
      const init: Record<string, string> = {};
      if (existing?.attributes) {
        for (const [k, v] of Object.entries(existing.attributes)) {
          if (v !== null && v !== undefined) init[k] = String(v);
        }
      }
      return init;
    }
  );

  const [title, setTitle] = useState(existing?.title ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [priceRaw, setPriceRaw] = useState(existing?.price_amount ?? "");
  const [originalPriceRaw, setOriginalPriceRaw] = useState(
    existing?.original_price_amount ?? ""
  );
  const [currency, setCurrency] = useState<Currency>(
    existing?.currency ?? "USD"
  );
  const [priceType, setPriceType] = useState<PriceType>(
    existing?.price_type ?? "fixed"
  );
  const [condition, setCondition] = useState<ListingCondition>(
    existing?.condition ?? "used"
  );

  const [locationId, setLocationId] = useState(
    existing?.location.id ?? user?.default_province_id ?? ""
  );
  const [allowPhone, setAllowPhone] = useState(
    existing ? existing.allow_phone : Boolean(user?.phone_e164)
  );
  const [allowTelegram, setAllowTelegram] = useState(
    existing ? existing.allow_telegram : Boolean(user?.telegram_username)
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    title?: string;
    price?: string;
    originalPrice?: string;
    location?: string;
  }>({});
  const [published, setPublished] = useState<ListingDetailItem | null>(null);

  // Restore draft from sessionStorage on create flow
  useEffect(() => {
    if (mode !== "create" || draftHydratedRef.current) return;
    draftHydratedRef.current = true;
    try {
      const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as Record<string, unknown>;
      if (typeof d.categoryId === "string" && d.categoryId) setCategoryId(d.categoryId);
      if (d.attributes && typeof d.attributes === "object") {
        setAttributes(d.attributes as Record<string, string>);
      }
      if (typeof d.title === "string") setTitle(d.title);
      if (typeof d.description === "string") setDescription(d.description);
      if (typeof d.priceRaw === "string") setPriceRaw(d.priceRaw);
      if (typeof d.originalPriceRaw === "string") setOriginalPriceRaw(d.originalPriceRaw);
      if (d.currency === "USD" || d.currency === "KHR") setCurrency(d.currency);
      if (d.priceType === "fixed" || d.priceType === "negotiable" || d.priceType === "free") {
        setPriceType(d.priceType);
      }
      if (
        d.condition === "new" ||
        d.condition === "like_new" ||
        d.condition === "used" ||
        d.condition === "refurbished" ||
        d.condition === "for_parts"
      ) {
        setCondition(d.condition);
      }
      if (typeof d.locationId === "string" && d.locationId) setLocationId(d.locationId);
    } catch {
      // Restricted WebView or corrupted draft
    }
  }, [mode]);

  // Auto-save draft fields in sessionStorage on create flow
  useEffect(() => {
    if (mode !== "create" || !draftHydratedRef.current || published) return;
    try {
      window.sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          categoryId,
          attributes,
          title,
          description,
          priceRaw,
          originalPriceRaw,
          currency,
          priceType,
          condition,
          locationId,
        })
      );
    } catch {
      // Ignore quota or WebView errors
    }
  }, [
    mode,
    published,
    categoryId,
    attributes,
    title,
    description,
    priceRaw,
    originalPriceRaw,
    currency,
    priceType,
    condition,
    locationId,
  ]);

  const groupedCategories = useMemo(
    () => groupCategoriesByParent(categories),
    [categories]
  );

  const groupedLocations = useMemo(
    () => groupLocationsByProvince(locations),
    [locations]
  );

  const { locationOptions, locationGroupIcons } = useMemo(() => {
    const opts: CustomSelectOption[] = [];
    const icons: Record<string, ReactNode> = {};
    groupedLocations.forEach(({ province, districts }) => {
      const provName = lang === "km" ? province.name_km : province.name_en;
      const pinIcon = (
        <MapPin className="h-3.5 w-3.5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
      );
      if (districts.length === 0) {
        opts.push({
          value: province.id,
          label: provName,
          icon: pinIcon,
          searchText: `${province.name_km} ${province.name_en}`,
        });
      } else {
        icons[provName] = pinIcon;
        opts.push({
          value: province.id,
          label: provName,
          triggerLabel: provName,
          group: provName,
          searchText: `${province.name_km} ${province.name_en}`,
        });
        districts.forEach((dist) => {
          opts.push({
            value: dist.id,
            label: lang === "km" ? dist.name_km : dist.name_en,
            group: provName,
            searchText: `${dist.name_km} ${dist.name_en} ${province.name_km} ${province.name_en}`,
          });
        });
      }
    });
    return { locationOptions: opts, locationGroupIcons: icons };
  }, [groupedLocations, lang]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === categoryId) ?? null,
    [categories, categoryId]
  );

  const parentCategory = useMemo(() => {
    if (!selectedCategory?.parent_id) return null;
    return categories.find((c) => c.id === selectedCategory.parent_id) ?? null;
  }, [categories, selectedCategory]);

  const attributeFields = useMemo(() => {
    const schema =
      selectedCategory?.attribute_schema?.fields &&
      Object.keys(selectedCategory.attribute_schema.fields).length > 0
        ? selectedCategory.attribute_schema.fields
        : parentCategory?.attribute_schema?.fields ?? {};
    return schema;
  }, [selectedCategory, parentCategory]);

  const normalizedPriceStr = normalizeNumericInput(priceRaw);
  const parsedPrice = parseFloat(normalizedPriceStr);
  const normalizedOrigPriceStr = normalizeNumericInput(originalPriceRaw);
  const parsedOrigPrice = parseFloat(normalizedOrigPriceStr);
  const hasOrigPriceInput = priceType !== "free" && normalizedOrigPriceStr !== "";
  const discountPreviewPct =
    hasOrigPriceInput &&
    Number.isFinite(parsedPrice) &&
    parsedPrice > 0 &&
    Number.isFinite(parsedOrigPrice) &&
    parsedOrigPrice > parsedPrice
      ? Math.round(((parsedOrigPrice - parsedPrice) / parsedOrigPrice) * 100)
      : null;
  const origPriceInvalid =
    hasOrigPriceInput &&
    (discountPreviewPct === null ||
      discountPreviewPct < 5 ||
      discountPreviewPct > 70);
  const khrBelowMin =
    priceType !== "free" &&
    currency === "KHR" &&
    Number.isFinite(parsedPrice) &&
    parsedPrice > 0 &&
    parsedPrice < 1000;

  const convertedPreview = useMemo(() => {
    if (priceType === "free" || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      return null;
    }
    return currency === "USD"
      ? `≈ ${formatKhr(parsedPrice * FX_KHR_PER_USD)}`
      : `≈ ${formatUsd(parsedPrice / FX_KHR_PER_USD)}`;
  }, [currency, parsedPrice, priceType]);

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-card border border-border bg-card p-6 text-center space-y-4">
        <h1 className="text-xl font-bold text-foreground">
          {t.auth.loginTitle}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t.home.heroSubtitle}
        </p>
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

  if (published) {
    return (
      <div className="mx-auto max-w-xl space-y-5">
        <Alert variant="verified">
          <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
          <div className="space-y-1">
            <AlertTitle>{t.sell.publishedSuccess}</AlertTitle>
            <AlertDescription>{t.sell.shareYourListing}</AlertDescription>
          </div>
        </Alert>

        <ShareCard
          title={published.title}
          canonicalPath={published.canonical_path}
        />

        <div className="flex flex-wrap gap-3">
          <Button asChild variant="cta" className="flex-1">
            <Link href={published.canonical_path}>{t.sell.viewListing}</Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => {
              try {
                window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
              } catch {
                // Ignore
              }
              setPublished(null);
              setStep(1);
              setImages([]);
              setTitle("");
              setDescription("");
              setPriceRaw("");
              setAttributes({});
            }}
          >
            {t.sell.postAnother}
          </Button>
        </div>
      </div>
    );
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      const remaining = Math.max(0, 8 - images.length);
      const list = Array.from(files).slice(0, remaining);
      for (const file of list) {
        const readyFile = await compressListingImage(file);
        const fd = new FormData();
        fd.append("file", readyFile);
        const uploaded = await bffFetch<ListingImageItem>("media/upload", {
          method: "POST",
          body: fd,
        });
        setImages((prev) => [...prev, uploaded]);
      }
    } catch (err) {
      setError(localizeApiError(err, lang, "Image upload failed."));
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  function makeCover(idx: number) {
    setImages((prev) => {
      if (idx <= 0 || idx >= prev.length) return prev;
      const copy = [...prev];
      const [picked] = copy.splice(idx, 1);
      return [picked, ...copy];
    });
  }

  async function removePhoto(img: ListingImageItem) {
    setImages((prev) => prev.filter((item) => item.id !== img.id));
    if (img.status === "staged") {
      try {
        await bffFetch(`media/${img.id}`, { method: "DELETE" });
      } catch {
        // Staged image cleanup cron handles orphans safely
      }
    }
  }

  function buildTypedAttributes(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [key, spec] of Object.entries(attributeFields)) {
      const raw = (attributes[key] || "").trim();
      if (!raw) continue;
      if (spec.type === "int") {
        const n = parseInt(normalizeNumericInput(raw), 10);
        if (Number.isFinite(n)) out[key] = n;
      } else if (spec.type === "number") {
        const n = parseFloat(normalizeNumericInput(raw));
        if (Number.isFinite(n)) out[key] = n;
      } else {
        out[key] = raw;
      }
    }
    return out;
  }

  function validateStep(stepNum: number): string | null {
    if (stepNum === 1 && images.length === 0) {
      return t.sell.photoRequired;
    }
    if (stepNum === 2 && !isCategoryLocked && !categoryId) {
      return t.sell.categoryRequired;
    }
    if (stepNum === 3) {
      const next: { title?: string; price?: string; originalPrice?: string } = {};
      if (title.trim().length < 3) {
        next.title = t.sell.titleRequired;
      }
      if (priceType !== "free") {
        if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
          next.price = t.sell.priceRequired;
        } else if (khrBelowMin) {
          next.price = t.sell.khrMinWarning;
        }
        if (origPriceInvalid) {
          next.originalPrice = t.sell.originalPriceInvalid;
        }
      }
      setFieldErrors((prev) => ({ ...prev, title: next.title, price: next.price, originalPrice: next.originalPrice }));
      if (next.title) return next.title;
      if (next.price) return next.price;
      if (next.originalPrice) return next.originalPrice;
    }
    if (stepNum === 4) {
      if (!locationId) {
        setFieldErrors((prev) => ({ ...prev, location: t.sell.locationRequired }));
        return t.sell.locationRequired;
      }
      setFieldErrors((prev) => ({ ...prev, location: undefined }));
    }
    return null;
  }

  function handleNextStep() {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setStep((s) => Math.min(4, s + 1));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const step1Err = validateStep(1);
    if (step1Err) {
      setStep(1);
      setError(step1Err);
      return;
    }
    const step2Err = validateStep(2);
    if (step2Err) {
      setStep(2);
      setError(step2Err);
      return;
    }
    const step3Err = validateStep(3);
    if (step3Err) {
      setStep(3);
      setError(step3Err);
      return;
    }
    const step4Err = validateStep(4);
    if (step4Err) {
      setStep(4);
      setError(step4Err);
      return;
    }
    if (!allowPhone && !allowTelegram) {
      setError(t.sell.missingContactWarning);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...(mode === "create" || !existing?.published_at
          ? { category_id: categoryId }
          : {}),
        location_id: locationId,
        title: title.trim(),
        description: description.trim(),
        price_amount: priceType === "free" ? "0" : normalizedPriceStr || "0",
        currency,
        ...(priceType !== "free" && normalizedOrigPriceStr
          ? { original_price_amount: normalizedOrigPriceStr }
          : mode === "edit" && existing?.original_price_amount
          ? { clear_discount: true }
          : {}),
        price_type: priceType,
        condition,
        allow_phone: allowPhone,
        allow_telegram: allowTelegram,
        attributes: buildTypedAttributes(),
        image_ids: images.map((i) => i.id),
      };

      const result =
        mode === "edit" && existing
          ? await bffFetch<ListingDetailItem>(`listings/${existing.id}`, {
              method: "PATCH",
              body: JSON.stringify(payload),
            })
          : await bffFetch<ListingDetailItem>("listings/", {
              method: "POST",
              body: JSON.stringify({
                ...payload,
                category_id: categoryId,
                publish: true,
              }),
            });

      try {
        window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // Ignore
      }
      setPublished(result);
    } catch (err) {
      setError(localizeApiError(err, lang, "Failed to save listing."));
    } finally {
      setSubmitting(false);
    }
  }

  const steps = [
    { num: 1, label: t.sell.stepPhotos },
    { num: 2, label: t.sell.stepCategory },
    { num: 3, label: t.sell.stepDetails },
    { num: 4, label: t.sell.stepContact },
  ];

  const isCategoryLocked =
    mode === "edit" && Boolean(existing?.published_at);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-xl sm:text-2xl font-bold text-foreground">
        {mode === "edit" ? t.sell.editTitle : t.sell.pageTitle}
      </h1>

      {!user.is_identity_verified && (
        <Alert variant="warning">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2 w-full">
            <span>{t.sell.verifyRequiredBanner}</span>
            <Link
              href="/me/profile"
              className="font-bold underline underline-offset-2"
            >
              {t.nav.profile}
            </Link>
          </AlertDescription>
        </Alert>
      )}

      <ol className="grid grid-cols-4 gap-2" aria-label="Steps">
        {steps.map((s) => (
          <li key={s.num}>
            <button
              type="button"
              onClick={() => setStep(s.num)}
              className={cn(
                "flex min-h-[44px] w-full flex-col items-center justify-center rounded-btn border px-2 py-1.5 text-xs font-semibold transition-colors",
                step === s.num
                  ? "border-primary bg-chip-bg text-chip-fg"
                  : step > s.num
                  ? "border-verified/40 bg-verified-soft text-verified-soft-fg"
                  : "border-border bg-card text-muted-foreground"
              )}
            >
              <span className="tabular-nums">{s.num}</span>
              <span className="truncate max-w-full">{s.label}</span>
            </button>
          </li>
        ))}
      </ol>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-card border border-border bg-card p-4 sm:p-6 shadow-card space-y-5"
      >
        <p className="text-xs text-muted-foreground">{t.sell.requiredHint}</p>
        {step === 1 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="photo-upload" required className="mb-0 flex-1">
                {t.sell.uploadHint}
              </Label>
              <div className="flex items-center gap-2 shrink-0">
                {images.length === 0 && (
                  <span className="rounded-chip border border-warning-border/60 bg-warning-bg px-2 py-0.5 text-[11px] font-semibold text-warning-fg">
                    {t.sell.photoRequiredBadge}
                  </span>
                )}
                <span className="rounded-chip bg-muted px-2 py-0.5 text-xs font-bold text-foreground tabular-nums">
                  {images.length}/8
                </span>
              </div>
            </div>
            <label
              htmlFor="photo-upload"
              className={cn(
                "flex min-h-[120px] cursor-pointer flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed bg-muted/40 px-4 py-6 text-center hover:border-primary transition-colors",
                error === t.sell.photoRequired && images.length === 0
                  ? "border-destructive bg-destructive-soft/40"
                  : "border-border-strong"
              )}
            >
              {uploading ? (
                <Loader2 className="h-6 w-6 animate-spin text-primary" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Upload className="h-6 w-6 text-primary" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span className="text-sm font-semibold text-foreground">
                {uploading ? t.sell.uploading : t.sell.uploadButton}
              </span>
              <input
                id="photo-upload"
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                onChange={handleFileChange}
                className="sr-only"
                disabled={uploading || images.length >= 8}
              />
            </label>

            {images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {images.map((img, idx) => (
                  <div
                    key={img.id}
                    className="relative overflow-hidden rounded-btn border border-border bg-muted"
                  >
                    <div className="relative aspect-square w-full">
                      <Image
                        src={img.thumb_url || img.display_url}
                        alt=""
                        fill
                        sizes="160px"
                        className="object-cover"
                      />
                    </div>
                    {idx === 0 && (
                      <span className="absolute left-1.5 top-1.5 rounded-chip bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
                        {t.sell.coverPhoto}
                      </span>
                    )}
                    <div className="flex items-center justify-between gap-1 p-1 bg-card">
                      {idx > 0 ? (
                        <button
                          type="button"
                          onClick={() => makeCover(idx)}
                          aria-label={t.sell.setCover}
                          className="inline-flex min-h-[44px] min-w-[44px] flex-1 items-center justify-center rounded text-xs font-semibold text-primary hover:bg-muted"
                        >
                          <Star className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      ) : (
                        <span className="flex-1" />
                      )}
                      <button
                        type="button"
                        onClick={() => removePhoto(img)}
                        aria-label={t.sell.removePhoto}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded text-destructive hover:bg-muted"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            {!isCategoryLocked && (
              <div className="space-y-3">
                <p className="text-sm font-bold text-foreground">
                  {t.sell.pickMainCategory}
                  <span className="ml-0.5 font-bold text-destructive" aria-hidden="true">
                    *
                  </span>
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {groupedCategories.map(({ root }) => {
                    const activeRootId = selectedCategory?.parent_id || selectedCategory?.id;
                    const isRootSelected = activeRootId === root.id;
                    return (
                      <button
                        key={root.id}
                        type="button"
                        onClick={() => {
                          setCategoryId(root.id);
                          setAttributes({});
                        }}
                        className={cn(
                          "flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-card border p-2 text-center transition-colors",
                          isRootSelected
                            ? "border-primary bg-chip-bg text-chip-fg ring-1 ring-primary"
                            : "border-border bg-card text-foreground hover:border-primary/60"
                        )}
                      >
                        <CategoryIcon icon={root.icon || root.slug} className="h-5 w-5" />
                        <span className="line-clamp-2 text-xs font-semibold leading-[1.3]">
                          {lang === "km" ? root.name_km : root.name_en}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {(() => {
                  const activeRootId = selectedCategory?.parent_id || selectedCategory?.id;
                  const activeGroup = activeRootId
                    ? groupedCategories.find((g) => g.root.id === activeRootId)
                    : undefined;
                  const subs = activeGroup?.children ?? [];
                  if (subs.length === 0) return null;
                  return (
                    <div className="space-y-2 pt-1">
                      <p className="text-xs font-bold text-muted-foreground">
                        {t.sell.pickSubCategory}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {subs.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              setCategoryId(sub.id);
                              setAttributes({});
                            }}
                            className={cn(
                              "inline-flex min-h-[44px] items-center rounded-chip border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                              categoryId === sub.id
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-card text-foreground hover:border-primary"
                            )}
                          >
                            {lang === "km" ? sub.name_km : sub.name_en}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {selectedCategory && (
              <div
                data-testid="selected-category-summary"
                className="flex flex-wrap items-center gap-2 rounded-card border border-border bg-chip-bg/60 px-3.5 py-2.5 text-sm font-semibold text-chip-fg"
              >
                {isCategoryLocked ? (
                  <Lock className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                )}
                <span>
                  {parentCategory
                    ? `${lang === "km" ? parentCategory.name_km : parentCategory.name_en} › ${
                        lang === "km" ? selectedCategory.name_km : selectedCategory.name_en
                      }`
                    : lang === "km"
                    ? selectedCategory.name_km
                    : selectedCategory.name_en}
                </span>
              </div>
            )}
            {isCategoryLocked && (
              <p className="text-xs text-warning-fg">
                {t.sell.categoryLockedNote}
              </p>
            )}

            {Object.keys(attributeFields).length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border">
                {Object.entries(attributeFields).map(([key, spec]) => {
                  const label =
                    lang === "km"
                      ? spec.label_km || key
                      : spec.label_en || key;
                  return (
                    <div key={key}>
                      <Label htmlFor={`attr-${key}`}>
                        {label}
                      </Label>
                      {spec.type === "enum" && spec.choices ? (
                        <CustomSelect
                          id={`attr-${key}`}
                          value={attributes[key] || ""}
                          onValueChange={(val) =>
                            setAttributes((prev) => ({
                              ...prev,
                              [key]: val,
                            }))
                          }
                          placeholder="—"
                          options={[
                            { value: "", label: "—" },
                            ...spec.choices.map((ch) => ({ value: ch, label: ch })),
                          ]}
                        />
                      ) : (
                        <Input
                          id={`attr-${key}`}
                          type={
                            spec.type === "int" || spec.type === "number"
                              ? "text"
                              : "text"
                          }
                          inputMode={
                            spec.type === "int" || spec.type === "number"
                              ? "decimal"
                              : "text"
                          }
                          value={attributes[key] || ""}
                          onChange={(e) =>
                            setAttributes((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }))
                          }
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div>
              <Label htmlFor="sell-title" required>{t.sell.titleLabel}</Label>
              <Input
                id="sell-title"
                value={title}
                invalid={Boolean(fieldErrors.title)}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (fieldErrors.title) setFieldErrors((prev) => ({ ...prev, title: undefined }));
                }}
                placeholder={t.sell.titlePlaceholder}
                maxLength={140}
              />
              <FieldError message={fieldErrors.title} />
            </div>

            <div>
              <Label htmlFor="sell-desc">{t.sell.descriptionLabel}</Label>
              <Textarea
                id="sell-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t.sell.descriptionPlaceholder}
                maxLength={4000}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-1">
                <Label htmlFor="sell-price-type" required>{t.sell.priceTypeLabel}</Label>
                <CustomSelect
                  id="sell-price-type"
                  value={priceType}
                  onValueChange={(val) => setPriceType(val as PriceType)}
                  required
                  options={[
                    { value: "fixed", label: t.listing.fixed },
                    { value: "negotiable", label: t.listing.negotiable },
                    { value: "free", label: t.listing.free },
                  ]}
                />
              </div>
              <div className="sm:col-span-1">
                <Label htmlFor="sell-currency" required={priceType !== "free"}>
                  {t.sell.currencyLabel}
                </Label>
                <CustomSelect
                  id="sell-currency"
                  value={currency}
                  onValueChange={(val) => setCurrency(val as Currency)}
                  disabled={priceType === "free"}
                  required={priceType !== "free"}
                  options={[
                    { value: "USD", label: "USD ($)" },
                    { value: "KHR", label: "KHR (៛)" },
                  ]}
                />
              </div>
              <div className="sm:col-span-1">
                <Label htmlFor="sell-price" required={priceType !== "free"}>
                  {t.sell.priceLabel}
                </Label>
                <Input
                  id="sell-price"
                  type="text"
                  inputMode="decimal"
                  value={priceType === "free" ? "0" : priceRaw}
                  invalid={Boolean(fieldErrors.price)}
                  onChange={(e) => {
                    setPriceRaw(e.target.value);
                    if (fieldErrors.price) setFieldErrors((prev) => ({ ...prev, price: undefined }));
                  }}
                  disabled={priceType === "free"}
                  className="tabular-nums"
                />
                <FieldError message={fieldErrors.price} />
              </div>
            </div>

            {convertedPreview && (
              <p className="text-xs font-semibold text-primary tabular-nums">
                {convertedPreview} (1 USD = {FX_KHR_PER_USD.toLocaleString()} ៛)
              </p>
            )}

            {priceType !== "free" && (
              <div className="space-y-1.5">
                <Label htmlFor="sell-original-price">
                  {t.sell.originalPriceLabel}
                </Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="sell-original-price"
                    type="text"
                    inputMode="decimal"
                    value={originalPriceRaw}
                    onChange={(e) => setOriginalPriceRaw(e.target.value)}
                    placeholder={currency === "KHR" ? "ឧ. 120000" : "ឧ. 100"}
                    className="max-w-[220px] tabular-nums"
                  />
                  {discountPreviewPct !== null &&
                    discountPreviewPct >= 5 &&
                    discountPreviewPct <= 70 && (
                      <span className="inline-flex items-center rounded-chip bg-destructive px-2.5 py-1 text-xs font-extrabold text-destructive-foreground tabular-nums">
                        -{discountPreviewPct}%
                      </span>
                    )}
                </div>
                <p
                  className={cn(
                    "text-xs",
                    origPriceInvalid
                      ? "font-semibold text-destructive"
                      : "text-muted-foreground"
                  )}
                >
                  {origPriceInvalid
                    ? t.sell.originalPriceInvalid
                    : t.sell.originalPriceHint}
                </p>
              </div>
            )}

            {khrBelowMin && (
              <Alert variant="warning">
                <AlertDescription>{t.sell.khrMinWarning}</AlertDescription>
              </Alert>
            )}

            <div>
              <Label htmlFor="sell-condition" required>{t.sell.conditionLabel}</Label>
              <CustomSelect
                id="sell-condition"
                value={condition}
                onValueChange={(val) => setCondition(val as ListingCondition)}
                required
                options={[
                  { value: "new", label: t.search.conditionNew },
                  { value: "like_new", label: t.search.conditionLikeNew },
                  { value: "used", label: t.search.conditionUsed },
                  { value: "refurbished", label: t.search.conditionRefurbished },
                  { value: "for_parts", label: t.search.conditionForParts },
                ]}
              />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div>
              <Label htmlFor="sell-location" required>{t.sell.locationLabel}</Label>
              <CustomSelect
                id="sell-location"
                value={locationId}
                invalid={Boolean(fieldErrors.location)}
                onValueChange={(val) => {
                  setLocationId(val);
                  if (fieldErrors.location) setFieldErrors((prev) => ({ ...prev, location: undefined }));
                }}
                required
                searchable
                placeholder="—"
                searchPlaceholder={t.search.selectSearchPlaceholder}
                emptyText={t.search.selectNoMatch}
                groupIcons={locationGroupIcons}
                options={locationOptions}
              />
              <FieldError message={fieldErrors.location} />
            </div>

            <div className="space-y-3 rounded-card border border-border bg-muted/40 p-4">
              <p className="text-xs font-bold text-foreground">
                {t.sell.stepContact}
                <span className="ml-0.5 font-bold text-destructive" aria-hidden="true">
                  *
                </span>
              </p>
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <Label htmlFor="switch-phone" className="mb-0">
                    {t.sell.allowPhoneLabel}
                  </Label>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {user.phone_e164 || "—"}
                  </p>
                </div>
                <Switch
                  id="switch-phone"
                  checked={allowPhone}
                  onCheckedChange={setAllowPhone}
                  disabled={!user.phone_e164}
                />
              </div>

              <div className="flex items-center justify-between gap-4 pt-3 border-t border-border">
                <div className="min-w-0">
                  <Label htmlFor="switch-telegram" className="mb-0">
                    {t.sell.allowTelegramLabel}
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {user.telegram_username ? `@${user.telegram_username}` : "—"}
                  </p>
                </div>
                <Switch
                  id="switch-telegram"
                  checked={allowTelegram}
                  onCheckedChange={setAllowTelegram}
                  disabled={!user.telegram_username}
                />
              </div>
            </div>

            {(!user.phone_e164 && !user.telegram_username) ||
            (!allowPhone && !allowTelegram) ? (
              <Alert variant="warning">
                <AlertDescription className="flex flex-wrap items-center justify-between gap-2 w-full">
                  <span>{t.sell.missingContactWarning}</span>
                  <Link href="/me/profile" className="font-bold underline">
                    {t.nav.profile}
                  </Link>
                </AlertDescription>
              </Alert>
            ) : null}
          </div>
        )}

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-border">
          {step > 1 ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.sell.back}</span>
            </Button>
          ) : (
            <span />
          )}

          {step < 4 ? (
            <Button type="button" onClick={handleNextStep}>
              <span>{t.sell.next}</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </Button>
          ) : (
            <Button
              type="submit"
              variant="cta"
              disabled={submitting || uploading || khrBelowMin}
            >
              {submitting && (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>
                {mode === "edit"
                  ? submitting
                    ? t.sell.saving
                    : t.sell.saveChanges
                  : submitting
                  ? t.sell.publishing
                  : t.sell.publish}
              </span>
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
