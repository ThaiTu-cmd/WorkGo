"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import LanguageSwitcher from "@/components/common/LanguageSwitcher";
import styles from "./Auth.module.css";

/** Khung toi gian cho trang dang nhap/dang ky: logo + doi ngon ngu, khong menu. */
export default function AuthChrome({ children }: { children: ReactNode }) {
  const t = useTranslations("header");
  const locale = useLocale();
  return (
    <div className={styles.chrome}>
      <header className={styles.bar}>
        <Link href={`/${locale}`} className={styles.logo} aria-label={t("logoAlt")}>
          Work<span className={styles.logoAccent}>Go</span>
          <span className={styles.logoDot} aria-hidden="true" />
        </Link>
        <LanguageSwitcher variant="pill" />
      </header>
      <main className={styles.body} id="main-content">{children}</main>
    </div>
  );
}
