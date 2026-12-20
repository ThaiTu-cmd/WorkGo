"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import clsx from "clsx";
import {
  BadgeCheck,
  BriefcaseBusiness,
  Calendar,
  ChevronDown,
  ClipboardCheck,
  Contact,
  CreditCard,
  FilePlus2,
  Landmark,
  LogOut,
  MapPin,
  MessageSquare,
  Package,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  UserCog,
  UserRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { authApi } from "@/marketplace/api/authApi";
import { totalUnread } from "@/marketplace/api/messageApi";
import { useAuthToken } from "@/marketplace/hooks/useAuthToken";
import { useMessages } from "@/marketplace/hooks/useMessages";
import { useMyDisplayName } from "@/marketplace/hooks/useMyDisplayName";
import { hasRole } from "@/marketplace/utils/jwt";
import type { CatalogFilterParams, PageKey } from "@/lib/routes";
import styles from "./AccountMenu.module.css";

export interface AccountMenuItem {
  key: string;
  icon: LucideIcon;
  label: string;
  href?: string;
}

export interface AccountMenuGroup {
  title: string;
  optional?: boolean;
  items: AccountMenuItem[];
}

type Translator = (key: string, values?: Record<string, string | number>) => string;
type NavigateFn = (page: PageKey, params?: CatalogFilterParams) => void;

export const buildAccountGroups = (tr: Translator): AccountMenuGroup[] => [
  {
    title: tr("m46"),
    items: [
      { key: "profile-settings", icon: UserCog, label: tr("accountMenuProfile") },
      { key: "orders", icon: Package, label: tr("accountMenuOrders") },
      { key: "review-form", icon: Star, label: tr("accountMenuReviews") },
      { key: "saved-services", icon: Sparkles, label: tr("savedServices") },
      { key: "email-verification", icon: ShieldCheck, label: tr("verifyEmail") },
      { key: "messages", icon: MessageSquare, label: tr("accountMenuMessages") },
      { key: "address-book", icon: MapPin, label: tr("m48") },
      { key: "wallet", icon: Wallet, label: tr("m52") },
    ],
  },
  {
    title: tr("accountGroupWork"),
    items: [
      { key: "provider-profile", icon: Contact, label: tr("accountMenuProviderProfile") },
      { key: "my-services", icon: Sparkles, label: tr("accountMenuMyServices") },
      { key: "availability", icon: Calendar, label: tr("accountMenuAvailability") },
      { key: "booking-slots", icon: Calendar, label: tr("accountMenuSlots") },
      { key: "verification-center", icon: ShieldCheck, label: tr("accountMenuVerification") },
    ],
  },
  {
    title: tr("accountGroupMore"),
    optional: true,
    items: [
      { key: "job-list", icon: BriefcaseBusiness, label: tr("accountMenuFindWork") },
      { key: "job-post", icon: FilePlus2, label: tr("m57") },
      { key: "proposal-review", icon: ClipboardCheck, label: tr("accountMenuProposals") },
      { key: "dispute-center", icon: ShieldAlert, label: tr("accountMenuDisputes") },
      { key: "provider-onboarding", icon: BadgeCheck, label: tr("m61") },
      { key: "payment-gateway", icon: CreditCard, label: tr("accountMenuTopUp") },
      { key: "payout-settings", icon: Landmark, label: tr("accountMenuWithdraw") },
    ],
  },
];

export const buildAdminGroup = (tr: Translator): AccountMenuGroup => ({
  title: tr("accountMenuAdmin"),
  items: [
    {
      key: "admin",
      icon: ShieldCheck,
      label: tr("accountMenuAdmin"),
      href: "admin",
    },
  ],
});

const PROVIDER_ONLY_KEYS = new Set([
  "my-services",
  "availability",
  "verification-center",
  "provider-profile",
  "payout-settings",
]);

export const accountGroupsFor = (token: string | null | undefined, tr: Translator): AccountMenuGroup[] => {
  const provider = hasRole(token, "PROVIDER");
  const groups = buildAccountGroups(tr).map((group) => ({
    ...group,
    items: group.items.filter((item) => provider || !PROVIDER_ONLY_KEYS.has(item.key)),
  }));
  if (!provider) {
    const onboarding = groups[2].items.find((item) => item.key === "provider-onboarding");
    if (onboarding) {
      groups[1].items.unshift(onboarding);
      groups[2].items = groups[2].items.filter((item) => item.key !== "provider-onboarding");
    }
  }
  return hasRole(token, "ADMIN") || hasRole(token, "SUPER_ADMIN")
    ? [...groups, buildAdminGroup(tr)]
    : groups;
};

const FINANCE_ITEM_TABS: Record<string, string> = {
  wallet: "wallet",
  "payment-gateway": "deposit",
  "payout-settings": "payout",
};

export const openAccountItem = (item: Pick<AccountMenuItem, "key" | "href">, onNavigate?: NavigateFn) => {
  if (item.href) {
    const locale = window.location.pathname.split("/")[1] || "vi";
    window.location.href = `/${locale}/${item.href}`;
    return;
  }
  const financeTab = FINANCE_ITEM_TABS[item.key];
  if (financeTab && onNavigate) {
    onNavigate("finance", { tab: financeTab });
    return;
  }
  if (onNavigate) onNavigate(item.key as PageKey);
};

export interface AccountMenuProps {
  onNavigate?: NavigateFn;
  activePage?: PageKey;
  onLogout?: () => void;
}

export default function AccountMenu({ onNavigate, activePage, onLogout }: AccountMenuProps) {
  const tr = useTranslations("misc");
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const token = useAuthToken();
  const groups = accountGroupsFor(token, tr);
  const visibleGroups = groups.filter((group) => !group.optional || showAll);
  const hasOptional = groups.some((group) => group.optional);
  const unread = totalUnread(useMessages());
  const displayName = useMyDisplayName();

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const go = (item: AccountMenuItem) => {
    setOpen(false);
    openAccountItem(item, onNavigate);
  };

  return (
    <div className={styles.root} ref={rootRef}>
      <button
        type="button"
        ref={triggerRef}
        className={styles.trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={unread > 0 ? tr("m67", { p0: unread }) : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={styles.triggerIcon}>
          <UserRound size={18} />
          {unread > 0 && <span className={styles.dot} aria-hidden="true" />}
        </span>
        <span className={styles.triggerLabel} title={displayName || undefined}>
          {displayName || tr("m46")}
        </span>
        <ChevronDown size={16} className={open ? styles.chevronOpen : styles.chevron} />
      </button>

      {open && (
        <div className={styles.panel} role="menu" aria-label={tr("m68")}>
          {visibleGroups.map((group) => (
            <div key={group.title} className={styles.group} role="group" aria-label={group.title}>
              <p className={styles.groupTitle}>{group.title}</p>
              {group.items.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  role="menuitem"
                  className={clsx(styles.item, item.key === activePage && styles.itemActive)}
                  aria-current={item.key === activePage ? "page" : undefined}
                  onClick={() => go(item)}
                >
                  <item.icon size={16} className={styles.itemIcon} aria-hidden="true" />
                  {item.label}
                  {item.key === "messages" && unread > 0 && (
                    <span className={styles.count} aria-label={tr("accountMenuUnread", { p0: unread })}>
                      {unread > 9 ? "9+" : unread}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ))}
          {hasOptional && (
            <button
              type="button"
              className={styles.moreBtn}
              aria-expanded={showAll}
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll ? tr("accountShowLess") : tr("accountShowMore")}
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className={clsx(styles.item, styles.logout)}
            onClick={() => {
              setOpen(false);
              if (onLogout) onLogout();
              else void authApi.logout();
            }}
          >
            <LogOut size={16} />
            {tr("m71")}
          </button>
        </div>
      )}
    </div>
  );
}
