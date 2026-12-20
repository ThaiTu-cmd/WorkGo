"use client";

import clsx from "clsx";
import { useTranslations } from "next-intl";
import styles from "./Spinner.module.css";

export interface SpinnerProps {
  size?: number;
  className?: string;
  /** Accessible label; defaults to "Loading…". Pass "" inside a labelled control. */
  label?: string;
}

export function Spinner({ size = 20, className, label }: SpinnerProps) {
  const t = useTranslations("uiKit");
  const text = label ?? t("loading");
  return (
    <span
      className={clsx(styles.spinner, className)}
      style={{ width: size, height: size }}
      role={text ? "status" : undefined}
      aria-label={text || undefined}
      aria-hidden={text ? undefined : true}
    />
  );
}
