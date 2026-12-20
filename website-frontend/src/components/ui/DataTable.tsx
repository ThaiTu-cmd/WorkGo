"use client";

import type { ReactNode } from "react";
import clsx from "clsx";
import { Skeleton } from "./Skeleton";
import { EmptyState, ErrorState } from "./States";
import styles from "./DataTable.module.css";

export interface DataTableProps {
  headers: string[];
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyTitle?: ReactNode;
  emptyDescription?: ReactNode;
  emptyAction?: ReactNode;
  onRetry?: () => void;
  /** Number of shimmer rows while loading. */
  skeletonRows?: number;
  /** Optional footer slot (typically <Pagination />). */
  pagination?: ReactNode;
  tableClassName?: string;
  className?: string;
  children?: ReactNode;
}

export function DataTable({
  headers,
  loading = false,
  error = null,
  empty = false,
  emptyTitle,
  emptyDescription,
  emptyAction,
  onRetry,
  skeletonRows = 5,
  pagination,
  tableClassName,
  className,
  children,
}: DataTableProps) {
  const cols = Math.max(1, Math.min(headers.length, 6));

  return (
    <div className={clsx(styles.surface, className)}>
      {loading ? (
        <div className={styles.skeletonWrap} role="status" aria-busy="true">
          <div
            className={styles.skeletonHeader}
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: cols }, (_, i) => (
              <Skeleton key={i} height={12} width={i === 0 ? "55%" : "45%"} />
            ))}
          </div>
          {Array.from({ length: skeletonRows }, (_, rowIdx) => (
            <div
              key={rowIdx}
              className={styles.skeletonRow}
              style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: cols }, (_, colIdx) => (
                <Skeleton
                  key={colIdx}
                  height={14}
                  width={colIdx === 0 ? "82%" : colIdx === cols - 1 ? "55%" : "68%"}
                />
              ))}
            </div>
          ))}
        </div>
      ) : error ? (
        <ErrorState size="inline" description={error} onRetry={onRetry} />
      ) : empty ? (
        <EmptyState
          size="inline"
          title={emptyTitle}
          description={emptyDescription}
          action={emptyAction}
        />
      ) : (
        <>
          <div className={styles.scroll}>
            <table className={clsx(styles.table, tableClassName)}>
              <thead>
                <tr>
                  {headers.map((header) => (
                    <th scope="col" key={header}>
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>{children}</tbody>
            </table>
          </div>
          {pagination}
        </>
      )}
    </div>
  );
}
