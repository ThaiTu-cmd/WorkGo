"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import styles from "./AdminPagination.module.css";

type Props = {
  /** Zero-based current page index. */
  page: number;
  pageSize: number;
  totalPages: number;
  totalElements: number;
  onChange: (page: number) => void;
};

/**
 * Exact mockup pagination bar (`tables.js` lines 1-6):
 * `1–10 trên 48 mục` on the left, compact `<` `>` icon buttons on the right.
 */
export function AdminPagination({
  page,
  pageSize,
  totalPages,
  totalElements,
  onChange,
}: Props) {
  const t = useTranslations("admin");
  if (totalElements <= 0) return null;
  const from = page * pageSize + 1;
  const to = Math.min((page + 1) * pageSize, totalElements);

  return (
    <div className={styles.pager}>
      <span className={styles.summary}>
        {t("common.rangeSummary", { from, to, total: totalElements })}
      </span>
      <button
        type="button"
        className={styles.btn}
        disabled={page <= 0}
        aria-label={t("common.prevPage")}
        title={t("common.prevPage")}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft size={16} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={styles.btn}
        disabled={page + 1 >= totalPages}
        aria-label={t("common.nextPage")}
        title={t("common.nextPage")}
        onClick={() => onChange(page + 1)}
      >
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
