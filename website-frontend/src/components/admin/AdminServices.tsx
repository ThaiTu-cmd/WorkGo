"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import axiosClient, { ApiError } from "@/marketplace/api/axiosClient";
import { adminApi, useAuthToken } from "@/components/shell/backend";
import { canMutateAdminSection, isReadOnlyOversight } from "./adminPolicy";
import {
  buildCategoryTree,
  EMPTY_SERVICE_FILTERS,
  filterServiceRows,
  flattenCategorySelectOptions,
  type CategoryRecord,
  type ServiceModerationFilters,
  type ServiceRow,
  type ServiceVisibilityFilter,
} from "./catalogModerationModel";
import {
  ActorBadge,
  AdminTable,
  ConfirmDialog,
  FilterBar,
  Notice,
  PageHeader,
  ReadOnlyBanner,
  cx,
  formatMoney,
  useAdminList,
} from "./ui";
import { localizedPagePath } from "@/lib/routes";
import styles from "./admin.module.css";

const MAX_FILTER_PAGES = 5;
const FILTER_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 12;

export default function AdminServices() {
  const t = useTranslations("catalogExtras");
  const tOps = useTranslations("adminOperations");
  const locale = useLocale();
  const token = useAuthToken();
  const canMutate = canMutateAdminSection(token, "services");
  const readOnly = isReadOnlyOversight(token, "services");

  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [filters, setFilters] = useState<ServiceModerationFilters>(EMPTY_SERVICE_FILTERS);
  const [selected, setSelected] = useState<ServiceRow | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    adminApi
      .listCategories({ page: 0, size: 200 })
      .then((res) => {
        if (alive) setCategories((res?.result?.data ?? []) as CategoryRecord[]);
      })
      .catch(() => {
        if (alive) setCategories([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  const categoryTree = useMemo(() => buildCategoryTree(categories), [categories]);
  const categoryOptions = useMemo(() => flattenCategorySelectOptions(categoryTree), [categoryTree]);
  const categoryNameById = useMemo(
    () => new Map(categoryOptions.map((opt) => [opt.categoryId, opt.label])),
    [categoryOptions],
  );

  const hasFilters = Boolean(
    filters.keyword.trim() || filters.categoryId || filters.visibility !== "ALL",
  );
  const listKey = hasFilters ? "services:filtered" : "services:paged";

  const list = useAdminList<ServiceRow>(async (page) => {
    if (!hasFilters) {
      return axiosClient.get("/catalog/admin/services", {
        params: { page, size: DEFAULT_PAGE_SIZE },
      });
    }
    const collected: ServiceRow[] = [];
    let current = 0;
    let totalPages = 1;
    while (current < totalPages && current < MAX_FILTER_PAGES) {
      const res = await axiosClient.get("/catalog/admin/services", {
        params: { page: current, size: FILTER_PAGE_SIZE },
      });
      const payload = res?.result ?? {};
      const rows = (payload.data ?? []) as ServiceRow[];
      collected.push(...rows);
      totalPages = Number(payload.totalPages ?? 1);
      if (rows.length === 0) break;
      current += 1;
    }
    return {
      result: {
        data: collected,
        totalPages,
      },
    };
  }, listKey);

  const visibleRows = useMemo(
    () => hasFilters ? filterServiceRows(list.items, filters, categoryTree) : list.items,
    [hasFilters, list.items, filters, categoryTree],
  );

  const submit = async () => {
    if (!canMutate || !selected || !reason.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await axiosClient.put(
        `/catalog/admin/services/${selected.serviceId}/moderation`,
        {
          hidden: !selected.moderationHidden,
          expectedVersion: selected.moderationVersion,
          reason: reason.trim(),
        },
      );
      if (
        r.result?.serviceId !== selected.serviceId ||
        r.result.moderationHidden !== !selected.moderationHidden
      ) {
        throw new Error();
      }
      setSelected(null);
      setReason("");
      list.reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("saveFailed"));
      if (err instanceof ApiError && err.status === 409) {
        try {
          const response = await axiosClient.get(`/catalog/admin/services/${selected.serviceId}`);
          if (response.result?.serviceId === selected.serviceId) setSelected(response.result as ServiceRow);
          else setSelected(null);
        } catch {
          setSelected(null);
        }
      }
      list.reload();
    } finally {
      setBusy(false);
    }
  };

  const listingStatusLabel = (status?: string) => {
    if (!status) return "—";
    if (status === "DRAFT") return tOps("svcStatusDRAFT");
    if (status === "PUBLISHED") return tOps("svcStatusPUBLISHED");
    if (status === "PAUSED") return tOps("svcStatusPAUSED");
    if (status === "ARCHIVED") return tOps("svcStatusARCHIVED");
    return status;
  };

  const listingStatusTone = (status?: string) => {
    if (status === "PUBLISHED") return styles.badgeSuccess;
    if (status === "PAUSED") return styles.badgeWarning;
    if (status === "ARCHIVED") return styles.badgeDanger;
    return undefined;
  };

  const headers = [
    t("service"),
    tOps("svcColProvider"),
    tOps("svcColPrice"),
    tOps("svcColListingStatus"),
    tOps("svcColModeration"),
    t("reason"),
    ...(canMutate ? [t("actions")] : []),
  ];

  return (
    <>
      <PageHeader title={t("moderation")} sub={t("moderationSub")} />
      {readOnly && <ReadOnlyBanner />}
      {!selected && error && <Notice tone="error">{error}</Notice>}

      <FilterBar onReset={() => setFilters(EMPTY_SERVICE_FILTERS)}>
        <label className={styles.field}>
          {tOps("search")}
          <input
            value={filters.keyword}
            onChange={(e) => setFilters((f) => ({ ...f, keyword: e.target.value }))}
            placeholder={tOps("svcSearchPlaceholder")}
          />
        </label>
        <label className={styles.field}>
          {tOps("svcCategoryFilter")}
          <select
            value={filters.categoryId}
            onChange={(e) => setFilters((f) => ({ ...f, categoryId: e.target.value }))}
          >
            <option value="">{tOps("svcCategoryAll")}</option>
            {categoryOptions.map((opt) => (
              <option key={opt.categoryId} value={opt.categoryId}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          {tOps("svcVisibilityFilter")}
          <select
            value={filters.visibility}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                visibility: e.target.value as ServiceVisibilityFilter,
              }))
            }
          >
            <option value="ALL">{tOps("svcVisibilityAll")}</option>
            <option value="VISIBLE">{tOps("svcVisibilityVisible")}</option>
            <option value="HIDDEN">{tOps("svcVisibilityHidden")}</option>
          </select>
        </label>
      </FilterBar>

      {hasFilters && !list.loading && !list.error && list.totalPages > MAX_FILTER_PAGES && (
        <p className={styles.metaHint}>
          {tOps("svcFilterTruncated", { count: list.items.length })}
        </p>
      )}

      <AdminTable
        headers={headers}
        list={{ ...list, items: visibleRows }}
        paginate={!hasFilters}
      >
        {visibleRows.map((row) => (
          <tr key={row.serviceId}>
            <td>
              <Link
                href={localizedPagePath(locale, "detail", { serviceId: row.serviceId })}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.serviceLink}
              >
                {row.title}
              </Link>
              <div className={styles.cellSub}>
                {(row.categoryId && categoryNameById.get(row.categoryId)) || row.slug || row.serviceId}
              </div>
            </td>
            <td>
              <ActorBadge id={row.providerId} />
            </td>
            <td>{formatMoney(locale, row.basePrice, row.currency || "VND")}</td>
            <td>
              <span className={cx(styles.badge, listingStatusTone(row.status))}>
                {listingStatusLabel(row.status)}
              </span>
            </td>
            <td>
              <span
                className={cx(
                  styles.badge,
                  row.moderationHidden ? styles.badgeDanger : styles.badgeSuccess,
                )}
              >
                {t(row.moderationHidden ? "hidden" : "visible")}
              </span>
            </td>
            <td>{row.moderationReason || "—"}</td>
            {canMutate && (
              <td>
                <button
                  type="button"
                  className={styles.btn}
                  disabled={busy}
                  onClick={() => {
                    setSelected(row);
                    setReason("");
                    setError("");
                  }}
                >
                  {t(row.moderationHidden ? "restore" : "hide")}
                </button>
              </td>
            )}
          </tr>
        ))}
      </AdminTable>

      {hasFilters && !list.loading && !list.error && visibleRows.length === 0 && (
        <p className={styles.metaHint}>{tOps("svcNoMatches")}</p>
      )}

      {canMutate && selected && (
        <ConfirmDialog
          title={`${t(selected.moderationHidden ? "restore" : "hide")}: ${selected.title}`}
          body={
            <div className={styles.form}>
              {error && <Notice tone="error">{error}</Notice>}
              <label className={styles.field}>
                {t("reason")}
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={reason}
                  disabled={busy}
                  placeholder={tOps("svcReasonPlaceholder")}
                  onChange={(e) => setReason(e.target.value)}
                  required
                />
              </label>
            </div>
          }
          confirmLabel={t("save")}
          danger={!selected.moderationHidden}
          busy={busy}
          disabled={!reason.trim()}
          onConfirm={() => void submit()}
          onCancel={() => {
            if (!busy) {
              setSelected(null);
              setReason("");
              setError("");
            }
          }}
        />
      )}
    </>
  );
}
