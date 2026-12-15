import {
  BadgeCheck,
  FileCheck2,
  FolderTree,
  LayoutDashboard,
  Users,
  Vault,
  type LucideIcon,
} from "lucide-react";

export type AdminNavItem = {
  /** Path under /[locale]/admin; "" is the dashboard. */
  path: string;
  icon: LucideIcon;
  /** Shown as a small tag; "soon" items have a placeholder page only. */
  badge?: "soon";
};

export type AdminNavGroup = { title: string; items: AdminNavItem[] };

// Sidebar menu. To add a feature: add an item here and create
// src/app/[locale]/admin/<path>/page.tsx.
export const ADMIN_NAV: AdminNavGroup[] = [
  {
    title: "overview",
    items: [{ path: "", icon: LayoutDashboard }],
  },
  {
    title: "provider",
    items: [
      { path: "providers", icon: BadgeCheck },
      { path: "verifications", icon: FileCheck2 },
      { path: "score-reviews", icon: FileCheck2 },
    ],
  },
  {
    title: "system",
    items: [
      { path: "users", icon: Users },
      { path: "categories", icon: FolderTree },
    ],
  },
  {
    title: "moderation",
    items: [
      { path: "jobs", icon: FileCheck2 },
      { path: "services", icon: FileCheck2 },
      { path: "order-support", icon: FileCheck2 },
      { path: "reviews", icon: FileCheck2 },
      { path: "reward-reviews", icon: FileCheck2 },
      { path: "reports", icon: FileCheck2 },
      { path: "disputes", icon: FileCheck2 },
    ],
  },
  {
    title: "finance",
    items: [
      { path: "escrow", icon: Vault },
      { path: "fees", icon: Vault },
      { path: "payouts", icon: Vault },
      { path: "sanctions", icon: Users },
      { path: "monitoring", icon: LayoutDashboard },
      { path: "audit", icon: FileCheck2 },
      { path: "reconciliation", icon: Vault },
    ],
  },
];

export const adminHref = (locale: string, path: string) =>
  path ? `/${locale}/admin/${path}` : `/${locale}/admin`;
