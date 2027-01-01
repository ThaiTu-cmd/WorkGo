"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { Menu, Search, X, LogOut } from "lucide-react";
import type { CatalogFilterParams, PageKey } from "@/lib/routes";
import { useAuthToken } from "@/marketplace/hooks/useAuthToken";
import { useFocusTrap } from "@/marketplace/hooks/useFocusTrap";
import { useCatalogCategories } from "@/marketplace/hooks/useCatalogCategories";
import { hasRole } from "@/marketplace/utils/jwt";
import { authApi } from "@/marketplace/api/authApi";
import AccountMenu, { accountGroupsFor, openAccountItem } from "@/components/layout/AccountMenu";
import LanguageSwitcher from "@/components/common/LanguageSwitcher";
import NotificationBell from "@/components/common/NotificationBell";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { localizedPagePath } from "@/lib/routes";
import styles from "./SiteHeader.module.css";

type Navigate = (page: PageKey, params?: CatalogFilterParams) => void;

export interface SiteHeaderProps {
  activePage?: PageKey;
  onNavigate: Navigate;
  onOpenAuth: (mode: "login" | "register") => void;
  onLogout?: () => void;
}

interface AccountGroup {
  title: string;
  optional?: boolean;
  items: { key: string; label: string; href?: string }[];
}

interface RootCategory {
  id: string | number;
  slug: string;
  name: string;
}

