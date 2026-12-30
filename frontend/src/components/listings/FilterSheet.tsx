"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { CategoryItem, LocationItem } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import {
  groupCategoriesByParent,
  groupLocationsByProvince,
  normalizeNumericInput,
} from "@/lib/utils";

interface FilterValues {
  q?: string;
  category?: string;
  location?: string;
  min_price?: string;
  max_price?: string;
  condition?: string;
  price_type?: string;
  on_sale?: string;
  sort?: string;
}

interface FilterSheetProps {
  categories: CategoryItem[];
  locations: LocationItem[];
  current: FilterValues;
}

function FilterFormFields({
  categories,
  locations,
  current,
  onDone,
}: FilterSheetProps & { onDone?: () => void }) {
  const { lang, t } = useI18n();
  const router = useRouter();
  const [q, setQ] = useState(current.q || "");
  const [category, setCategory] = useState(current.category || "");
  const [location, setLocation] = useState(current.location || "");
  const [minPrice, setMinPrice] = useState(current.min_price || "");
  const [maxPrice, setMaxPrice] = useState(current.max_price || "");
  const [condition, setCondition] = useState(current.condition || "");
  const [priceType, setPriceType] = useState(current.price_type || "");
  const [onSale, setOnSale] = useState(current.on_sale === "true");
  const [sort, setSort] = useState(current.sort || "newest");

  useEffect(() => {
    setQ(current.q || "");
    setCategory(current.category || "");
    setLocation(current.location || "");
    setMinPrice(current.min_price || "");
    setMaxPrice(current.max_price || "");
    setCondition(current.condition || "");
    setPriceType(current.price_type || "");
    setOnSale(current.on_sale === "true");
    setSort(current.sort || "newest");
  }, [
    current.q,
    current.category,
    current.location,
    current.min_price,
    current.max_price,
    current.condition,
    current.price_type,
    current.on_sale,
    current.sort,
  ]);

  const groupedCategories = groupCategoriesByParent(categories);
  const groupedLocations = groupLocationsByProvince(locations);

  function apply(e: FormEvent) {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (q.trim()) qs.set("q", q.trim());
    if (category) qs.set("category", category);
    if (location) qs.set("location", location);
    const normMin = normalizeNumericInput(minPrice);
    const normMax = normalizeNumericInput(maxPrice);
    if (normMin) qs.set("min_price", normMin);
    if (normMax) qs.set("max_price", normMax);
    if (condition) qs.set("condition", condition);
    if (priceType) qs.set("price_type", priceType);
    if (onSale) qs.set("on_sale", "true");
    if (sort && sort !== "newest") qs.set("sort", sort);
    const str = qs.toString();
    router.push(str ? `/search?${str}` : "/search");
    onDone?.();
  }

  function reset() {
    setQ("");
    setCategory("");
    setLocation("");
    setMinPrice("");
    setMaxPrice("");
    setCondition("");
    setPriceType("");
    setOnSale(false);
    setSort("newest");
    router.push("/search");
    onDone?.();
  }

  return (
    <form onSubmit={apply} className="space-y-4">
      <div>
        <Label htmlFor="filter-q">{t.search.title}</Label>
        <Input
          id="filter-q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t.header.searchPlaceholder}
        />
      </div>

      <div>
        <Label htmlFor="filter-category">{t.search.category}</Label>
        <Select
          id="filter-category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">{t.search.all}</option>
          {groupedCategories.map(({ root, children }) => {
            const rootName = lang === "km" ? root.name_km : root.name_en;
            if (children.length === 0) {
              return (
                <option key={root.id} value={root.slug}>
                  {rootName}
                </option>
              );
            }
            return (
              <optgroup key={root.id} label={rootName}>
                <option value={root.slug}>
                  {lang === "km"
                    ? `ទាំងអស់ក្នុង ${root.name_km}`
                    : `All ${root.name_en}`}
                </option>
                {children.map((sub) => (
                  <option key={sub.id} value={sub.slug}>
                    {lang === "km" ? sub.name_km : sub.name_en}
                  </option>
                ))}
              </optgroup>
            );
          })}
        </Select>
      </div>

      <div>
        <Label htmlFor="filter-location">{t.search.location}</Label>
        <Select
          id="filter-location"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
        >
          <option value="">{t.header.allLocations}</option>
          {groupedLocations.map(({ province, districts }) => {
            const provName = lang === "km" ? province.name_km : province.name_en;
            if (districts.length === 0) {
              return (
                <option key={province.id} value={province.slug}>
                  {provName}
                </option>
              );
            }
            return (
              <optgroup key={province.id} label={provName}>
                <option value={province.slug}>{provName}</option>
                {districts.map((loc) => (
                  <option key={loc.id} value={loc.slug}>
                    {lang === "km" ? loc.name_km : loc.name_en}
                  </option>
                ))}
              </optgroup>
            );
          })}
        </Select>
      </div>

      <div>
        <Label>{t.search.priceRange}</Label>
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="text"
            inputMode="decimal"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            placeholder={t.search.minPrice}
            aria-label={t.search.minPrice}
            className="tabular-nums"
          />
          <Input
            type="text"
            inputMode="decimal"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder={t.search.maxPrice}
            aria-label={t.search.maxPrice}
            className="tabular-nums"
          />
        </div>
      </div>

      <div>
        <Label htmlFor="filter-price-type">{t.search.priceType}</Label>
        <Select
          id="filter-price-type"
          value={priceType}
          onChange={(e) => setPriceType(e.target.value)}
        >
          <option value="">{t.search.all}</option>
          <option value="fixed">{t.listing.fixed}</option>
          <option value="negotiable">{t.listing.negotiable}</option>
          <option value="free">{t.listing.free}</option>
        </Select>
      </div>

      <div>
        <Label htmlFor="filter-condition">{t.search.condition}</Label>
        <Select
          id="filter-condition"
          value={condition}
          onChange={(e) => setCondition(e.target.value)}
        >
          <option value="">{t.search.all}</option>
          <option value="new">{t.search.conditionNew}</option>
          <option value="like_new">{t.search.conditionLikeNew}</option>
          <option value="used">{t.search.conditionUsed}</option>
          <option value="refurbished">{t.search.conditionRefurbished}</option>
          <option value="for_parts">{t.search.conditionForParts}</option>
        </Select>
      </div>

      <div>
        <Label htmlFor="filter-sort">{t.search.sort}</Label>
        <Select
          id="filter-sort"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="newest">{t.search.sortNewest}</option>
          <option value="price_asc">{t.search.sortPriceAsc}</option>
          <option value="price_desc">{t.search.sortPriceDesc}</option>
        </Select>
      </div>

      <label
        htmlFor="filter-on-sale"
        className="flex min-h-[44px] items-center gap-2.5 rounded-card border border-border bg-muted/30 px-3 py-2 text-sm font-semibold text-foreground cursor-pointer"
      >
        <input
          id="filter-on-sale"
          type="checkbox"
          checked={onSale}
          onChange={(e) => setOnSale(e.target.checked)}
          className="h-4 w-4 accent-destructive"
        />
        <span>{t.search.onSaleOnly}</span>
      </label>

      <div className="flex gap-2 pt-2">
        <Button type="button" variant="outline" onClick={reset} className="flex-1">
          {t.search.resetFilters}
        </Button>
        <Button type="submit" className="flex-1">
          {t.search.applyFilters}
        </Button>
      </div>
    </form>
  );
}

