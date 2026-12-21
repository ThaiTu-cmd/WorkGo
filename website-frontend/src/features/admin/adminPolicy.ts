export type AdminRole = "ADMIN" | "SUPER_ADMIN";

const operationalGroups = [
  { label: "overview", sections: ["home"] },
  { label: "identity", sections: ["users", "providers", "score-reviews"] },
  { label: "marketplace", sections: ["services", "jobs", "reviews"] },
  { label: "operations", sections: ["monitoring", "order-support", "reports", "reputation", "support"] },
  { label: "finance", sections: ["escrow", "payouts", "reconciliation", "fees"] },
] as const;

const systemGroups = [
  { label: "overview", sections: ["home"] },
  { label: "access", sections: ["users"] },
  { label: "policies", sections: ["categories", "fee-policies"] },
  { label: "security", sections: ["support", "audit"] },
] as const;

type AdminGroup = (typeof operationalGroups)[number] | (typeof systemGroups)[number];
export type AdminSection = AdminGroup["sections"][number] | "broadcast";

const allSections: ReadonlySet<string> = new Set([
  ...operationalGroups.flatMap(({ sections }) => [...sections]),
  ...systemGroups.flatMap(({ sections }) => [...sections]),
  "broadcast",
]);

const superLabelOverrides: Readonly<Partial<Record<AdminSection, string>>> = {
  users: "superSections.users",
  support: "superSections.support",
};

export function adminPolicy(roles: readonly string[]) {
  const role: AdminRole | null = roles.includes("SUPER_ADMIN")
    ? "SUPER_ADMIN"
    : roles.includes("ADMIN")
      ? "ADMIN"
      : null;
  const groups: readonly AdminGroup[] =
    role === "SUPER_ADMIN" ? systemGroups : role === "ADMIN" ? operationalGroups : [];
  const sections: AdminSection[] = [
    ...groups.flatMap(({ sections: items }) => [...items]),
    ...(role === "SUPER_ADMIN" ? (["broadcast"] as const) : []),
  ];
  return { role, groups, sections, defaultSection: "home" as const };
}

export function isAdminSection(section: string): section is AdminSection {
  return allSections.has(section);
}

export function resolveAdminSection(policy: ReturnType<typeof adminPolicy>, section: string) {
  if (!isAdminSection(section)) return "unknown";
  return policy.sections.includes(section) ? "allowed" : "forbidden";
}

export function extractAdminSection(pathname: string): string {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length < 3 || segments[1] !== "admin") return "home";
  try {
    return decodeURIComponent(segments[2]);
  } catch {
    return "";
  }
}

export function sectionLabelKey(role: AdminRole, section: AdminSection): string {
  if (role === "SUPER_ADMIN") {
    return superLabelOverrides[section] ?? `sections.${section}`;
  }
  return `sections.${section}`;
}

export function groupLabelKeyForSection(role: AdminRole, section: AdminSection): string {
  if (section === "broadcast") return "groups.security";
  const groups = role === "SUPER_ADMIN" ? systemGroups : operationalGroups;
  const found = groups.find((group) => (group.sections as readonly string[]).includes(section));
  return found ? `groups.${found.label}` : "groups.overview";
}

export function adminHref(locale: string, section: AdminSection) {
  return `/${locale}/admin${section === "home" ? "" : `/${section}`}`;
}
