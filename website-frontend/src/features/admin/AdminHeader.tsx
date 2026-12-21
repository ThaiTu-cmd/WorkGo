"use client";

import Link from "next/link";
import { LogOut, PanelLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import type { AdminRole } from "./adminPolicy";
import { switchAdminLocalePath } from "./adminFilter";
import { AdminAvatar } from "./components/AdminAvatar";
import styles from "./AdminShell.module.css";

type Props = {
  name: string;
  role: AdminRole;
  locale: string;
  pathname: string;
  compact: boolean;
  mobileOpen: boolean;
  onToggleNavigation: () => void;
  onLogout: () => void;
};

export function AdminHeader({
  name,
  role,
  locale,
  pathname,
  compact,
  mobileOpen,
  onToggleNavigation,
  onLogout,
}: Props) {
  const t = useTranslations("admin");
  const otherLocale = locale === "vi" ? "en" : "vi";
  const switchHref = switchAdminLocalePath(pathname, otherLocale);

  return (
    <header className={styles.header}>
      <button
        id="admin-nav-toggle"
        className={styles.control}
        type="button"
        aria-label={t("toggleNavigation")}
        aria-controls="admin-navigation"
        aria-expanded={mobileOpen || !compact}
        onClick={onToggleNavigation}
      >
        <PanelLeft size={19} aria-hidden="true" />
      </button>

      <div className={styles.tools}>
        <Link
          className={styles.localeSwitch}
          href={switchHref}
          hrefLang={otherLocale}
          title={t("switchLocale", { locale: otherLocale.toUpperCase() })}
          aria-label={t("switchLocale", { locale: otherLocale.toUpperCase() })}
        >
          {locale.toUpperCase()}
        </Link>

        <div className={styles.account}>
          <AdminAvatar name={name} variant="account" />
          <span className={styles.accountText}>
            <strong>{name}</strong>
            <small>{t(`roles.${role}`)}</small>
          </span>
        </div>

        <button
          className={styles.control}
          type="button"
          onClick={onLogout}
          aria-label={t("signOut")}
          title={t("signOut")}
        >
          <LogOut size={17} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
