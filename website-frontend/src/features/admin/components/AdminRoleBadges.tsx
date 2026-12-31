"use client";

import { useTranslations } from "next-intl";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import shared from "./AdminShared.module.css";

const ROLE_TONE: Record<string, BadgeTone> = {
  CLIENT: "neutral",
  PROVIDER: "brand",
  ADMIN: "info",
  SUPER_ADMIN: "dark",
};

const ROLE_ORDER: Record<string, number> = {
  CLIENT: 0,
  PROVIDER: 1,
  ADMIN: 2,
  SUPER_ADMIN: 3,
};

const KNOWN_ROLES = new Set(["CLIENT", "PROVIDER", "ADMIN", "SUPER_ADMIN"]);

type RoleInput = string | { roleName: string };

type Props = {
  roles?: readonly RoleInput[] | null;
  align?: "start" | "end";
  size?: "sm" | "md";
  emptyLabel?: string;
};

export function AdminRoleBadges({ roles, align = "start", size = "md", emptyLabel }: Props) {
  const t = useTranslations("admin");
  const normalized = Array.from(
    new Set(
      (roles ?? [])
        .map((item) => (typeof item === "string" ? item : item?.roleName))
        .filter((name): name is string => Boolean(name))
        .map((name) => name.toUpperCase()),
    ),
  ).sort((a, b) => (ROLE_ORDER[a] ?? 99) - (ROLE_ORDER[b] ?? 99) || a.localeCompare(b));

  if (normalized.length === 0) {
    return <span>{emptyLabel ?? t("users.missing")}</span>;
  }

  return (
    <span className={align === "end" ? shared.badgeListEnd : shared.badgeList}>
      {normalized.map((roleName) => (
        <Badge key={roleName} tone={ROLE_TONE[roleName] ?? "neutral"} size={size}>
          {KNOWN_ROLES.has(roleName) ? t(`roles.${roleName}` as "roles.CLIENT") : roleName}
        </Badge>
      ))}
    </span>
  );
}
