"use client";

import { useTranslations } from "next-intl";
import styles from "./CheckinCode.module.css";

/** The 6-digit check-in code shown to the client for ONSITE orders. */
export function CheckinCode({ code }: { code: string }) {
  const tr = useTranslations("misc");
  return (
    <span className={styles.code} aria-label={tr("m765", { p0: code.split("").join(" ") })}>
      {code}
    </span>
  );
}
