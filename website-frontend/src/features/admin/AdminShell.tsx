"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { classifyApiError } from "@/lib/api/errors";
import { authApi } from "@/marketplace/api/authApi";
import { getSessionGeneration } from "@/marketplace/api/axiosClient";
import { hasRole } from "@/marketplace/utils/jwt";
import { AdminHeader } from "./AdminHeader";
import { AdminSidebar, type SidebarBadge } from "./AdminSidebar";
import {
  adminHref,
  adminPolicy,
  extractAdminSection,
  resolveAdminSection,
  type AdminRole,
  type AdminSection,
} from "./adminPolicy";
import { useAdminStats } from "./useAdminStats";
import styles from "./AdminShell.module.css";

const THEME_KEY = "workgo.adminTheme";
const THEME_EVENT = "workgo-admin-theme";

const subscribeTheme = (callback: () => void) => {
  window.addEventListener(THEME_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(THEME_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
};

let themeFallback = false;

function getDarkTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === "dark";
  } catch {
    return themeFallback;
  }
}

function toggleTheme(dark: boolean) {
  themeFallback = !dark;
  try {
    localStorage.setItem(THEME_KEY, dark ? "light" : "dark");
  } catch {
    // storage unavailable
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

type AdminProfile = {
  userId: string;
  userName: string;
  firstName?: string;
  lastName?: string;
  roles: { roleName: string }[];
};

export type AdminContextValue = {
  role: AdminRole;
  roles: AdminRole[];
  isSuperAdmin: boolean;
  actorId: string;
  sessionKey: string;
  dark: boolean;
};

const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin(): AdminContextValue {
  const value = useContext(AdminContext);
  if (!value) throw new Error("Admin context is required");
  return value;
}

export default function AdminShell({ children }: { children: ReactNode }) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const session = useSession();
  const dark = useSyncExternalStore(subscribeTheme, getDarkTheme, () => false);
  const [compact, setCompact] = useState(false);
  const [mobileMenuFor, setMobileMenuFor] = useState<string | null>(null);
  const mobileOpen = mobileMenuFor === pathname;

  useEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute("data-admin-theme");
    root.setAttribute("data-admin-theme", dark ? "dark" : "light");
    return () => {
      if (previous === null) root.removeAttribute("data-admin-theme");
      else root.setAttribute("data-admin-theme", previous);
    };
  }, [dark]);

  const tokenRoles = (["ADMIN", "SUPER_ADMIN"] as const).filter((role) =>
    hasRole(session.token, role),
  );
  const sessionKey = session.ready && session.signedIn ? getSessionGeneration() : "";

  const profile = useQuery({
    queryKey: ["admin", sessionKey, "profile"],
    enabled: session.ready && tokenRoles.length > 0,
    queryFn: async () => (await authApi.getMyInfo())?.result as AdminProfile,
  });

  const verifiedRoles = tokenRoles.filter((role) =>
    profile.data?.roles?.some((item) => item.roleName === role),
  );
  const policy = adminPolicy(verifiedRoles);
  const section = extractAdminSection(pathname);
  const access = resolveAdminSection(policy, section);
  const shopHref = localizedPagePath(locale, "catalog");
  const signInHref = `${localizedPagePath(locale, "login")}?next=${encodeURIComponent(pathname)}`;

  const stats = useAdminStats(policy.role, sessionKey);

  const sidebarBadges = useMemo<Partial<Record<AdminSection, SidebarBadge>>>(() => {
    if (policy.role !== "ADMIN" || !stats.data) return {};
    const providersCount =
      stats.data.identity.pendingProviderPeople ?? stats.data.identity.pendingProviders ?? 0;
    const disputesCount =
      (stats.data.trust.openDisputes ?? 0) + (stats.data.trust.underReviewDisputes ?? 0);
    const payoutsCount = stats.data.payment.requestedPayoutCount ?? 0;
    return {
      providers: {
        count: providersCount,
        label: providersCount ? t("pendingPeople", { count: providersCount }) : undefined,
      },
      "order-support": { count: disputesCount },
      payouts: { count: payoutsCount },
    };
  }, [policy.role, stats.data, t]);

  const closeMobileMenu = useCallback(() => {
    setMobileMenuFor(null);
    window.requestAnimationFrame(() => {
      document.getElementById("admin-nav-toggle")?.focus();
    });
  }, []);

  if (!session.ready || (tokenRoles.length > 0 && profile.isPending)) {
    return (
      <div className={styles.gate}>
        <LoadingState />
      </div>
    );
  }

  if (!session.signedIn || !tokenRoles.length || !policy.role || !profile.data) {
    if (
      profile.isError &&
      !["forbidden", "unauthorized"].includes(classifyApiError(profile.error).kind)
    ) {
      return (
        <div className={styles.gate}>
          <ErrorState onRetry={() => void profile.refetch()} />
        </div>
      );
    }
    return (
      <div className={styles.gate}>
        <EmptyState
          icon={<Lock size={22} />}
          title={t(session.signedIn ? "deniedTitle" : "loginTitle")}
          description={t(session.signedIn ? "deniedDescription" : "loginDescription")}
          action={
            <Button asChild variant="dark">
              <Link href={session.signedIn ? shopHref : signInHref}>
                {t(session.signedIn ? "backToShop" : "signIn")}
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  const actor = profile.data;
  const name = [actor.lastName, actor.firstName].filter(Boolean).join(" ") || actor.userName;
  const contextValue: AdminContextValue = {
    role: policy.role,
    roles: [...verifiedRoles],
    isSuperAdmin: policy.role === "SUPER_ADMIN",
    actorId: actor.userId,
    sessionKey,
    dark,
  };

  return (
    <AdminContext.Provider value={contextValue}>
      <div className={[styles.shell, compact && styles.compact].filter(Boolean).join(" ")}>
        <AdminSidebar
          locale={locale}
          role={policy.role}
          section={section}
          groups={policy.groups}
          badges={sidebarBadges}
          dark={dark}
          compact={compact}
          mobileOpen={mobileOpen}
          onToggleTheme={() => toggleTheme(dark)}
          onClose={closeMobileMenu}
        />
        <div className={styles.workspace}>
          <AdminHeader
            name={name}
            role={policy.role}
            locale={locale}
            pathname={pathname}
            compact={compact}
            mobileOpen={mobileOpen}
            onToggleNavigation={() => {
              if (window.matchMedia("(max-width: 960px)").matches) {
                setMobileMenuFor(mobileOpen ? null : pathname);
              } else {
                setCompact((value) => !value);
              }
            }}
            onLogout={() => {
              void authApi.logout();
              router.replace(localizedPagePath(locale, "login"));
            }}
          />
          <main id="admin-main" className={styles.main}>
            {access === "forbidden" ? (
              <EmptyState
                icon={<Lock size={22} />}
                title={t("deniedTitle")}
                description={t("deniedDescription")}
                action={
                  <Button asChild variant="dark">
                    <Link href={adminHref(locale, policy.defaultSection)}>
                      {t("sections.home")}
                    </Link>
                  </Button>
                }
              />
            ) : (
              children
            )}
          </main>
        </div>
      </div>
    </AdminContext.Provider>
  );
}
