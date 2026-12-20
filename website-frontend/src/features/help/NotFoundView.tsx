"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { Badge, Card } from "@/components/ui";
import styles from "./HelpPage.module.css";

export default function NotFoundView() {
  const locale = useLocale();
  const t = useTranslations("help");

  return (
    <div className={clsx("wg-container", styles.notFoundWrap)}>
      <Card padding="lg" className={styles.notFoundCard}>
        <Badge tone="neutral">{t("notFoundCode")}</Badge>
        <h1 className={styles.title}>{t("notFoundTitle")}</h1>
        <p className={styles.subtitle}>{t("notFoundDesc")}</p>
        <div className={styles.bottomNavActions}>
          <Link href={`/${locale}`} className={clsx(styles.linkButton, styles.linkDark)}>
            {t("backHome")}
          </Link>
          <Link href={`/${locale}/services`} className={clsx(styles.linkButton, styles.linkSecondary)}>
            {t("exploreServices")}
          </Link>
        </div>
      </Card>
    </div>
  );
}
