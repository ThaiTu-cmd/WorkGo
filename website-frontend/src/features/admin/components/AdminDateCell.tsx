"use client";

import { useLocale } from "next-intl";

const intlLocale = (locale: string) => (locale === "en" ? "en-GB" : "vi-VN");

function parseDate(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatAdminTime(value: string | number | Date | null | undefined): string {
  const date = parseDate(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

export function formatAdminDate(value: string | number | Date | null | undefined, locale: string): string {
  const date = parseDate(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

/** Single-line timestamp matching mockup detail pairs & overview header: `13:51 · 21/12/2026`. */
export function formatAdminTimestamp(
  value: string | number | Date | null | undefined,
  locale: string,
): string {
  const date = parseDate(value);
  if (!date) return "—";
  return `${formatAdminTime(date)} · ${formatAdminDate(date, locale)}`;
}

/** Two-line table cell matching mockup tables.js: `HH:mm` over `<small>dd/MM/yyyy</small>`. */
export function AdminDateCell({ value }: { value: string | number | Date | null | undefined }) {
  const locale = useLocale();
  const date = parseDate(value);
  if (!date) return <span>—</span>;
  return (
    <span style={{ display: "grid", gap: 2, lineHeight: 1.35 }}>
      <span>{formatAdminTime(date)}</span>
      <small style={{ fontSize: 12, color: "var(--ink-soft)", fontWeight: 400 }}>
        {formatAdminDate(date, locale)}
      </small>
    </span>
  );
}