export function FilterSheet({ categories, locations, current }: FilterSheetProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  const activeCount = [
    current.category,
    current.location,
    current.min_price,
    current.max_price,
    current.condition,
    current.price_type,
    current.on_sale === "true" ? "true" : "",
  ].filter(Boolean).length;

  return (
    <>
      <div className="lg:hidden">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button type="button" variant="outline">
              <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.search.filters}</span>
              {activeCount > 0 && (
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-chip bg-primary px-1.5 text-xs font-bold text-primary-foreground tabular-nums">
                  {activeCount}
                </span>
              )}
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom">
            <SheetHeader>
              <SheetTitle>{t.search.filters}</SheetTitle>
            </SheetHeader>
            <div className="p-4">
              <FilterFormFields
                categories={categories}
                locations={locations}
                current={current}
                onDone={() => setOpen(false)}
              />
            </div>
          </SheetContent>
        </Sheet>
      </div>

      <aside className="hidden lg:block rounded-card border border-border bg-card p-4 shadow-card h-fit">
        <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-foreground">
          <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span>{t.search.filters}</span>
          {activeCount > 0 && (
            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-chip bg-primary px-1.5 text-xs font-bold text-primary-foreground tabular-nums">
              {activeCount}
            </span>
          )}
        </h2>
        <FilterFormFields
          categories={categories}
          locations={locations}
          current={current}
        />
      </aside>
    </>
  );
}
