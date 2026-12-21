"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { adminHref, type AdminRole } from "../adminPolicy";
import { normalizeSearchText } from "../adminFilter";
import type { LiveQueueItem } from "../useAdminQueue";
import { AdminAvatar } from "../components/AdminAvatar";
import { formatAdminTime } from "../components/AdminDateCell";
import { AdminPagination } from "../components/AdminPagination";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { ColumnPicker } from "../components/ColumnPicker";
import styles from "./AdminOverview.module.css";

const PAGE_SIZE = 5;

type Props = {
  role: AdminRole;
  items: LiveQueueItem[];
  loading: boolean;
};

export function ActionQueueCard({ role, items, loading }: Props) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [page, setPage] = useState(0);

  const kindLabel = (kind: LiveQueueItem["kind"]) => {
    switch (kind) {
      case "disputes":
        return t("overview.disputes");
      case "providers":
        return t("overview.providersQueue");
      case "payouts":
        return t("overview.payouts");
      case "reports":
        return t("overview.reports");
      case "support":
        return t("overview.securityQueue");
    }
  };

  const filtered = useMemo(() => {
    const query = normalizeSearchText(search.trim());
    const selected = new Set(columns);
    const searchAll = selected.size === 0;
    return items.filter((item) => {
      if (typeFilter && item.kind !== typeFilter) return false;
      if (!query) return true;
      const reqText = `${kindLabel(item.kind)} ${item.code} ${formatAdminTime(item.createdAt)}`;
      const matchUser = (searchAll || selected.has("person"))
        && normalizeSearchText(item.actorName).includes(query);
      const matchRequest = (searchAll || selected.has("request"))
        && normalizeSearchText(reqText).includes(query);
      const matchStatus = (searchAll || selected.has("status"))
        && normalizeSearchText(item.status).includes(query);
      return matchUser || matchRequest || matchStatus;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, search, typeFilter, columns, t]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visible = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const typeOptions = role === "SUPER_ADMIN"
    ? [{ value: "support", label: t("sections.support") }]
    : [
        { value: "disputes", label: t("overview.disputes") },
        { value: "providers", label: t("overview.providersQueue") },
        { value: "payouts", label: t("overview.payouts") },
        { value: "reports", label: t("overview.reports") },
      ];

  const columnOptions = [
    { key: "person", label: t("overview.queueUserCol") },
    { key: "request", label: t("overview.queueRequestCol") },
    { key: "status", label: t("overview.queueStatusCol") },
  ];

  return (
    <section className={styles.card}>
      <div className={styles.sectionTitle}>
        <h2>
          {t(role === "SUPER_ADMIN" ? "overview.securityQueue" : "overview.work")}
          <span className={styles.countPill}>{filtered.length}</span>
        </h2>
        <div className={styles.queueFilters}>
          <input
            type="search"
            className={styles.queueSearch}
            value={search}
            aria-label={t("overview.queueSearch")}
            placeholder={t("overview.queueSearch")}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(0);
            }}
          />
          <select
            className={styles.queueSelect}
            value={typeFilter}
            aria-label={t("overview.queueType")}
            onChange={(event) => {
              setTypeFilter(event.target.value);
              setPage(0);
            }}
          >
            <option value="">{t("overview.allTypes")}</option>
            {typeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ColumnPicker
            compact
            label={t("users.columns")}
            ariaLabel={t("overview.queueColumnsAria")}
            columns={columnOptions}
            selected={columns}
            onChange={(next) => {
              setColumns(next);
              setPage(0);
            }}
          />
        </div>
      </div>

      <div className={clsx(styles.task, styles.captions)}>
        <span>{t("overview.queueUserCol")}</span>
        <span>{t("overview.queueRequestCol")}</span>
        <span>{t("overview.queueStatusCol")}</span>
      </div>

      {loading ? (
        <p className={styles.noData}>…</p>
      ) : visible.length === 0 ? (
        <p className={styles.noData}>
          {search.trim() || typeFilter ? t("overview.queueNoMatches") : t("overview.queueCleared")}
        </p>
      ) : (
        visible.map((item) => (
          <Link
            key={`${item.kind}-${item.id}`}
            href={adminHref(locale, item.section)}
            className={styles.task}
            title={`${kindLabel(item.kind)} · ${item.code}`}
          >
            <span className={styles.person}>
              <AdminAvatar name={item.actorName} className={styles.taskAvatar} />
              <span className={styles.personName}>{item.actorName}</span>
            </span>
            <span className={styles.request}>
              <strong>{kindLabel(item.kind)}</strong>
              <small>
                {item.code}
                {item.createdAt ? ` · ${formatAdminTime(item.createdAt)}` : ""}
              </small>
            </span>
            <span>
              <AdminStatusBadge status={item.status} />
            </span>
          </Link>
        ))
      )}

      {filtered.length > 0 && (
        <AdminPagination
          page={safePage}
          pageSize={PAGE_SIZE}
          totalPages={totalPages}
          totalElements={filtered.length}
          onChange={setPage}
        />
      )}
    </section>
  );
}
