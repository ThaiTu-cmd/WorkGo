"use client";

import Link from "next/link";
import {
  Activity,
  Award,
  BadgeCheck,
  Banknote,
  Bell,
  BriefcaseBusiness,
  ChevronDown,
  ClipboardCheck,
  Flag,
  FolderTree,
  GitCompareArrows,
  LayoutDashboard,
  LifeBuoy,
  Moon,
  Package,
  Percent,
  ScrollText,
  ShieldQuestion,
  Star,
  Sun,
  Users,
  Vault,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  adminHref,
  sectionLabelKey,
  type AdminRole,
  type AdminSection,
  type adminPolicy,
} from "./adminPolicy";
import styles from "./AdminShell.module.css";

const icons = {
  home: LayoutDashboard,
  users: Users,
  providers: BadgeCheck,
  "score-reviews": ClipboardCheck,
  categories: FolderTree,
  services: Package,
  jobs: BriefcaseBusiness,
  reviews: Star,
  monitoring: Activity,
  "order-support": LifeBuoy,
  reports: Flag,
  reputation: Award,
  escrow: Vault,
  payouts: Banknote,
  reconciliation: GitCompareArrows,
  fees: Percent,
  "fee-policies": Percent,
  support: ShieldQuestion,
  broadcast: Bell,
  audit: ScrollText,
} satisfies Record<AdminSection, typeof Users>;

export type SidebarBadge = { count: number; label?: string };

type Props = {
  locale: string;
  role: AdminRole;
  section: string;
  groups: ReturnType<typeof adminPolicy>["groups"];
  badges?: Partial<Record<AdminSection, SidebarBadge>>;
  dark: boolean;
  compact: boolean;
  mobileOpen: boolean;
  onToggleTheme: () => void;
  onClose: () => void;
};

export function AdminSidebar({
  locale,
  role,
  section,
  groups,
  badges,
  dark,
  compact,
  mobileOpen,
  onToggleTheme,
  onClose,
}: Props) {
  const t = useTranslations("admin");
  const ThemeIcon = dark ? Sun : Moon;

  return (
    <>
      {mobileOpen && (
        <button
          className={styles.veil}
          type="button"
          onClick={onClose}
          aria-label={t("closeNavigation")}
        />
      )}
      <aside
        className={styles.sidebar}
        data-mobile-open={mobileOpen}
        onKeyDown={(event) => {
          if (event.key === "Escape" && mobileOpen) onClose();
        }}
      >
        <div className={styles.brandRow}>
          <Link
            href={adminHref(locale, "home")}
            className={styles.brand}
            aria-label="WorkGo Admin"
            onClick={onClose}
          >
            <span className={styles.wordmark}>
              Work<span>Go</span>
              <i aria-hidden="true" />
            </span>
            <small>Admin</small>
          </Link>
          <button
            className={styles.mobileClose}
            type="button"
            onClick={onClose}
            aria-label={t("closeNavigation")}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <nav id="admin-navigation" className={styles.navigation} aria-label={t("navigation")}>
          {groups.map((group) => {
            const links = group.sections.map((item) => {
              const Icon = icons[item];
              const text = t(sectionLabelKey(role, item));
              const badge = badges?.[item];
              const showBadge = badge && badge.count > 0;
              const accessibleName = showBadge && badge.label ? `${text} · ${badge.label}` : text;

              return (
                <Link
                  key={item}
                  href={adminHref(locale, item)}
                  className={styles.navLink}
                  onClick={onClose}
                  title={accessibleName}
                  aria-label={accessibleName}
                  aria-current={item === section ? "page" : undefined}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span className={styles.navText}>{text}</span>
                  {showBadge && (
                    <b className={styles.navBadge} aria-hidden="true" title={badge.label}>
                      {badge.count}
                    </b>
                  )}
                </Link>
              );
            });

            if (group.label === "overview" || (compact && !mobileOpen)) {
              return (
                <div key={group.label} className={styles.flatGroup}>
                  {links}
                </div>
              );
            }

            return (
              <details open key={group.label} className={styles.group}>
                <summary>
                  {t(`groups.${group.label}`)}
                  <ChevronDown size={14} aria-hidden="true" />
                </summary>
                <div className={styles.groupLinks}>{links}</div>
              </details>
            );
          })}
        </nav>

        <div className={styles.sidebarFooter}>
          <button
            className={styles.theme}
            type="button"
            aria-pressed={dark}
            onClick={onToggleTheme}
            title={t(dark ? "lightMode" : "darkMode")}
          >
            <ThemeIcon size={17} aria-hidden="true" />
            <span>{t(dark ? "lightMode" : "darkMode")}</span>
          </button>
        </div>
      </aside>
    </>
  );
}
