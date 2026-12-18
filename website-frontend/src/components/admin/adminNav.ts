import {
  Activity,
  Award,
  BadgeCheck,
  Banknote,
  Briefcase,
  Flag,
  FolderTree,
  GitCompareArrows,
  LayoutDashboard,
  LifeBuoy,
  Package,
  Percent,
  Scale,
  ScrollText,
  ShieldAlert,
  ShieldQuestion,
  Star,
  Users,
  Vault,
  type LucideIcon,
} from "lucide-react";
import { canAccessAdminPath } from "./adminPolicy.js";

export type AdminNavItem = {
  /** Path under /[locale]/admin; "" is the dashboard. */
  path: string;
  icon: LucideIcon;
  /** Shown as a small tag; "soon" items have a placeholder page only. */
  badge?: "soon";
};

export type AdminNavGroup = { title: string; items: AdminNavItem[] };

export type QuickJumpTarget = "order" | "dispute" | "user" | "escrow";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SECTION_ALIASES: Record<string, string> = {
  dashboard: "",
  overview: "",
  user: "users",
  users: "users",
  provider: "providers",
  providers: "providers",
  verification: "verifications",
  verifications: "verifications",
  sanction: "sanctions",
  sanctions: "sanctions",
  "score-review": "score-reviews",
  "score-reviews": "score-reviews",
  category: "categories",
  categories: "categories",
  service: "services",
  services: "services",
  job: "jobs",
  jobs: "jobs",
  review: "reviews",
  reviews: "reviews",
  order: "monitoring",
  orders: "monitoring",
  monitoring: "monitoring",
  "order-support": "order-support",
  dispute: "disputes",
  disputes: "disputes",
  report: "reports",
  reports: "reports",
  "reward-review": "reward-reviews",
  "reward-reviews": "reward-reviews",
  escrow: "escrow",
  escrows: "escrow",
  payout: "payouts",
  payouts: "payouts",
  reconciliation: "reconciliation",
  fee: "fees",
  fees: "fees",
  audit: "audit",
  support: "support",
};

// Sidebar menu organized into 6 operational pillars.
// Backward-compatible routes ("verifications", "score-reviews") stay accessible
// in adminPolicy.js and app routes even when omitted from the top-level sidebar.
export const ADMIN_NAV: AdminNavGroup[] = [
  {
    title: "overview",
    items: [{ path: "", icon: LayoutDashboard }],
  },
  {
    title: "identity",
    items: [
      { path: "users", icon: Users },
      { path: "providers", icon: BadgeCheck },
      { path: "sanctions", icon: ShieldAlert },
    ],
  },
  {
    title: "marketplace",
    items: [
      { path: "categories", icon: FolderTree },
      { path: "services", icon: Package },
      { path: "jobs", icon: Briefcase },
      { path: "reviews", icon: Star },
    ],
  },
  {
    title: "operations",
    items: [
      { path: "monitoring", icon: Activity },
      { path: "order-support", icon: LifeBuoy },
      { path: "disputes", icon: Scale },
      { path: "reports", icon: Flag },
      { path: "reward-reviews", icon: Award },
    ],
  },
  {
    title: "finance",
    items: [
      { path: "escrow", icon: Vault },
      { path: "payouts", icon: Banknote },
      { path: "reconciliation", icon: GitCompareArrows },
      { path: "fees", icon: Percent },
    ],
  },
  {
    title: "governance",
    items: [
      { path: "audit", icon: ScrollText },
      { path: "support", icon: ShieldQuestion },
    ],
  },
];

export const adminHref = (locale: string, path: string) =>
  path ? `/${locale}/admin/${path}` : `/${locale}/admin`;

export function resolveQuickJump(
  locale: string,
  rawQuery: string,
  target: QuickJumpTarget,
  token: string | null,
): string | null {
  const input = rawQuery.trim();
  if (!input) return null;

  if (input.startsWith("@")) {
    const handle = input.slice(1).trim();
    if (!handle || /\s/.test(handle)) return null;
    return canAccessAdminPath(token, "users")
      ? `${adminHref(locale, "users")}?query=${encodeURIComponent(handle)}`
      : null;
  }

  const prefixed = input.match(/^(order|dispute|user|escrow)\s*:\s*(.+)$/i);
  const resolvedTarget = (prefixed ? prefixed[1].toLowerCase() : target) as QuickJumpTarget;
  const candidate = (prefixed ? prefixed[2] : input).trim();

  if (prefixed && resolvedTarget === "user") {
    if (!candidate) return null;
    return canAccessAdminPath(token, "users")
      ? `${adminHref(locale, "users")}?query=${encodeURIComponent(candidate)}`
      : null;
  }

  if (prefixed && !UUID_RE.test(candidate)) {
    // Non-UUID order/dispute/escrow codes are rejected because backend lookups require UUIDs.
    return null;
  }

  if (UUID_RE.test(candidate)) {
    const id = candidate.toLowerCase();
    const routes: Record<QuickJumpTarget, { section: string; href: string }> = {
      order: { section: "monitoring", href: `${adminHref(locale, "monitoring")}?orderId=${encodeURIComponent(id)}` },
      dispute: { section: "disputes", href: `${adminHref(locale, "disputes")}?id=${encodeURIComponent(id)}` },
      user: { section: "users", href: `${adminHref(locale, "users")}?query=${encodeURIComponent(id)}` },
      escrow: { section: "escrow", href: `${adminHref(locale, "escrow")}?orderId=${encodeURIComponent(id)}` },
    };
    const match = routes[resolvedTarget];
    return match && canAccessAdminPath(token, match.section) ? match.href : null;
  }

  const normalized = input.toLowerCase().replace(/^\/+/, "");
  const section = SECTION_ALIASES[normalized];
  if (section === undefined) return null;
  return canAccessAdminPath(token, section) ? adminHref(locale, section) : null;
}
