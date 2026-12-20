"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, SearchX, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import CatalogKindTabs from "@/components/common/CatalogKindTabs";
import { useSiteNav } from "@/components/layout/SiteNav";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { flattenCategories, useRootCategories, useServiceList, type ServiceListFilters } from "./queries";
import { FilterDropdown, FilterOption } from "./FilterDropdown";
import { ServiceCard, ServiceCardSkeleton, ServiceGrid } from "./ServiceCard";
import styles from "./CatalogPage.module.css";

const PAGE_SIZE = 12;
const SORTS = ["POPULAR", "RATING_DESC", "PRICE_ASC", "PRICE_DESC", "NEWEST"] as const;
const DELIVERY_DAYS = ["1", "3", "7"] as const;
const RATINGS = ["4.5", "4.9"] as const;
const TYPES = ["DIGITAL", "ONSITE"] as const;

// Moi bo loc nam tren URL (?category=&q=&type=&min=&max=&days=&rating=&verified=&sort=&page=) de chia se / F5 / Back dung.
type FilterKey = "category" | "q" | "type" | "min" | "max" | "days" | "rating" | "verified" | "sort" | "page";

const toNumber = (v: string | null) => {
  if (v === null || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

export default function CatalogPage() {
  const t = useTranslations("catalog");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const { navigate } = useSiteNav();

  const get = (k: FilterKey) => sp.get(k) ?? "";
  const categorySlug = get("category");
  const query = get("q");
  const type = TYPES.includes(get("type") as (typeof TYPES)[number]) ? get("type") : "";
  const minPrice = toNumber(sp.get("min"));
  const maxPrice = toNumber(sp.get("max"));
  const days = DELIVERY_DAYS.includes(get("days") as (typeof DELIVERY_DAYS)[number]) ? get("days") : "";
  const rating = RATINGS.includes(get("rating") as (typeof RATINGS)[number]) ? get("rating") : "";
  const verified = get("verified") === "1";
  const sort = SORTS.includes(get("sort") as (typeof SORTS)[number]) ? get("sort") : "POPULAR";
  const page = Math.max(1, Math.floor(toNumber(sp.get("page")) ?? 1));

  const categoriesQuery = useRootCategories();
  const lookup = useMemo(() => flattenCategories(categoriesQuery.data ?? []), [categoriesQuery.data]);
  const category = categorySlug ? lookup.bySlug[categorySlug] : undefined;
  const rootSlug = category?.rootCategorySlug;
  const root = categoriesQuery.data?.find((c) => c.slug === rootSlug);

  // Can danh muc de doi slug -> id; slug la thi khong goi API danh sach.
  const waitingForCategory = !!categorySlug && categoriesQuery.isPending;
  const unknownCategory = !!categorySlug && categoriesQuery.isSuccess && !category;

  const filters: ServiceListFilters = {
    keyword: query || undefined,
    categoryId: category?.categoryId,
    executionType: type || undefined,
    minPrice,
    maxPrice,
    maxDeliveryDays: days ? Number(days) : undefined,
    minRating: rating ? Number(rating) : undefined,
    verifiedOnly: verified || undefined,
    sort,
    page: page - 1,
    size: PAGE_SIZE,
  };
  const list = useServiceList(filters, { enabled: !waitingForCategory && !unknownCategory });

  const setParams = (changes: Partial<Record<FilterKey, string | undefined>>, opts: { push?: boolean; keepPage?: boolean } = {}) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === undefined || v === "") next.delete(k);
      else next.set(k, v);
    }
    if (!opts.keepPage) next.delete("page");
    if (next.get("sort") === "POPULAR") next.delete("sort");
    const qs = next.toString();
    const url = `${pathname}${qs ? `?${qs}` : ""}`;
    if (opts.push) router.push(url);
    else router.replace(url, { scroll: false });
  };

  // Khoang gia nhap tam trong khung, chi ap dung khi bam "Ap dung".
  const [draftMin, setDraftMin] = useState("");
  const [draftMax, setDraftMax] = useState("");
  const priceError = draftMin && draftMax && Number(draftMin) > Number(draftMax) ? t("priceRangeError") : "";

  const typeLabel = (v: string) => t(v === "ONSITE" ? "typeOnsite" : "typeOnline");
  const priceLabel = () => {
    if (minPrice !== undefined && maxPrice !== undefined) return `${formatVnd(minPrice, locale)} – ${formatVnd(maxPrice, locale)}`;
    if (minPrice !== undefined) return t("priceFrom", { p0: formatVnd(minPrice, locale) });
    if (maxPrice !== undefined) return t("priceUpTo", { p0: formatVnd(maxPrice, locale) });
    return "";
  };

  const chips: { key: string; label: string; clear: () => void }[] = [];
  if (query) chips.push({ key: "q", label: `“${query}”`, clear: () => setParams({ q: undefined }) });
  if (category) chips.push({ key: "category", label: category.name, clear: () => setParams({ category: undefined }) });
  if (type) chips.push({ key: "type", label: typeLabel(type), clear: () => setParams({ type: undefined }) });
  if (minPrice !== undefined || maxPrice !== undefined) chips.push({ key: "price", label: priceLabel(), clear: () => setParams({ min: undefined, max: undefined }) });
  if (days) chips.push({ key: "days", label: t("deliveryUpTo", { p0: days }), clear: () => setParams({ days: undefined }) });
  if (rating) chips.push({ key: "rating", label: t("ratingAtLeast", { p0: rating }), clear: () => setParams({ rating: undefined }) });
  if (verified) chips.push({ key: "verified", label: t("verifiedOnly"), clear: () => setParams({ verified: undefined }) });
  const clearAll = () => router.replace(pathname, { scroll: false });

  const title = query ? t("resultsFor", { p0: query }) : category ? category.name : t("allServices");
  const subcategories = root?.children ?? [];
  const totalPages = list.data?.totalPages ?? 0;
  const total = list.data?.totalElements ?? 0;

  return (
    <div className={clsx("wg-container", styles.page)}>
      <div className={styles.kindTabs}>
        <CatalogKindTabs active="services" onChange={() => navigate("job-list", { query: query || undefined })} />
      </div>

      <nav className={styles.breadcrumb} aria-label={t("breadcrumb")}>
        <Link href={`/${locale}`}>{t("home")}</Link>
        <ChevronRight size={14} aria-hidden="true" />
        {category ? (
          <>
            <Link href={localizedPagePath(locale, "catalog")}>{t("allServices")}</Link>
            {category.parent && root && (
              <>
                <ChevronRight size={14} aria-hidden="true" />
                <Link href={localizedPagePath(locale, "catalog", { category: root.slug })}>{root.name}</Link>
              </>
            )}
            <ChevronRight size={14} aria-hidden="true" />
            <span aria-current="page">{category.name}</span>
          </>
        ) : (
          <span aria-current="page">{t("allServices")}</span>
        )}
      </nav>

      <header className={styles.head}>
        {waitingForCategory ? <Skeleton width={280} height={36} /> : <h1 className={styles.title}>{title}</h1>}
        {!query && root?.description && !category?.parent && <p className={styles.lead}>{root.description}</p>}
      </header>

      {subcategories.length > 0 && (
        <ul className={styles.subcats} aria-label={t("subcategories")}>
          {subcategories.map((sub) => (
            <li key={sub.categoryId}>
              <button
                type="button"
                className={clsx(styles.subcat, sub.slug === categorySlug && styles.subcatActive)}
                aria-pressed={sub.slug === categorySlug}
                onClick={() => setParams({ category: sub.slug === categorySlug ? root!.slug : sub.slug })}
              >
                {sub.name}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className={styles.toolbar}>
        <div className={styles.filters} role="toolbar" aria-label={t("filters")}>
          {!rootSlug && (categoriesQuery.data?.length ?? 0) > 0 && (
            <FilterDropdown label={t("category")} active={!!category}>
              {(close) => (
                <div role="radiogroup" aria-label={t("category")}>
                  {categoriesQuery.data!.map((c) => (
                    <FilterOption key={c.categoryId} checked={c.slug === categorySlug} onSelect={() => { setParams({ category: c.slug }); close(); }}>
                      {c.name}
                    </FilterOption>
                  ))}
                </div>
              )}
            </FilterDropdown>
          )}

          <FilterDropdown label={type ? typeLabel(type) : t("serviceType")} active={!!type}>
            {(close) => (
              <div role="radiogroup" aria-label={t("serviceType")}>
                <FilterOption checked={!type} onSelect={() => { setParams({ type: undefined }); close(); }}>{t("typeAny")}</FilterOption>
                {TYPES.map((v) => (
                  <FilterOption key={v} checked={type === v} onSelect={() => { setParams({ type: v }); close(); }}>{typeLabel(v)}</FilterOption>
                ))}
              </div>
            )}
          </FilterDropdown>

          <FilterDropdown
            label={priceLabel() || t("budget")}
            active={minPrice !== undefined || maxPrice !== undefined}
            onOpen={() => { setDraftMin(minPrice?.toString() ?? ""); setDraftMax(maxPrice?.toString() ?? ""); }}
            onApply={() => { if (!priceError) setParams({ min: draftMin || undefined, max: draftMax || undefined }); }}
            onClear={() => setParams({ min: undefined, max: undefined })}
          >
            {() => (
              <div className={styles.priceFields}>
                <Input label={t("minPrice")} type="number" inputMode="numeric" min={0} step={10000} value={draftMin} onChange={(e) => setDraftMin(e.target.value)} placeholder="0" rightSlot="₫" />
                <Input label={t("maxPrice")} type="number" inputMode="numeric" min={0} step={10000} value={draftMax} onChange={(e) => setDraftMax(e.target.value)} placeholder={t("any")} rightSlot="₫" error={priceError || undefined} />
              </div>
            )}
          </FilterDropdown>

          <FilterDropdown label={days ? t("deliveryUpTo", { p0: days }) : t("deliveryTime")} active={!!days}>
            {(close) => (
              <div role="radiogroup" aria-label={t("deliveryTime")}>
                <FilterOption checked={!days} onSelect={() => { setParams({ days: undefined }); close(); }}>{t("anytime")}</FilterOption>
                {DELIVERY_DAYS.map((d) => (
                  <FilterOption key={d} checked={days === d} onSelect={() => { setParams({ days: d }); close(); }}>{t("deliveryUpTo", { p0: d })}</FilterOption>
                ))}
              </div>
            )}
          </FilterDropdown>

          <FilterDropdown label={rating ? t("ratingAtLeast", { p0: rating }) : t("rating")} active={!!rating}>
            {(close) => (
              <div role="radiogroup" aria-label={t("rating")}>
                <FilterOption checked={!rating} onSelect={() => { setParams({ rating: undefined }); close(); }}>{t("anyRating")}</FilterOption>
                {RATINGS.map((r) => (
                  <FilterOption key={r} checked={rating === r} onSelect={() => { setParams({ rating: r }); close(); }}>{t("ratingAtLeast", { p0: r })}</FilterOption>
                ))}
              </div>
            )}
          </FilterDropdown>

          <button
            type="button"
            className={clsx(styles.toggle, verified && styles.toggleOn)}
            aria-pressed={verified}
            onClick={() => setParams({ verified: verified ? undefined : "1" })}
          >
            <span className={styles.switch} aria-hidden="true" />
            {t("verifiedOnly")}
          </button>
        </div>

        <label className={styles.sort}>
          <span className={styles.sortLabel}>{t("sortBy")}</span>
          <select value={sort} onChange={(e) => setParams({ sort: e.target.value })} className={styles.sortSelect}>
            {SORTS.map((s) => <option key={s} value={s}>{t(`sort_${s}`)}</option>)}
          </select>
        </label>
      </div>

      {chips.length > 0 && (
        <div className={styles.chips}>
          {chips.map((chip) => (
            <button key={chip.key} type="button" className={styles.chip} onClick={chip.clear} aria-label={t("removeFilter", { p0: chip.label })}>
              {chip.label}
              <X size={14} aria-hidden="true" />
            </button>
          ))}
          <button type="button" className={styles.clearAll} onClick={clearAll}>{t("clearAll")}</button>
        </div>
      )}

      <p className={styles.count} role="status">
        {list.data && !list.isPlaceholderData ? t("resultCount", { count: total }) : " "}
      </p>

      {unknownCategory ? (
        <EmptyState
          icon={<SearchX size={28} strokeWidth={1.75} />}
          title={t("categoryMissingTitle")}
          description={t("categoryMissingText")}
          action={<Button variant="secondary" onClick={() => setParams({ category: undefined })}>{t("seeAllServices")}</Button>}
        />
      ) : list.isError ? (
        <ApiErrorState error={list.error} onRetry={() => list.refetch()} retrying={list.isFetching} />
      ) : !list.data ? (
        <ServiceGrid busy>
          {Array.from({ length: 8 }, (_, i) => <ServiceCardSkeleton key={i} />)}
        </ServiceGrid>
      ) : list.data.services.length === 0 ? (
        <EmptyState
          icon={<SearchX size={28} strokeWidth={1.75} />}
          title={t("emptyTitle")}
          description={chips.length > 0 ? t("emptyFiltered") : t("emptyText")}
          action={chips.length > 0 ? <Button variant="secondary" onClick={clearAll}>{t("clearAll")}</Button> : undefined}
        />
      ) : (
        <>
          <ServiceGrid busy={list.isPlaceholderData}>
            {list.data.services.map((service) => <ServiceCard key={service.serviceId} service={service} />)}
          </ServiceGrid>
          {totalPages > 1 && (
            <nav className={styles.pager} aria-label={t("pagination")}>
              <Button variant="secondary" size="sm" leftIcon={<ChevronLeft size={16} />} disabled={page <= 1} onClick={() => setParams({ page: String(page - 1) }, { push: true, keepPage: true })}>
                {t("previous")}
              </Button>
              <span className={styles.pageInfo}>{t("pageOf", { p0: page, p1: totalPages })}</span>
              <Button variant="secondary" size="sm" rightIcon={<ChevronRight size={16} />} disabled={page >= totalPages} onClick={() => setParams({ page: String(page + 1) }, { push: true, keepPage: true })}>
                {t("next")}
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

/** Khung tam luc trang chua doc duoc query tren URL (Suspense). */
export function CatalogFallback() {
  return (
    <div className={clsx("wg-container", styles.page)}>
      <Skeleton width={280} height={36} />
      <ServiceGrid busy>
        {Array.from({ length: 8 }, (_, i) => <ServiceCardSkeleton key={i} />)}
      </ServiceGrid>
    </div>
  );
}
