"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { BriefcaseBusiness, CalendarClock, ChevronLeft, ChevronRight, Plus, SearchX, Users, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { Tabs } from "@/components/ui/Tabs";
import CatalogKindTabs from "@/components/common/CatalogKindTabs";
import { useSiteNav } from "@/components/layout/SiteNav";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDate, formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { useRootCategories } from "@/features/catalog/queries";
import { FilterDropdown, FilterOption } from "@/features/catalog/FilterDropdown";
import { hasRole } from "@/marketplace/utils/jwt";
import type { JobSummary } from "@/components/pages/jobs/types";
import { useJobList, useJobsByIds, useMyApplications, useMyJobs, type JobListFilters, type JobSort, type MyApplication } from "./api";
import { ApplicationStatusBadge, JobStatusBadge, JobTypeBadge } from "./JobBadges";
import catalog from "@/features/catalog/CatalogPage.module.css";
import styles from "./Jobs.module.css";

const PAGE_SIZE = 10;
const SORTS: JobSort[] = ["createdAt,desc", "createdAt,asc", "budgetMin,desc", "budgetMin,asc"];
const SORT_KEY: Record<JobSort, string> = { "createdAt,desc": "sortNewest", "createdAt,asc": "sortOldest", "budgetMin,desc": "sortBudgetHigh", "budgetMin,asc": "sortBudgetLow" };
const TYPES = ["DIGITAL", "ONSITE"] as const;
type View = "all" | "mine" | "applied";
type Key = "view" | "q" | "type" | "category" | "min" | "max" | "sort" | "page";

