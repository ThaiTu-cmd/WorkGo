"use client";

import clsx from "clsx";
import { useTranslations } from "next-intl";
import { Input } from "./Field";
import styles from "./DateRange.module.css";

export interface DateRangeProps {
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  fromLabel?: string;
  toLabel?: string;
  mode?: "date" | "datetime-local";
  disabled?: boolean;
  error?: string | null;
  className?: string;
}

export function DateRange({
  from,
  to,
  onFromChange,
  onToChange,
  fromLabel,
  toLabel,
  mode = "date",
  disabled,
  error,
  className,
}: DateRangeProps) {
  const t = useTranslations("uiKit");
  return (
    <div className={clsx(styles.group, className)}>
      <Input
        className={styles.item}
        type={mode}
        label={fromLabel ?? t("fromDate")}
        value={from}
        max={to || undefined}
        disabled={disabled}
        onChange={(e) => onFromChange(e.target.value)}
      />
      <Input
        className={styles.item}
        type={mode}
        label={toLabel ?? t("toDate")}
        value={to}
        min={from || undefined}
        disabled={disabled}
        onChange={(e) => onToChange(e.target.value)}
      />
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
