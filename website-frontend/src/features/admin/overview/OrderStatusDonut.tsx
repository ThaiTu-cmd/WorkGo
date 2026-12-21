"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { adminHref } from "../adminPolicy";
import styles from "./AdminOverview.module.css";

type Props = {
  total: number;
  completed: number;
  inProgress: number;
  delivered: number;
};

export function OrderStatusDonut({ total, completed, inProgress, delivered }: Props) {
  const t = useTranslations("admin.overview");
  const locale = useLocale();
  const safeTotal = Math.max(0, total);
  const other = Math.max(0, safeTotal - completed - inProgress - delivered);
  const numFmt = new Intl.NumberFormat(locale === "en" ? "en-US" : "vi-VN");
  const pctFmt = new Intl.NumberFormat(locale === "en" ? "en-US" : "vi-VN", {
    maximumFractionDigits: 1,
  });

  const slices = [
    { key: "completed", color: "var(--color-brand-800)", label: t("completed"), value: completed },
    { key: "inProgress", color: "var(--color-brand-500)", label: t("inProgress"), value: inProgress },
    { key: "delivered", color: "var(--color-brand-400)", label: t("delivered"), value: delivered },
    { key: "other", color: "var(--border-default)", label: t("other"), value: other },
  ];

  const nonZeroCount = slices.filter((slice) => slice.value > 0).length;
  const divisor = safeTotal || 1;
  let offset = 0;

  return (
    <section className={styles.card}>
      <div className={styles.sectionTitle}>
        <h2>{t("orderStatus")}</h2>
        <Link className={styles.sectionLink} href={adminHref(locale, "monitoring")}>
          {t("viewOrders")}
        </Link>
      </div>

      <div className={styles.ring}>
        <svg viewBox="0 0 200 200" aria-hidden="true">
          {safeTotal === 0 ? (
            <circle
              cx="100"
              cy="100"
              r="85"
              fill="none"
              stroke="var(--border-default)"
              strokeWidth="25"
            />
          ) : (
            slices.map((slice) => {
              if (slice.value <= 0) return null;
              const part = (slice.value / divisor) * 100;
              const dash = Math.max(0, part - (nonZeroCount > 1 ? 0.6 : 0));
              const currentOffset = offset;
              offset += part;
              return (
                <circle
                  key={slice.key}
                  cx="100"
                  cy="100"
                  r="85"
                  pathLength="100"
                  fill="none"
                  stroke={slice.color}
                  strokeWidth="25"
                  strokeDasharray={`${dash} 100`}
                  strokeDashoffset={-currentOffset}
                />
              );
            })
          )}
        </svg>
        <b className={styles.ringValue}>{numFmt.format(safeTotal)}</b>
        <small className={styles.ringLabel}>{t("totalOrders")}</small>
      </div>

      <div className={styles.legend}>
        {slices.map((slice) => (
          <div key={slice.key} className={styles.legendRow}>
            <i className={styles.legendSwatch} style={{ background: slice.color }} aria-hidden="true" />
            <span>{slice.label}</span>
            <b className={styles.legendValue}>{numFmt.format(slice.value)}</b>
            <small className={styles.legendPct}>
              {safeTotal > 0 ? `${pctFmt.format((slice.value / safeTotal) * 100)}%` : "0%"}
            </small>
          </div>
        ))}
      </div>
    </section>
  );
}