const toNumber = (v: string | null) => {
  if (v === null || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

/** /jobs: tim viec dang mo, viec toi da dang, don ung tuyen cua toi. Bo loc nam tren URL. */
export default function JobsPage() {
  const t = useTranslations("jobs");
  const c = useTranslations("catalog");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const session = useSession();
  const { navigate, openAuth } = useSiteNav();

  const isClient = session.signedIn && hasRole(session.token, "CLIENT");
  const isProvider = session.signedIn && session.isProvider;
  const requested = (sp.get("view") as View) || "all";
  const view: View = requested === "mine" && isClient ? "mine" : requested === "applied" && isProvider ? "applied" : "all";

  const query = sp.get("q") ?? "";
  const type = TYPES.find((v) => v === sp.get("type"));
  const categoryId = sp.get("category") ?? "";
  const minBudget = toNumber(sp.get("min"));
  const maxBudget = toNumber(sp.get("max"));
  const sort = (SORTS.find((s) => s === sp.get("sort")) ?? "createdAt,desc") as JobSort;
  const page = Math.max(1, Math.floor(toNumber(sp.get("page")) ?? 1));

  const setParams = (changes: Partial<Record<Key, string | undefined>>, opts: { push?: boolean; keepPage?: boolean } = {}) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === undefined || v === "") next.delete(k);
      else next.set(k, v);
    }
    if (!opts.keepPage) next.delete("page");
    if (next.get("view") === "all") next.delete("view");
    if (next.get("sort") === "createdAt,desc") next.delete("sort");
    const qs = next.toString();
    const url = `${pathname}${qs ? `?${qs}` : ""}`;
    if (opts.push) router.push(url);
    else router.replace(url, { scroll: false });
  };

  const categories = useRootCategories();
  const category = categories.data?.find((x) => x.categoryId === categoryId);

  const filters: JobListFilters = { keyword: query || undefined, categoryId: categoryId || undefined, executionType: type, minBudget, maxBudget, sort, page: page - 1, size: PAGE_SIZE };
  const all = useJobList(filters, view === "all");
  const mine = useMyJobs(page - 1, sort, PAGE_SIZE, view === "mine");
  const applied = useMyApplications(page - 1, PAGE_SIZE, view === "applied");
  const active = view === "all" ? all : view === "mine" ? mine : applied;
  const data = active.data;
  const totalPages = data?.totalPages ?? 0;

  const [search, setSearch] = useState(query);
  const [draftMin, setDraftMin] = useState("");
  const [draftMax, setDraftMax] = useState("");
  const priceError = draftMin && draftMax && Number(draftMin) > Number(draftMax) ? c("priceRangeError") : "";

  const budgetLabel = () => {
    if (minBudget !== undefined && maxBudget !== undefined) return `${formatVnd(minBudget, locale)} – ${formatVnd(maxBudget, locale)}`;
    if (minBudget !== undefined) return c("priceFrom", { p0: formatVnd(minBudget, locale) });
    if (maxBudget !== undefined) return c("priceUpTo", { p0: formatVnd(maxBudget, locale) });
    return "";
  };
  const typeLabel = (v: string) => c(v === "ONSITE" ? "typeOnsite" : "typeOnline");

  const chips: { key: string; label: string; clear: () => void }[] = [];
  if (query) chips.push({ key: "q", label: `“${query}”`, clear: () => { setSearch(""); setParams({ q: undefined }); } });
  if (category) chips.push({ key: "category", label: category.name, clear: () => setParams({ category: undefined }) });
  if (type) chips.push({ key: "type", label: typeLabel(type), clear: () => setParams({ type: undefined }) });
  if (minBudget !== undefined || maxBudget !== undefined) chips.push({ key: "budget", label: budgetLabel(), clear: () => setParams({ min: undefined, max: undefined }) });
  const clearAll = () => { setSearch(""); setParams({ q: undefined, type: undefined, category: undefined, min: undefined, max: undefined }); };

  const tabs = useMemo(() => {
    const list = [{ value: "all", label: t("tabAll") }];
    if (isClient) list.push({ value: "mine", label: t("tabMine") });
    if (isProvider) list.push({ value: "applied", label: t("tabApplied") });
    return list;
  }, [isClient, isProvider, t]);

  const postJob = () => navigate("job-post");

  return (
    <div className={clsx("wg-container", catalog.page)}>
      <div className={catalog.kindTabs}>
        <CatalogKindTabs active="jobs" onChange={() => navigate("catalog", { query: query || undefined })} />
      </div>

      <header className={styles.head}>
        <div>
          <h1 className={catalog.title}>{t("title")}</h1>
          <p className={catalog.lead}>{t("subtitle")}</p>
        </div>
        <Button leftIcon={<Plus size={18} />} onClick={postJob}>{t("postJob")}</Button>
      </header>

      {tabs.length > 1 && (
        <Tabs items={tabs} value={view} onValueChange={(v) => setParams({ view: v })} ariaLabel={t("title")} />
      )}

      {view !== "applied" && (
        <div className={catalog.toolbar}>
          {view === "all" && (
            <div className={catalog.filters} role="toolbar" aria-label={c("filters")}>
              <form className={styles.search} onSubmit={(e) => { e.preventDefault(); setParams({ q: search.trim() || undefined }); }} role="search">
                <Input size="md" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("searchPlaceholder")} aria-label={t("searchPlaceholder")} />
              </form>

              {(categories.data?.length ?? 0) > 0 && (
                <FilterDropdown label={category?.name ?? c("category")} active={!!category}>
                  {(close) => (
                    <div role="radiogroup" aria-label={c("category")}>
                      <FilterOption checked={!categoryId} onSelect={() => { setParams({ category: undefined }); close(); }}>{t("anyCategory")}</FilterOption>
                      {categories.data!.map((x) => (
                        <FilterOption key={x.categoryId} checked={x.categoryId === categoryId} onSelect={() => { setParams({ category: x.categoryId }); close(); }}>{x.name}</FilterOption>
                      ))}
                    </div>
                  )}
                </FilterDropdown>
              )}

              <FilterDropdown label={type ? typeLabel(type) : c("serviceType")} active={!!type}>
                {(close) => (
                  <div role="radiogroup" aria-label={c("serviceType")}>
                    <FilterOption checked={!type} onSelect={() => { setParams({ type: undefined }); close(); }}>{c("typeAny")}</FilterOption>
                    {TYPES.map((v) => <FilterOption key={v} checked={type === v} onSelect={() => { setParams({ type: v }); close(); }}>{typeLabel(v)}</FilterOption>)}
                  </div>
                )}
              </FilterDropdown>

              <FilterDropdown
                label={budgetLabel() || c("budget")}
                active={minBudget !== undefined || maxBudget !== undefined}
                onOpen={() => { setDraftMin(minBudget?.toString() ?? ""); setDraftMax(maxBudget?.toString() ?? ""); }}
                onApply={() => { if (!priceError) setParams({ min: draftMin || undefined, max: draftMax || undefined }); }}
                onClear={() => setParams({ min: undefined, max: undefined })}
              >
                {() => (
                  <div className={catalog.priceFields}>
                    <Input label={c("minPrice")} type="number" inputMode="numeric" min={0} step={10000} value={draftMin} onChange={(e) => setDraftMin(e.target.value)} placeholder="0" rightSlot="₫" />
                    <Input label={c("maxPrice")} type="number" inputMode="numeric" min={0} step={10000} value={draftMax} onChange={(e) => setDraftMax(e.target.value)} placeholder={c("any")} rightSlot="₫" error={priceError || undefined} />
                  </div>
                )}
              </FilterDropdown>
            </div>
          )}

          <label className={clsx(catalog.sort, view !== "all" && styles.sortRight)}>
            <span className={catalog.sortLabel}>{c("sortBy")}</span>
            <select value={sort} onChange={(e) => setParams({ sort: e.target.value })} className={catalog.sortSelect}>
              {SORTS.map((s) => <option key={s} value={s}>{t(SORT_KEY[s])}</option>)}
            </select>
          </label>
        </div>
      )}

      {view === "all" && chips.length > 0 && (
        <div className={catalog.chips}>
          {chips.map((chip) => (
            <button key={chip.key} type="button" className={catalog.chip} onClick={chip.clear} aria-label={c("removeFilter", { p0: chip.label })}>
              {chip.label}<X size={14} aria-hidden="true" />
            </button>
          ))}
          <button type="button" className={catalog.clearAll} onClick={clearAll}>{c("clearAll")}</button>
        </div>
      )}

      <p className={catalog.count} role="status">{data && !active.isPlaceholderData ? t("resultCount", { count: data.totalElements }) : " "}</p>

      {!session.ready || (view !== "all" && !session.signedIn) ? (
        <ListSkeleton />
      ) : active.isError ? (
        <ApiErrorState error={active.error} onRetry={() => active.refetch()} retrying={active.isFetching} />
      ) : !data ? (
        <ListSkeleton />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={view === "applied" ? <BriefcaseBusiness size={28} strokeWidth={1.75} /> : <SearchX size={28} strokeWidth={1.75} />}
          title={view === "mine" ? t("emptyMineTitle") : view === "applied" ? t("emptyAppliedTitle") : t("emptyTitle")}
          description={view === "mine" ? t("emptyMine") : view === "applied" ? t("emptyApplied") : chips.length ? t("emptyFiltered") : t("emptyText")}
          action={
            view === "mine" ? <Button onClick={postJob}>{t("postJob")}</Button>
            : view === "applied" ? <Button variant="secondary" onClick={() => setParams({ view: "all" })}>{t("browseJobs")}</Button>
            : chips.length ? <Button variant="secondary" onClick={clearAll}>{c("clearAll")}</Button> : undefined
          }
        />
      ) : (
        <>
          <ul className={clsx(styles.list, active.isPlaceholderData && styles.busy)}>
            {view === "applied"
              ? <AppliedRows rows={(data.items as MyApplication[])} />
              : (data.items as JobSummary[]).map((job) => <JobRow key={job.jobId} job={job} mine={view === "mine"} />)}
          </ul>
          {totalPages > 1 && (
            <nav className={catalog.pager} aria-label={c("pagination")}>
              <Button variant="secondary" size="sm" leftIcon={<ChevronLeft size={16} />} disabled={page <= 1} onClick={() => setParams({ page: String(page - 1) }, { push: true, keepPage: true })}>{c("previous")}</Button>
              <span className={catalog.pageInfo}>{c("pageOf", { p0: page, p1: totalPages })}</span>
              <Button variant="secondary" size="sm" rightIcon={<ChevronRight size={16} />} disabled={page >= totalPages} onClick={() => setParams({ page: String(page + 1) }, { push: true, keepPage: true })}>{c("next")}</Button>
            </nav>
          )}
        </>
      )}

      {!session.signedIn && session.ready && (
        <p className={styles.signInHint}>
          <button type="button" className={styles.link} onClick={() => openAuth("login")}>{t("signInHint")}</button>
        </p>
      )}
    </div>
  );
}

