"use client";

import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "./Button";
import styles from "./Pagination.module.css";

export interface PaginationProps {
  /** Zero-based current page index. */
  page: number;
  totalPages: number;
  totalElements: number;
  onChange: (page: number) => void;
  /** Optional formatted summary overriding the default uiKit string. */
  summary?: string;
  previousLabel?: string;
  nextLabel?: string;
  className?: string;
}

export function Pagination({
  page,
  totalPages,
  totalElements,
  onChange,
  summary,
  previousLabel,
  nextLabel,
  className,
}: PaginationProps) {
  const t = useTranslations("uiKit");
  const current = totalPages > 0 ? page + 1 : 0;

  return (
    <div className={clsx(styles.bar, className)}>
      <span className={styles.summary}>
        {summary ?? t("pageSummary", { total: totalElements, page: current, pages: totalPages })}
      </span>
      <div className={styles.controls}>
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 0}
          onClick={() => onChange(page - 1)}
          aria-label={previousLabel ?? t("previousPage")}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </Button>
        <span className={styles.pageTag} aria-live="polite">
          {current} / {totalPages}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={page + 1 >= totalPages}
          onClick={() => onChange(page + 1)}
          aria-label={nextLabel ?? t("nextPage")}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
