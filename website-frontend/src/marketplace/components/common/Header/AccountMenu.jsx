import { useTranslations } from "next-intl";
import React, { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck, BriefcaseBusiness, Calendar, ChevronDown, ClipboardCheck, Contact,
  CreditCard, FilePlus2, Landmark, LogOut, MapPin, MessageSquare, Package,
  ShieldAlert, ShieldCheck, Sparkles, Star, UserCog, UserRound, Wallet,
} from 'lucide-react';
import { authApi } from '../../../api/authApi';
import { useAuthToken } from '../../../hooks/useAuthToken';
import { useMessages } from '../../../hooks/useMessages';
import { totalUnread } from '../../../api/messageApi';
import { hasRole } from '../../../utils/jwt';
import styles from './AccountMenu.module.css';
import { useMyDisplayName } from '../../../hooks/useMyDisplayName';

// Compact navigation: the two groups people use daily stay visible, the rest
// (jobs, provider tools, top-up) live behind "Xem thêm" so nothing is lost.
export const buildAccountGroups = tr => [
  {
    title: tr("m46"),
    items: [
      { key: 'profile-settings', icon: UserCog, label: tr("accountMenuProfile") },
      { key: 'orders', icon: Package, label: tr("accountMenuOrders") },
      { key: 'review-form', icon: Star, label: tr("accountMenuReviews") },
      { key: 'saved-services', icon: Sparkles, label: tr("savedServices") },
      { key: 'email-verification', icon: ShieldCheck, label: tr("verifyEmail") },
      { key: 'messages', icon: MessageSquare, label: tr("accountMenuMessages") },
      { key: 'address-book', icon: MapPin, label: tr("m48") },
      { key: 'wallet', icon: Wallet, label: tr("m52") },
    ],
  },
  {
    title: tr("accountGroupWork"),
    items: [
      { key: 'provider-profile', icon: Contact, label: tr("accountMenuProviderProfile") },
      { key: 'my-services', icon: Sparkles, label: tr("accountMenuMyServices") },
      { key: 'availability', icon: Calendar, label: tr("accountMenuAvailability") },
      { key: 'booking-slots', icon: Calendar, label: tr("accountMenuSlots") },
      { key: 'verification-center', icon: ShieldCheck, label: tr("accountMenuVerification") },
    ],
  },
  {
    title: tr("accountGroupMore"),
    optional: true,
    items: [
      { key: 'job-list', icon: BriefcaseBusiness, label: tr("accountMenuFindWork") },
      { key: 'job-post', icon: FilePlus2, label: tr("m57") },
      { key: 'proposal-review', icon: ClipboardCheck, label: tr("accountMenuProposals") },
      { key: 'dispute-center', icon: ShieldAlert, label: tr("accountMenuDisputes") },
      { key: 'provider-onboarding', icon: BadgeCheck, label: tr("m61") },
      { key: 'payment-gateway', icon: CreditCard, label: tr("accountMenuTopUp") },
      { key: 'payout-settings', icon: Landmark, label: tr("accountMenuWithdraw") },
    ],
  },
];

// Admin area is its own route (/[locale]/admin), not a shell page key, so it is
// opened with a full navigation instead of onNavigate.
export const buildAdminGroup = tr => ({
  title: tr("accountMenuAdmin"),
  items: [{
    key: 'admin',
    icon: ShieldCheck,
    label: tr("accountMenuAdmin"),
    href: 'admin'
  }]
});

// Groups visible to the signed-in token (admin group for either admin role).
export const accountGroupsFor = (token, tr) => {
  const provider = hasRole(token, 'PROVIDER');
  const groups = buildAccountGroups(tr).map(group => ({
    ...group,
    items: group.items.filter(item => provider || !['my-services', 'availability', 'verification-center', 'provider-profile', 'payout-settings'].includes(item.key)),
  }));
  if (!provider) {
    groups[1].items.unshift(groups[2].items.find(item => item.key === 'provider-onboarding'));
    groups[2].items = groups[2].items.filter(item => item.key !== 'provider-onboarding');
  }
  return hasRole(token, 'ADMIN') || hasRole(token, 'SUPER_ADMIN') ? [...groups, buildAdminGroup(tr)] : groups;
};

// Shell page keys go through onNavigate; items with `href` are separate routes.
// The three wallet destinations open the Finance hub on the matching tab (Ví /
// Nạp tiền / Rút tiền) instead of the standalone pages.
const FINANCE_ITEM_TABS = {
  'wallet': 'wallet',
  'payment-gateway': 'deposit',
  'payout-settings': 'payout'
};
export const openAccountItem = (item, onNavigate) => {
  if (item.href) {
    const locale = window.location.pathname.split('/')[1] || 'vi';
    window.location.href = `/${locale}/${item.href}`;
    return;
  }
  const financeTab = FINANCE_ITEM_TABS[item.key];
  if (financeTab && onNavigate) {
    onNavigate('finance', { tab: financeTab });
    return;
  }
  if (onNavigate) onNavigate(item.key);
};

export default function AccountMenu({ onNavigate, activePage, onLogout }) {
  const tr = useTranslations("misc");
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const token = useAuthToken();
  const groups = accountGroupsFor(token, tr);
  const visibleGroups = groups.filter(group => !group.optional || showAll);
  const hasOptional = groups.some(group => group.optional);
  const unread = totalUnread(useMessages());
  // Trigger shows who is signed in: "Nguyễn Văn A" (myInfo) with the login id
  // as fallback while the profile is unavailable.
  const displayName = useMyDisplayName();

  // Close on outside click or Escape (focus returns to the trigger).
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = e => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = e => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const go = item => {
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
        onClick={() => setOpen(v => !v)}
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
          {visibleGroups.map(group => (
            <div key={group.title} className={styles.group} role="group" aria-label={group.title}>
              <p className={styles.groupTitle}>{group.title}</p>
              {group.items.map(item => (
                <button
                  key={item.key}
                  type="button"
                  role="menuitem"
                  className={item.key === activePage ? `${styles.item} ${styles.itemActive}` : styles.item}
                  aria-current={item.key === activePage ? 'page' : undefined}
                  onClick={() => go(item)}
                >
                  <item.icon size={16} className={styles.itemIcon} aria-hidden="true" />
                  {item.label}
                  {item.key === 'messages' && unread > 0 && (
                    <span className={styles.count} aria-label={tr("accountMenuUnread", { p0: unread })}>
                      {unread > 9 ? '9+' : unread}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ))}
          {hasOptional && (
            <button type="button" className={styles.moreBtn} aria-expanded={showAll} onClick={() => setShowAll(v => !v)}>
              {showAll ? tr("accountShowLess") : tr("accountShowMore")}
            </button>
          )}
          <button type="button" role="menuitem" className={`${styles.item} ${styles.logout}`} onClick={() => {
            setOpen(false);
            if (onLogout) onLogout(); else authApi.logout();
          }}>
            <LogOut size={16} />{tr("m71")}
          </button>
        </div>
      )}
    </div>
  );
}
