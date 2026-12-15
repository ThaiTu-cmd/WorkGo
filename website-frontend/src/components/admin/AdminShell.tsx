"use client";

import { useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations , useTranslations as useUiCopy } from "next-intl";
import { useParams, usePathname } from "next/navigation";
import { Home, Loader2, LogOut, Menu, ShieldCheck, ShieldX, X } from "lucide-react";
import { authApi, decodeToken, useAuthToken } from "@/components/shell/backend";
import { canAccessAdminPath } from "./adminPolicy";
import { ADMIN_NAV, adminHref } from "./adminNav";
import { cx, errorMessage } from "./ui";
import ThemeToggle from "@/components/common/ThemeToggle";
import PasswordInput from "@/components/pages/auth/PasswordInput";
import styles from "./admin.module.css";

const noopSubscribe = () => () => {};

export default function AdminShell({ children }: { children: ReactNode }) {
  const uiCopy = useUiCopy('ui');

  const navTr=useTranslations("adminNav");
  const token = useAuthToken() as string | null;
  // useAuthToken starts null until it reads localStorage after mount, so wait
  // for the client before deciding between login / forbidden / admin.
  const ready = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [menuOpen, setMenuOpen] = useState(false);
  const params = useParams<{ locale: string }>();
  const locale = params?.locale ?? "vi";
  const pathname = usePathname();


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

  const userName = decodeToken(token)?.sub as string | undefined;
  const home = adminHref(locale, "");

  return (
    <div className={styles.root}>
      <aside className={cx(styles.sidebar, menuOpen && styles.sidebarOpen)} aria-label={uiCopy('c68961f04eb')}>
        <div className={styles.brand}>
          <span className={styles.brandMark}>{uiCopy('cfcb5f40df9')}</span>
          <span>
            WorkGo
            <span className={styles.brandSub}>Admin</span>
          </span>
        </div>

        <nav className={styles.nav}>
          {ADMIN_NAV.map((group) => ({ ...group, items: group.items.filter(item => canAccessAdminPath(token, item.path)) })).filter(group => group.items.length).map((group) => (
            <div key={group.title}>
              <p className={styles.navGroupTitle}>{navTr(`groups.${group.title}`)}</p>
              {group.items.map((item) => {
                const href = adminHref(locale, item.path);
                const active = item.path
                  ? pathname === href || pathname.startsWith(`${href}/`)
                  : pathname === home;
                return (
                  <Link
                    key={item.path}
                    href={href}
                    className={cx(styles.navItem, active && styles.navItemActive)}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMenuOpen(false)}
                  >
                    <item.icon size={18} aria-hidden="true" />
                    {navTr(`items.${item.path || "dashboard"}`)}
                    {item.badge === "soon" && <span className={styles.navBadge}>{uiCopy('cdceadb06b6')}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className={styles.sidebarFooter}>
          {userName && (
            <p className={styles.who}>
              {uiCopy('c5c0f042e22')}{" "}<strong>{userName}</strong>
            </p>
          )}
          <div className={styles.sidebarThemeRow}>
            <ThemeToggle showLabel className={styles.sidebarThemeBtn} />
          </div>
          <Link href={`/${locale}`} className={styles.navItem}>
            <Home size={18} aria-hidden="true" /> {" "}{uiCopy('cdd77edf71a')}</Link>
          <button type="button" className={cx(styles.navItem, styles.navButton)} onClick={() => authApi.logout()}>
            <LogOut size={18} aria-hidden="true" /> {" "}{uiCopy('cc9e0facd69')}</button>
        </div>
      </aside>

      {menuOpen && <div className={styles.backdrop} onClick={() => setMenuOpen(false)} />}

      <div className={styles.main}>
        <div className={styles.topbar}>
          <button
            type="button"
            className={styles.btn}
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? uiCopy('c704367c136') : uiCopy('cfa9e595c62')}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          <span className={styles.topbarTitle}>{uiCopy('ccc66b98f91')}</span>
          <ThemeToggle className={styles.topbarThemeBtn} />
        </div>
        <main key={token} className={styles.content}>{children}</main>
      </div>
    </div>
  );
}

function AdminLogin({ locale }: { locale: string }) {
  const t = useUiCopy('adminOperations');

  const uiCopy = useUiCopy('ui');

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
        <div className={styles.gateIcon}>
          <ShieldCheck size={24} />
        </div>
        <h1 className={styles.pageTitle}>{uiCopy('c5d286720c7')}</h1>
        <p className={styles.pageSub}>{uiCopy('c138a0562e7')}</p>
        <form className={styles.form} onSubmit={submit} style={{ marginTop: 20 }}>
          <label className={styles.field}>
            {uiCopy('ca45ac9c0d0')}<input value={userName} onChange={(e) => setUserName(e.target.value)} autoComplete="username" required />
          </label>
          <label className={styles.field}>
            {uiCopy('c3803f86ee0')}<PasswordInput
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
            {busy && <Loader2 size={14} className={styles.spin} />} {" "}{uiCopy('c9a402bdfde')}</button>
          <Link href={`/${locale}`} className={styles.btn}>
            {uiCopy('cdd77edf71a')}</Link>
        </form>
      </div>
    </div>
  );
}

function Forbidden({ locale }: { locale: string }) {
  const uiCopy = useUiCopy('ui');

  return (
    <div className={styles.gate}>
      <div className={cx(styles.card, styles.gateCard)}>
        <div className={styles.gateIcon} style={{ background: "var(--danger-bg)", color: "var(--danger)" }}>
          <ShieldX size={24} />
        </div>
        <h1 className={styles.pageTitle}>{uiCopy('c9c654df0d8')}</h1>
        <p className={styles.pageSub}>{uiCopy('cec76e5b228')}</p>
        <div className={styles.actions} style={{ marginTop: 20 }}>
          <Link href={`/${locale}`} className={styles.btn}>
            {uiCopy('cdd77edf71a')}</Link>
          <button type="button" className={cx(styles.btn, styles.btnPrimary)} onClick={() => authApi.logout()}>
            {uiCopy('c27c5a3915d')}</button>
        </div>
      </div>
    </div>
  );
}
