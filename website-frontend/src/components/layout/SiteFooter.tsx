"use client";

import { useLocale, useTranslations } from "next-intl";
import { localizedPagePath, type RouteParams } from "@/lib/routes";
import { ShieldCheck } from "lucide-react";
import type { CatalogFilterParams, PageKey } from "@/components/shell/MarketplaceShell";
import LanguageSwitcher from "@/components/common/LanguageSwitcher";
import { FOOTER_COLUMNS } from "./footerLinks";
import styles from "./SiteFooter.module.css";

export interface SiteFooterProps {
  onNavigate: (page: PageKey, params?: CatalogFilterParams) => void;
}

/** Link columns on top, brand + copyright + language below (Fiverr layout). */
export default function SiteFooter({ onNavigate }: SiteFooterProps) {
  const t = useTranslations("footer");
  const th = useTranslations("header");
  const locale = useLocale();

  return (
    <footer className={styles.footer}>
      <div className="wg-container">
        <nav className={styles.columns} aria-label={t("bottomNav")}>
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.titleKey} className={styles.column}>
              <h2 className={styles.columnTitle}>{t(col.titleKey)}</h2>
              <ul className={styles.links}>
                {col.links.map((link) => (
                  <li key={link.labelKey}>
                    <a
                      href={localizedPagePath(locale, link.page, link.params as RouteParams)}
                      className={styles.link}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                        e.preventDefault();
                        onNavigate(link.page, link.params);
                      }}
                    >
                      {t(link.labelKey)}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className={styles.bottom}>
          <div className={styles.brand}>
            <button type="button" className={styles.logo} aria-label={th("logoAlt")} onClick={() => onNavigate("home")}>
              {/* Brand name: not translated. */}
              Work<span className={styles.logoAccent}>Go</span>
            </button>
            <span className={styles.copyright}>{th("copyright")}</span>
          </div>
          <p className={styles.tagline}>
            <ShieldCheck size={16} aria-hidden="true" />
            {t("tagline")}
          </p>
          <LanguageSwitcher variant="pill" />
        </div>
      </div>
    </footer>
  );
}
