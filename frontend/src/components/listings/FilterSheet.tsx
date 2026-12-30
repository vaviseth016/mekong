"use client";

import { useRouter } from "next/navigation";
import { FormEvent, ReactNode, useEffect, useMemo, useState } from "react";
import { MapPin, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CustomSelect, CustomSelectOption } from "@/components/ui/custom-select";
import { Input, Label } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { CategoryIcon } from "./CategoryIcon";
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

  const { categoryOptions, categoryGroupIcons } = useMemo(() => {
    const opts: CustomSelectOption[] = [{ value: "", label: t.search.all }];
    const icons: Record<string, ReactNode> = {};
    groupedCategories.forEach(({ root, children }) => {
      const rootName = lang === "km" ? root.name_km : root.name_en;
      const rootIcon = (
        <CategoryIcon
          icon={root.icon || root.slug}
          className="h-3.5 w-3.5 text-primary shrink-0"
        />
      );
      if (children.length === 0) {
        opts.push({
          value: root.slug,
          label: rootName,
          icon: rootIcon,
          searchText: `${root.name_km} ${root.name_en}`,
        });
      } else {
        icons[rootName] = rootIcon;
        opts.push({
          value: root.slug,
          label:
            lang === "km"
              ? `ទាំងអស់ក្នុង ${root.name_km}`
              : `All ${root.name_en}`,
          triggerLabel: rootName,
          group: rootName,
          searchText: `${root.name_km} ${root.name_en}`,
        });
        children.forEach((sub) => {
          opts.push({
            value: sub.slug,
            label: lang === "km" ? sub.name_km : sub.name_en,
            group: rootName,
            searchText: `${sub.name_km} ${sub.name_en} ${root.name_km} ${root.name_en}`,
          });
        });
      }
    });
    return { categoryOptions: opts, categoryGroupIcons: icons };
  }, [groupedCategories, lang, t.search.all]);

  const { locationOptions, locationGroupIcons } = useMemo(() => {
    const opts: CustomSelectOption[] = [{ value: "", label: t.header.allLocations }];
    const icons: Record<string, ReactNode> = {};
    groupedLocations.forEach(({ province, districts }) => {
      const provName = lang === "km" ? province.name_km : province.name_en;
      const pinIcon = (
        <MapPin className="h-3.5 w-3.5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
      );
      if (districts.length === 0) {
        opts.push({
          value: province.slug,
          label: provName,
          icon: pinIcon,
          searchText: `${province.name_km} ${province.name_en}`,
        });
      } else {
        icons[provName] = pinIcon;
        opts.push({
          value: province.slug,
          label: provName,
          triggerLabel: provName,
          group: provName,
          searchText: `${province.name_km} ${province.name_en}`,
        });
        districts.forEach((loc) => {
          opts.push({
            value: loc.slug,
            label: lang === "km" ? loc.name_km : loc.name_en,
            group: provName,
            searchText: `${loc.name_km} ${loc.name_en} ${province.name_km} ${province.name_en}`,
          });
        });
      }
    });
    return { locationOptions: opts, locationGroupIcons: icons };
  }, [groupedLocations, lang, t.header.allLocations]);

  const priceTypeOptions: CustomSelectOption[] = [
    { value: "", label: t.search.all },
    { value: "fixed", label: t.listing.fixed },
    { value: "negotiable", label: t.listing.negotiable },
    { value: "free", label: t.listing.free },
  ];

  const conditionOptions: CustomSelectOption[] = [
    { value: "", label: t.search.all },
    { value: "new", label: t.search.conditionNew },
    { value: "like_new", label: t.search.conditionLikeNew },
    { value: "used", label: t.search.conditionUsed },
    { value: "refurbished", label: t.search.conditionRefurbished },
    { value: "for_parts", label: t.search.conditionForParts },
  ];

  const sortOptions: CustomSelectOption[] = [
    { value: "newest", label: t.search.sortNewest },
    { value: "price_asc", label: t.search.sortPriceAsc },
    { value: "price_desc", label: t.search.sortPriceDesc },
  ];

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
        <CustomSelect
          id="filter-category"
          value={category}
          onValueChange={setCategory}
          options={categoryOptions}
          groupIcons={categoryGroupIcons}
          placeholder={t.search.all}
          searchPlaceholder={t.search.selectSearchPlaceholder}
          emptyText={t.search.selectNoMatch}
          searchable
        />
      </div>

      <div>
        <Label htmlFor="filter-location">{t.search.location}</Label>
        <CustomSelect
          id="filter-location"
          value={location}
          onValueChange={setLocation}
          options={locationOptions}
          groupIcons={locationGroupIcons}
          placeholder={t.header.allLocations}
          searchPlaceholder={t.search.selectSearchPlaceholder}
          emptyText={t.search.selectNoMatch}
          searchable
        />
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
        <CustomSelect
          id="filter-price-type"
          value={priceType}
          onValueChange={setPriceType}
          options={priceTypeOptions}
          placeholder={t.search.all}
        />
      </div>

      <div>
        <Label htmlFor="filter-condition">{t.search.condition}</Label>
        <CustomSelect
          id="filter-condition"
          value={condition}
          onValueChange={setCondition}
          options={conditionOptions}
          placeholder={t.search.all}
        />
      </div>

      <div>
        <Label htmlFor="filter-sort">{t.search.sort}</Label>
        <CustomSelect
          id="filter-sort"
          value={sort}
          onValueChange={setSort}
          options={sortOptions}
        />
      </div>

      <div className="flex min-h-[44px] items-center justify-between gap-3 rounded-card border border-border bg-muted/30 px-3.5 py-2">
        <label
          htmlFor="filter-on-sale"
          className="text-sm font-semibold text-foreground cursor-pointer flex-1"
        >
          {t.search.onSaleOnly}
        </label>
        <Switch
          id="filter-on-sale"
          checked={onSale}
          onCheckedChange={setOnSale}
        />
      </div>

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