/** Fiverr-style two-row header: brand · search · actions, then a category bar. */
export default function SiteHeader({ activePage = "home", onNavigate, onOpenAuth, onLogout }: SiteHeaderProps) {
  const t = useTranslations("header");
  const tMisc = useTranslations("misc");
  const locale = useLocale();
  const token = useAuthToken();
  const isLoggedIn = Boolean(token);
  const isProvider = hasRole(token, "PROVIDER");
  const { categories, status } = useCatalogCategories() as { categories: RootCategory[]; status: string };

  const [query, setQuery] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isHome = activePage === "home";
  // Whether the home hero search box is on screen (updated by an observer).
  const [heroInView, setHeroInView] = useState(true);
  const heroSearchVisible = isHome && heroInView;
  const drawerRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const catDrag = useRef({ startX: 0, startScroll: 0, dragging: false, moved: false });
  useFocusTrap(drawerRef, drawerOpen);

  // On the home page the big hero search is the main entry point; the header
  // search only appears once it scrolls out of view (Fiverr behaviour).
  useEffect(() => {
    const hero = isHome ? document.getElementById("hero-search") : null;
    if (!hero) return undefined;
    const headerHeight = document.querySelector("header")?.getBoundingClientRect().height ?? 0;
    const observer = new IntersectionObserver(([entry]) => setHeroInView(entry.isIntersecting), {
      rootMargin: `-${Math.round(headerHeight)}px 0px 0px 0px`,
    });
    observer.observe(hero);
    return () => observer.disconnect();
  }, [isHome]);

  // Drawer: Esc closes, page behind does not scroll, closes when the viewport
  // reaches the desktop breakpoint.
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawerOpen(false);
        toggleRef.current?.focus();
      }
    };
    const mq = window.matchMedia("(min-width: 900px)");
    const onMq = (e: MediaQueryListEvent) => e.matches && setDrawerOpen(false);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    mq.addEventListener("change", onMq);
    drawerRef.current?.querySelector<HTMLElement>("input, button, a")?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onMq);
    };
  }, [drawerOpen]);

  const go = (page: PageKey, params?: CatalogFilterParams) => {
    setDrawerOpen(false);
    onNavigate(page, params);
  };

  const submitSearch = (e: FormEvent) => {
    e.preventDefault();
    go("catalog", { query: query.trim() });
  };

  const auth = (mode: "login" | "register") => {
    setDrawerOpen(false);
    onOpenAuth(mode);
  };

  const logout = () => {
    setDrawerOpen(false);
    if (onLogout) onLogout();
    else authApi.logout();
  };

  const onCatPointerDown = (e: ReactPointerEvent<HTMLUListElement>) => {
    if (e.pointerType === "touch" || e.button !== 0) return;
    catDrag.current = { startX: e.clientX, startScroll: e.currentTarget.scrollLeft, dragging: true, moved: false };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* Con trỏ tổng hợp có thể không còn tồn tại. */
    }
  };

  const onCatPointerMove = (e: ReactPointerEvent<HTMLUListElement>) => {
    const d = catDrag.current;
    if (!d.dragging) return;
    const dx = e.clientX - d.startX;
    if (Math.abs(dx) > 6) {
      d.moved = true;
      e.currentTarget.dataset.dragging = "true";
    }
    if (d.moved) e.currentTarget.scrollLeft = d.startScroll - dx;
  };

  const endCatDrag = (e: ReactPointerEvent<HTMLUListElement>) => {
    catDrag.current.dragging = false;
    delete e.currentTarget.dataset.dragging;
  };

  const onCatClickCapture = (e: ReactMouseEvent<HTMLUListElement>) => {
    if (catDrag.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      catDrag.current.moved = false;
    }
  };

  const searchForm = (variant: "bar" | "drawer") => (
    <form
      role="search"
      onSubmit={submitSearch}
      className={clsx(styles.search, variant === "drawer" && styles.searchDrawer, variant === "bar" && heroSearchVisible && styles.searchHidden)}
      aria-hidden={variant === "bar" && heroSearchVisible ? true : undefined}
    >
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("searchPlaceholder")}
        aria-label={t("searchAria")}
        className={styles.searchInput}
        tabIndex={variant === "bar" && heroSearchVisible ? -1 : undefined}
      />
      <button type="submit" className={styles.searchButton} aria-label={t("searchAria")} tabIndex={variant === "bar" && heroSearchVisible ? -1 : undefined}>
        <Search size={18} />
      </button>
    </form>
  );

  const navLink = (page: PageKey, label: string, active = activePage === page) => (
    <a
      href={localizedPagePath(locale, page)}
      className={clsx(styles.navLink, active && styles.navLinkActive)}
      aria-current={active ? "page" : undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        go(page);
      }}
    >
      {label}
    </a>
  );

  return (
    <header className={styles.header}>
      <div className={clsx("wg-container", styles.top)}>
        <button
          ref={toggleRef}
          type="button"
          className={styles.menuToggle}
          aria-label={t("openMenu")}
          aria-expanded={drawerOpen}
          aria-controls="site-drawer"
          onClick={() => setDrawerOpen(true)}
        >
          <Menu size={24} />
        </button>

        <a
          href={`/${locale}`}
          className={styles.logo}
          aria-label={t("logoAlt")}
          onClick={(e) => {
            e.preventDefault();
            go("home");
          }}
        >
          {/* Brand name: not translated. */}
          Work<span className={styles.logoAccent}>Go</span>
          <span className={styles.logoDot} aria-hidden="true" />
        </a>

        <div className={styles.searchSlot}>{searchForm("bar")}</div>

        <nav className={styles.actions} aria-label={t("mainNavAria")}>
          <div className={styles.desktopOnly}>
            {navLink("job-list", t("navJobs"), ["job-list", "job-detail"].includes(activePage))}
            {isLoggedIn && navLink("orders", t("navOrders"))}
            {isProvider
              ? navLink("my-services", t("navSelling"))
              : navLink("provider-onboarding", t("becomeProvider"))}
            <LanguageSwitcher variant="pill" className={styles.lang} />
          </div>

          {isLoggedIn ? (
            <div className={styles.account}>
              <NotificationBell />
              <AccountMenu onNavigate={onNavigate} activePage={activePage} onLogout={onLogout} />
            </div>
          ) : (
            <div className={styles.account}>
              <button type="button" className={clsx(styles.navLink, styles.signIn)} onClick={() => auth("login")}>
                {t("signIn")}
              </button>
              <Button variant="secondary" size="sm" className={styles.join} onClick={() => auth("register")}>
                {t("join")}
              </Button>
            </div>
          )}
        </nav>
      </div>

      <nav className={styles.cats} aria-label={t("categoriesAria")}>
        <ul
          className={clsx("wg-container", styles.catList)}
          onPointerDown={onCatPointerDown}
          onPointerMove={onCatPointerMove}
          onPointerUp={endCatDrag}
          onPointerCancel={endCatDrag}
          onClickCapture={onCatClickCapture}
        >
          {status === "loading" &&
            Array.from({ length: 7 }, (_, i) => (
              <li key={i} className={styles.catSkeleton}>
                <Skeleton width={84 + (i % 3) * 24} height={12} />
              </li>
            ))}
          {status !== "loading" && (
            <li>
              <button type="button" className={styles.catLink} onClick={() => go("catalog")}>
                {t("allServices")}
              </button>
            </li>
          )}
          {categories.map((cat) => (
            <li key={cat.id ?? cat.slug}>
              <button type="button" className={styles.catLink} onClick={() => go("catalog", { category: cat.slug })}>
                {cat.name}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {drawerOpen && (
        <div className={styles.drawerLayer}>
          <button type="button" className={styles.backdrop} aria-label={t("closeMenu")} tabIndex={-1} onClick={() => setDrawerOpen(false)} />
          <div id="site-drawer" ref={drawerRef} className={styles.drawer} role="dialog" aria-modal="true" aria-label={t("mainNavAria")}>
            <div className={styles.drawerHead}>
              <span className={styles.logo}>
                Work<span className={styles.logoAccent}>Go</span>
              </span>
              <button type="button" className={styles.drawerClose} aria-label={t("closeMenu")} onClick={() => setDrawerOpen(false)}>
                <X size={22} />
              </button>
            </div>

            {searchForm("drawer")}

            {!isLoggedIn && (
              <div className={styles.drawerAuth}>
                <Button fullWidth onClick={() => auth("register")}>{t("join")}</Button>
                <Button fullWidth variant="secondary" onClick={() => auth("login")}>{t("signIn")}</Button>
              </div>
            )}

            <div className={styles.drawerGroup}>
              <button type="button" className={styles.drawerLink} onClick={() => go("home")}>{t("home")}</button>
              <button type="button" className={styles.drawerLink} onClick={() => go("catalog")}>{t("allServices")}</button>
              <button type="button" className={styles.drawerLink} onClick={() => go("job-list")}>{t("navJobs")}</button>
              {isLoggedIn && <button type="button" className={styles.drawerLink} onClick={() => go("orders")}>{t("navOrders")}</button>}
              {isProvider ? (
                <button type="button" className={styles.drawerLink} onClick={() => go("my-services")}>{t("navSelling")}</button>
              ) : (
                <button type="button" className={styles.drawerLink} onClick={() => go("provider-onboarding")}>{t("becomeProvider")}</button>
              )}
            </div>

            {categories.length > 0 && (
              <div className={styles.drawerGroup}>
                <p className={styles.drawerGroupTitle}>{t("categoriesAria")}</p>
                {categories.map((cat) => (
                  <button key={cat.id ?? cat.slug} type="button" className={styles.drawerLink} onClick={() => go("catalog", { category: cat.slug })}>
                    {cat.name}
                  </button>
                ))}
              </div>
            )}

            {isLoggedIn &&
              (accountGroupsFor(token, tMisc) as AccountGroup[])
                .filter((group) => !group.optional)
                .map((group) => (
                  <div key={group.title} className={styles.drawerGroup}>
                    <p className={styles.drawerGroupTitle}>{group.title}</p>
                    {group.items
                      .filter((item) => item.key !== "orders")
                      .map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          className={styles.drawerLink}
                          aria-current={item.key === activePage ? "page" : undefined}
                          onClick={() => {
                            setDrawerOpen(false);
                            openAccountItem(item, onNavigate);
                          }}
                        >
                          {item.label}
                        </button>
                      ))}
                  </div>
                ))}

            <div className={styles.drawerFoot}>
              <LanguageSwitcher variant="pill" />
              {isLoggedIn && (
                <Button variant="ghost" leftIcon={<LogOut size={16} />} onClick={logout}>
                  {t("logout")}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