function ListSkeleton() {
  return (
    <ul className={styles.list} aria-busy="true">
      {Array.from({ length: 4 }, (_, i) => <li key={i}><Skeleton height={132} radius={16} /></li>)}
    </ul>
  );
}

function budgetText(job: { budgetMin: number; budgetMax: number }, locale: string) {
  return job.budgetMax && job.budgetMax !== job.budgetMin ? `${formatVnd(job.budgetMin, locale)} – ${formatVnd(job.budgetMax, locale)}` : formatVnd(job.budgetMin, locale);
}

function JobRow({ job, mine }: { job: JobSummary; mine: boolean }) {
  const t = useTranslations("jobs");
  const locale = useLocale();
  const href = localizedPagePath(locale, "job-detail", { jobId: job.jobId });
  return (
    <li>
      <Card as="article" interactive className={styles.card}>
        <div className={styles.cardMain}>
          <div className={styles.badges}>
            <JobTypeBadge type={job.executionType} />
            {(mine || job.status !== "OPEN") && <JobStatusBadge status={job.status} />}
          </div>
          <h2 className={styles.jobTitle}><Link href={href} className={styles.stretch}>{job.title}</Link></h2>
          <p className={styles.desc}>{job.description}</p>
          <p className={styles.meta}>
            <span><Users size={14} aria-hidden="true" />{t("applicants", { count: job.applicationCount })}</span>
            {job.deadlineAt && <span><CalendarClock size={14} aria-hidden="true" />{t("dueOn", { p0: formatDate(job.deadlineAt, locale) })}</span>}
            <span>{t("postedOn", { p0: formatDate(job.createdAt, locale) })}</span>
          </p>
        </div>
        <div className={styles.budget}>
          <span className={styles.budgetLabel}>{t("budget")}</span>
          <strong>{budgetText(job, locale)}</strong>
        </div>
      </Card>
    </li>
  );
}

