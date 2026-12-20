"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations, useTranslations as useUiCopy } from "next-intl";
import { useParams, usePathname, useRouter } from "next/navigation";
import { Home, Loader2, LogOut, Menu, Search, ShieldCheck, ShieldX, X } from "lucide-react";
import { adminApi, authApi, decodeToken, useAuthToken } from "@/components/shell/backend";
import { canAccessAdminPath, getAdminRoles } from "./adminPolicy";
import { ADMIN_NAV, adminHref, resolveQuickJump, type QuickJumpTarget } from "./adminNav";
import { cx, errorMessage } from "./ui";
import PasswordInput from "./PasswordInput";
import styles from "./admin.module.css";

const noopSubscribe = () => () => {};
const SIDEBAR_STORAGE_KEY = "workgo.admin.sidebarTheme";
const sidebarListeners = new Set<() => void>();

function subscribeSidebarTheme(callback: () => void) {
  sidebarListeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SIDEBAR_STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    sidebarListeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function getSidebarThemeSnapshot(): SidebarTheme {
  try {
    const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    return saved === "light" || saved === "dark" ? saved : "dark";
  } catch {
    return "dark";
  }
}

function getSidebarThemeServerSnapshot(): SidebarTheme {
  return "dark";
}

type SidebarTheme = "light" | "dark";
type StatsMap = Record<string, number>;
type StatsPayload = { result?: Record<string, unknown> };

const toNum = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

function getInitials(name?: string) {
  if (!name) return "A";
  const parts = name.trim().split(/[\s._@-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function computePendingBadges(
  identity: Record<string, unknown>,
  order: Record<string, unknown>,
  trust: Record<string, unknown>,
  payment: Record<string, unknown>,
): StatsMap {
  return {
    providers: toNum(identity.pendingProviders) + toNum(identity.pendingVerifications),
    sanctions: toNum(identity.pendingSanctionAppeals) + toNum(identity.pendingScoreReviews),
    support: toNum(identity.openSecuritySupport),
    "order-support": toNum(order.inputSupportCount) + toNum(order.revisionSupportCount) + toNum(order.previewSupportCount),
    disputes: toNum(trust.openDisputes) + toNum(trust.needsReconciliationDecisions),
    reports: toNum(trust.pendingReports),
    "reward-reviews": toNum(trust.pendingRewardReviews),
    payouts: toNum(payment.requestedPayoutCount),
    reconciliation: toNum(payment.reconciliationCaseCount),
  };
}

export default function AdminShell({ children }: { children: ReactNode }) {
  const uiCopy = useUiCopy("ui");
  const navTr = useTranslations("adminNav");
  const token = useAuthToken() as string | null;
  // useAuthToken starts null until it reads localStorage after mount, so wait
  // for the client before deciding between login / forbidden / admin.
  const ready = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [menuOpen, setMenuOpen] = useState(false);
  const sidebarTheme = useSyncExternalStore(
    subscribeSidebarTheme,
    getSidebarThemeSnapshot,
    getSidebarThemeServerSnapshot,
  );
  const [jumpQuery, setJumpQuery] = useState("");
  const [jumpTarget, setJumpTarget] = useState<QuickJumpTarget>("order");
  const [jumpError, setJumpError] = useState(false);
  const [badges, setBadges] = useState<StatsMap>({});
  const params = useParams<{ locale: string }>();
  const locale = params?.locale ?? "vi";
  const pathname = usePathname();
  const router = useRouter();

  const roles = useMemo(() => (token ? getAdminRoles(token) : []), [token]);
  const userName = token ? (decodeToken(token)?.sub as string | undefined) : undefined;
  const accountKey = `${userName ?? ""}|${roles.join(",")}`;
  const isSuperAdmin = roles.includes("SUPER_ADMIN");

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const changeSidebarTheme = (next: SidebarTheme) => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors.
    }
    sidebarListeners.forEach((fn) => fn());
  };

  useEffect(() => {
    if (!ready || !token || roles.length === 0) return;
    let alive = true;
    const sources = isSuperAdmin
      ? (["identity", "order", "trust", "payment"] as const)
      : (["order", "trust", "payment"] as const);
    Promise.allSettled(sources.map((service) => adminApi.getStats(service) as Promise<StatsPayload>))
      .then((results) => {
        if (!alive) return;
        const data: Record<string, Record<string, unknown>> = {};
        results.forEach((res, idx) => {
          data[sources[idx]] = res.status === "fulfilled" && res.value?.result ? res.value.result : {};
        });
        setBadges(
          computePendingBadges(data.identity ?? {}, data.order ?? {}, data.trust ?? {}, data.payment ?? {}),
        );
      })
      .catch(() => {
        // Non-blocking: sidebar continues cleanly if stats fail.
      });
    return () => {
      alive = false;
    };
  }, [ready, token, roles.length, isSuperAdmin, accountKey]);

  const jumpTargets = useMemo<QuickJumpTarget[]>(() => {
    const all: Array<{ id: QuickJumpTarget; section: string }> = [
      { id: "order", section: "monitoring" },
      { id: "dispute", section: "disputes" },
      { id: "user", section: "users" },
      { id: "escrow", section: "escrow" },
    ];
    return all.filter((item) => token && canAccessAdminPath(token, item.section)).map((item) => item.id);
  }, [token]);

  if (!ready) {
    return (
      <div className={styles.gate}>
        <Loader2 className={styles.spin} size={24} />
      </div>
    );
  }
  if (!token) return <AdminLogin locale={locale} />;
  const section = pathname.replace(`/${locale}/admin`, "").replace(/^\//, "");
  if (!canAccessAdminPath(token, section)) return <Forbidden locale={locale} />;

  const home = adminHref(locale, "");
  const effectiveTarget = jumpTargets.includes(jumpTarget) ? jumpTarget : (jumpTargets[0] ?? "order");

  const handleQuickJump = (e: FormEvent) => {
    e.preventDefault();
    const destination = resolveQuickJump(locale, jumpQuery, effectiveTarget, token);
    if (!destination) {
      setJumpError(true);
      return;
    }
    setJumpError(false);
    setJumpQuery("");
    setMenuOpen(false);
    router.push(destination);
  };

  const renderRoleLabels = (compact?: boolean) => (
    <div className={cx(styles.roleChipRow, compact && styles.roleChipRowCompact)}>
      {roles.map((role) => (
        <span
          key={role}
          className={cx(
            styles.roleChip,
            role === "SUPER_ADMIN" ? styles.roleChipSuper : styles.roleChipAdmin,
          )}
        >
          {role === "SUPER_ADMIN" ? navTr("roleSuperAdmin") : navTr("roleAdmin")}
        </span>
      ))}
    </div>
  );

  return (
    <div className={styles.root}>
      <aside
        className={cx(
          styles.sidebar,
          sidebarTheme === "dark" ? styles.sidebarDark : styles.sidebarLight,
          menuOpen && styles.sidebarOpen,
        )}
        aria-label={uiCopy("c68961f04eb")}
      >
        <div className={styles.brand}>
          <span className={styles.logoWordmark}>
            Work<b>Go</b><i aria-hidden="true" />
          </span>
          <span className={styles.brandDivider}>Admin</span>
          <button
            type="button"
            className={styles.sidebarCloseBtn}
            onClick={() => setMenuOpen(false)}
            aria-label={uiCopy("c704367c136")}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <nav className={styles.nav}>
          {ADMIN_NAV.map((group) => ({
            ...group,
            items: group.items.filter((item) => canAccessAdminPath(token, item.path)),
          }))
            .filter((group) => group.items.length)
            .map((group, groupIdx) => (
              <div key={group.title} className={styles.navGroup}>
                {groupIdx > 0 && (
                  <p className={styles.navGroupTitle}>{navTr(`groups.${group.title}`)}</p>
                )}
                {group.items.map((item) => {
                  const href = adminHref(locale, item.path);
                  const active = item.path
                    ? pathname === href || pathname.startsWith(`${href}/`)
                    : pathname === home;
                  const count = item.path ? (badges[item.path] ?? 0) : 0;
                  return (
                    <Link
                      key={item.path}
                      href={href}
                      className={cx(styles.navItem, active && styles.navItemActive)}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMenuOpen(false)}
                    >
                      <item.icon size={16} strokeWidth={1.9} aria-hidden="true" />
                      <span className={styles.navItemLabel}>{navTr(`items.${item.path || "dashboard"}`)}</span>
                      {item.badge === "soon" && <span className={styles.navBadge}>{uiCopy("cdceadb06b6")}</span>}
                      {item.badge !== "soon" && count > 0 && (
                        <em
                          className={styles.navCount}
                          aria-label={navTr("pendingCount", { count })}
                        >
                          {count > 99 ? "99+" : count}
                        </em>
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.sidebarThemeControl} role="group" aria-label={navTr("sidebarTheme")}>
            <button
              type="button"
              className={cx(styles.themeSegmentBtn, sidebarTheme === "light" && styles.themeSegmentActive)}
              aria-pressed={sidebarTheme === "light"}
              onClick={() => changeSidebarTheme("light")}
            >
              {navTr("sidebarLight")}
            </button>
            <button
              type="button"
              className={cx(styles.themeSegmentBtn, sidebarTheme === "dark" && styles.themeSegmentActive)}
              aria-pressed={sidebarTheme === "dark"}
              onClick={() => changeSidebarTheme("dark")}
            >
              {navTr("sidebarDark")}
            </button>
          </div>
          {userName && (
            <div className={styles.whoBlock}>
              <p className={styles.who}>
                {uiCopy("c5c0f042e22")}{" "}<strong>{userName}</strong>
              </p>
              {renderRoleLabels()}
            </div>
          )}
          <Link href={`/${locale}`} className={styles.navItem}>
            <Home size={16} strokeWidth={1.9} aria-hidden="true" />{" "}{uiCopy("cdd77edf71a")}
          </Link>
          <button type="button" className={cx(styles.navItem, styles.navButton)} onClick={() => authApi.logout()}>
            <LogOut size={16} strokeWidth={1.9} aria-hidden="true" />{" "}{uiCopy("cc9e0facd69")}
          </button>
        </div>
      </aside>

      {menuOpen && <div className={styles.backdrop} onClick={() => setMenuOpen(false)} />}

      <div className={styles.main}>
        <header className={styles.topbar}>
          <div className={styles.topbarInner}>
            <button
              type="button"
              className={cx(styles.btn, styles.mobileMenuBtn)}
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? uiCopy("c704367c136") : uiCopy("cfa9e595c62")}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>

            <form className={styles.quickJumpForm} onSubmit={handleQuickJump} role="search">
              <select
                className={styles.quickJumpSelect}
                value={effectiveTarget}
                onChange={(e) => {
                  setJumpTarget(e.target.value as QuickJumpTarget);
                  setJumpError(false);
                }}
                aria-label={navTr("quickJumpTarget")}
              >
                {jumpTargets.map((target) => (
                  <option key={target} value={target}>
                    {navTr(`quickJumpTargets.${target}`)}
                  </option>
                ))}
              </select>
              <div className={styles.quickJumpInputWrap}>
                <Search size={15} aria-hidden="true" className={styles.quickJumpIcon} />
                <input
                  type="search"
                  className={styles.quickJumpInput}
                  value={jumpQuery}
                  onChange={(e) => {
                    setJumpQuery(e.target.value);
                    if (jumpError) setJumpError(false);
                  }}
                  placeholder={navTr("quickJumpPlaceholder")}
                  aria-invalid={jumpError}
                />
              </div>
              <button type="submit" className={cx(styles.btn, styles.quickJumpBtn)}>
                {navTr("quickJumpGo")}
              </button>
            </form>

            <div className={styles.topbarMeta}>
              <span className={styles.topbarRoleText}>{renderRoleLabels(true)}</span>
              <span className={styles.topbarAvatar} title={userName ?? "Admin"}>
                {getInitials(userName)}
              </span>
            </div>
          </div>
        </header>
        {jumpError && (
          <div role="alert" className={styles.quickJumpError}>
            <div className={styles.quickJumpErrorInner}>
              {navTr("quickJumpNotFound")}
            </div>
          </div>
        )}
        <main key={accountKey} className={styles.content}>{children}</main>
      </div>
    </div>
  );
}

function AdminLogin({ locale }: { locale: string }) {
  const t = useUiCopy("adminOperations");
  const uiCopy = useUiCopy("ui");
  const authTr = useTranslations("authUi");
  const [userName, setUserName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await authApi.login(userName.trim(), password);
    } catch (err) {
      setError(errorMessage(err, t));
      setBusy(false);
    }
  };

  return (
    <div className={styles.gate}>
      <div className={cx(styles.card, styles.gateCard)}>
        <div className={styles.gateBrandRow}>
          <span className={cx(styles.logoWordmark, styles.logoWordmarkLight)}>
            Work<b>Go</b><i aria-hidden="true" />
          </span>
          <span className={styles.gateBadge}>Admin</span>
        </div>
        <div className={styles.gateIcon}>
          <ShieldCheck size={22} />
        </div>
        <h1 className={styles.pageTitle}>{uiCopy("c5d286720c7")}</h1>
        <p className={styles.pageSub}>{uiCopy("c138a0562e7")}</p>
        <form className={styles.form} onSubmit={submit} style={{ marginTop: 20 }}>
          <label className={styles.field}>
            {uiCopy("ca45ac9c0d0")}
            <input value={userName} onChange={(e) => setUserName(e.target.value)} autoComplete="username" required />
          </label>
          <label className={styles.field}>
            {uiCopy("c3803f86ee0")}
            <PasswordInput
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              showLabel={authTr("showPassword")}
              hideLabel={authTr("hidePassword")}
            />
          </label>
          {error && <p className={styles.stateError}>{error}</p>}
          <button type="submit" className={cx(styles.btn, styles.btnPrimary)} disabled={busy}>
            {busy && <Loader2 size={14} className={styles.spin} />} {" "}{uiCopy("c9a402bdfde")}
          </button>
          <Link href={`/${locale}`} className={styles.btn}>
            {uiCopy("cdd77edf71a")}
          </Link>
        </form>
      </div>
    </div>
  );
}

function Forbidden({ locale }: { locale: string }) {
  const uiCopy = useUiCopy("ui");

  return (
    <div className={styles.gate}>
      <div className={cx(styles.card, styles.gateCard)}>
        <div className={styles.gateIcon} style={{ background: "var(--danger-bg)", color: "var(--danger-hover)" }}>
          <ShieldX size={22} />
        </div>
        <h1 className={styles.pageTitle}>{uiCopy("c9c654df0d8")}</h1>
        <p className={styles.pageSub}>{uiCopy("cec76e5b228")}</p>
        <div className={styles.actions} style={{ marginTop: 20 }}>
          <Link href={`/${locale}`} className={styles.btn}>
            {uiCopy("cdd77edf71a")}
          </Link>
          <button type="button" className={cx(styles.btn, styles.btnPrimary)} onClick={() => authApi.logout()}>
            {uiCopy("c27c5a3915d")}
          </button>
        </div>
      </div>
    </div>
  );
}
