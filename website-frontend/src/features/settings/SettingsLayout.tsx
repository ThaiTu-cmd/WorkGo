"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { localizedPagePath } from "@/lib/routes";
import styles from "./Settings.module.css";

const tabs = [
  ["profile-settings", "profile"],
  ["security-settings", "security"],
  ["address-book", "addresses"],
  ["verification-center", "verification"],
] as const;

export default function SettingsLayout({ children }: { children: ReactNode }) {
  const t = useTranslations("accountSettings");
  const locale = useLocale();
  const path = usePathname();
  return (
    <div className={`wg-container ${styles.page}`}>
      <h1>{t("title")}</h1>
      <div className={styles.layout}>
        <nav className={styles.nav} aria-label={t("title")}>
          {tabs.map(([page, label]) => {
            const href = localizedPagePath(locale, page);
            return <Link key={page} href={href} aria-current={path === href ? "page" : undefined}>{t(label)}</Link>;
          })}
        </nav>
        <section className={styles.content}>{children}</section>
      </div>
    </div>
  );
}