function AppliedRows({ rows }: { rows: MyApplication[] }) {
  const t = useTranslations("jobs");
  const locale = useLocale();
  const jobs = useJobsByIds(rows.map((r) => r.jobId));
  return (
    <>
      {rows.map((app, i) => {
        const job = jobs[i]?.data;
        const href = localizedPagePath(locale, "job-detail", { jobId: app.jobId });
        return (
          <li key={app.applicationId}>
            <Card as="article" interactive className={styles.card}>
              <div className={styles.cardMain}>
                <div className={styles.badges}><ApplicationStatusBadge status={app.status} /></div>
                <h2 className={styles.jobTitle}>
                  <Link href={href} className={styles.stretch}>{job ? job.title : jobs[i]?.isError ? t("jobUnavailable") : "…"}</Link>
                </h2>
                <p className={styles.desc}>{app.message}</p>
                <p className={styles.meta}>
                  <span>{t("appliedOn", { p0: formatDate(app.createdAt, locale) })}</span>
                  {app.proposalCount > 0 && <span>{t("quotesSent", { count: app.proposalCount })}</span>}
                </p>
              </div>
              {job && (
                <div className={styles.budget}>
                  <span className={styles.budgetLabel}>{t("budget")}</span>
                  <strong>{budgetText(job, locale)}</strong>
                </div>
              )}
            </Card>
          </li>
        );
      })}
    </>
  );
}
