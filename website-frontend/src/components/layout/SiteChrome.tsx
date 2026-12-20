"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import SiteHeader from "@/components/layout/SiteHeader";
import SiteFooter from "@/components/layout/SiteFooter";
import ScrollEnhancements from "@/components/common/ScrollEnhancements";
import AuthModal from "@/marketplace/components/common/AuthModal/AuthModal";
import { useToast } from "@/components/ui/Toast";
import { authApi } from "@/marketplace/api/authApi";
import { getAccessToken, NOT_PROVIDER_MESSAGE } from "@/marketplace/api/axiosClient";
import { hasRole } from "@/marketplace/utils/jwt";
import type { CatalogFilterParams, PageKey } from "@/components/shell/MarketplaceShell";
import { checkRouteAccess, localizedPagePath, matchPath, normalizePage, stripLocale, type RouteParams } from "@/lib/routes";
import { SiteNavProvider, markHomeIntent, type AuthMode, type SiteNav } from "./SiteNav";
// Trong luc chuyen doi: modal dang nhap, menu tai khoan... van dung token cu khai bao trong scope cua shell.
import shellStyles from "@/components/shell/MarketplaceShell.module.css";
import styles from "./SiteChrome.module.css";

/** Khung chung cho cac trang co route rieng: header, footer, modal dang nhap, dieu huong bang router cua Next. */
export default function SiteChrome({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const locale = useLocale();
  const toast = useToast();
  const uiCopy = useTranslations("ui");
  const [auth, setAuth] = useState<{ mode: AuthMode; next?: string } | null>(null);

  const activePage = (matchPath(stripLocale(pathname))?.page ?? "home") as PageKey;

  const navigate = useCallback((rawPage: string, rawParams: RouteParams = {}) => {
    const { page, params } = normalizePage(rawPage, rawParams);
    const token = getAccessToken();
    const url = localizedPagePath(locale, page, params);
    const verdict = checkRouteAccess(page, params, { signedIn: !!token, isProvider: hasRole(token, "PROVIDER") });
    if (!verdict.allow) {
      if (verdict.reason === "login") {
        toast.show({
          tone: "info",
          message: page === "messages" ? uiCopy("c95a55948f6") : page === "finance" ? uiCopy("ce73fc3737a") : uiCopy("c7033d4ec16"),
        });
        setAuth({ mode: "login", next: url });
      } else if (verdict.reason === "provider") {
        toast.show({ tone: "warning", message: NOT_PROVIDER_MESSAGE() });
        router.push(localizedPagePath(locale, "provider-onboarding"));
      } else {
        router.push(localizedPagePath(locale, "catalog"));
      }
      return;
    }
    if (page === "home" && token) markHomeIntent();
    router.push(url);
  }, [locale, router, toast, uiCopy]);

  const openAuth = useCallback((mode: AuthMode, next?: string) => setAuth({ mode, next }), []);
  const nav = useMemo<SiteNav>(() => ({ navigate, openAuth }), [navigate, openAuth]);

  const logout = useCallback(() => {
    markHomeIntent();
    router.push(`/${locale}`);
    toast.show({ tone: "success", message: uiCopy("loggedOut") });
    void authApi.logout();
  }, [locale, router, toast, uiCopy]);

  const onHeaderNavigate = (page: PageKey, params?: CatalogFilterParams) => navigate(page, params as RouteParams);

  return (
    <SiteNavProvider value={nav}>
      <div className={clsx(shellStyles.appRoot, shellStyles.marketplaceScope, styles.root)}>
        <ScrollEnhancements />
        <SiteHeader activePage={activePage} onNavigate={onHeaderNavigate} onLogout={logout} onOpenAuth={(mode) => openAuth(mode)} />
        <main className={styles.main} id="main-content">{children}</main>
        <SiteFooter onNavigate={onHeaderNavigate} />
        {auth && (
          <AuthModal
            initialMode={auth.mode}
            onClose={() => setAuth(null)}
            onLoginSuccess={() => {
              const next = auth.next;
              setAuth(null);
              if (next) router.push(next);
            }}
          />
        )}
      </div>
    </SiteNavProvider>
  );
}
