import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  adminPolicy,
  extractAdminSection,
  groupLabelKeyForSection,
  resolveAdminSection,
  sectionLabelKey,
} from "../src/features/admin/adminPolicy.ts";
import {
  USER_SEARCH_FIELDS,
  buildUserListParams,
  formatAdminInitials,
  normalizeAdminFilter,
  normalizeSearchText,
  shortCode,
  switchAdminLocalePath,
  toggleSearchColumn,
  validateDateRange,
} from "../src/features/admin/adminFilter.ts";

test("admin navigation and deep links use the same permissions", () => {
  const operations = adminPolicy(["CLIENT", "ADMIN"]);
  assert.equal(operations.role, "ADMIN");
  assert.ok(operations.sections.includes("order-support"));
  assert.equal(resolveAdminSection(operations, "order-support"), "allowed");
  for (const section of ["audit", "broadcast", "categories", "fee-policies"]) {
    assert.ok(!operations.sections.includes(section));
    assert.equal(resolveAdminSection(operations, section), "forbidden");
  }

  const system = adminPolicy(["ADMIN", "SUPER_ADMIN"]);
  assert.equal(system.role, "SUPER_ADMIN");
  assert.equal(resolveAdminSection(system, "broadcast"), "allowed");
  assert.equal(resolveAdminSection(system, "payouts"), "forbidden");
  assert.equal(resolveAdminSection(system, "missing"), "unknown");
  assert.equal(adminPolicy(["CLIENT", "PROVIDER"]).role, null);
});

test("section extraction, contextual labels, and locale helpers work cleanly", () => {
  assert.equal(extractAdminSection("/vi/admin"), "home");
  assert.equal(extractAdminSection("/en/admin/order-support"), "order-support");
  assert.equal(extractAdminSection("/vi/admin/audit"), "audit");
  assert.equal(sectionLabelKey("SUPER_ADMIN", "users"), "superSections.users");
  assert.equal(sectionLabelKey("SUPER_ADMIN", "support"), "superSections.support");
  assert.equal(sectionLabelKey("ADMIN", "users"), "sections.users");
  assert.equal(groupLabelKeyForSection("SUPER_ADMIN", "users"), "groups.access");
  assert.equal(groupLabelKeyForSection("ADMIN", "users"), "groups.identity");
  assert.equal(switchAdminLocalePath("/vi/admin/users", "en"), "/en/admin/users");
  assert.equal(switchAdminLocalePath("/en/admin", "vi"), "/vi/admin");
  assert.equal(formatAdminInitials("Nguyễn Minh Anh"), "MA");
  assert.equal(formatAdminInitials("   "), "WG");
  assert.equal(normalizeSearchText("Đỗ Tuấn Kiệt"), "do tuan kiet");
  assert.equal(shortCode("US", "a1b2c3d4-e5f6-7890-1234-567890abcdef"), "US-A1B2C3");
});

test("admin filters normalize query state, column selection, and date range", () => {
  const normalized = normalizeAdminFilter(
    {
      query: "  minh  ",
      fields: ["ACCOUNT", "INVALID", "ROLE", "ACCOUNT"],
      status: " ACTIVE ",
      from: "2026-12-01",
      to: "2026-12-21",
      page: -2,
      size: 250,
    },
    USER_SEARCH_FIELDS,
    10,
  );
  assert.deepEqual(normalized, {
    query: "minh",
    fields: ["ACCOUNT", "ROLE"],
    status: "ACTIVE",
    from: "2026-12-01",
    to: "2026-12-21",
    page: 0,
    size: 10,
  });

  // Unchecking all columns restores searching across all searchable columns.
  let cols = toggleSearchColumn([], "ACCOUNT");
  cols = toggleSearchColumn(cols, "ROLE");
  assert.deepEqual(cols, ["ACCOUNT", "ROLE"]);
  cols = toggleSearchColumn(cols, "ACCOUNT");
  cols = toggleSearchColumn(cols, "ROLE");
  assert.deepEqual(cols, []);

  assert.equal(validateDateRange("2026-12-10", "2026-12-09"), "dateError");
  assert.equal(validateDateRange("2026-12-10", "2026-12-10"), null);
  assert.equal(validateDateRange("", "2026-12-10"), null);

  assert.deepEqual(
    buildUserListParams({ query: " lan ", fields: [], status: "", from: "", to: "", page: 1, size: 10 }),
    { page: 1, size: 10, query: "lan", status: undefined, fields: undefined, from: undefined, to: undefined },
  );
  assert.deepEqual(
    buildUserListParams({ query: "lan", fields: ["ACCOUNT", "STATUS"], status: "DISABLE", from: "2026-12-01", to: "2026-12-20", page: 0, size: 20 }),
    { page: 0, size: 20, query: "lan", status: "DISABLE", fields: ["ACCOUNT", "STATUS"], from: "2026-12-01", to: "2026-12-20" },
  );
});

test("all audit list and export endpoints require the system role", () => {
  const files = [
    ["identity", "controller", "admin/AdminAuditLogController.java"],
    ["payment", "controller", "admin/AdminAuditLogController.java"],
    ["catalog", "controller", "admin/AdminAuditLogController.java"],
    ["order", "controller", "admin/AdminAuditLogController.java"],
    ["communication", "controller", "AdminAuditLogController.java"],
    ["trust", "controller", "TrustAdminController.java"],
    ["job", "controller", "JobAdminController.java"],
  ];
  for (const [service, pkg, file] of files) {
    const source = readFileSync(
      new URL(`../../${service}-service/src/main/java/com/workgo/${service}/${pkg}/${file}`, import.meta.url),
      "utf8",
    );
    assert.match(
      source,
      /@GetMapping(?:\("\/audit-logs"\))?\s+@PreAuthorize\("hasRole\('SUPER_ADMIN'\)"\)\s+[^\n]*(?:searchLogs|audit)\(/,
      `${service} audit list`,
    );
    assert.match(
      source,
      /@GetMapping\("(?:\/audit-logs)?\/export"\)\s+@PreAuthorize\("hasRole\('SUPER_ADMIN'\)"\)\s+[^\n]*(?:exportLogs|exportAudit)\(/,
      `${service} audit export`,
    );
  }
});

test("admin vi and en dictionaries stay key-symmetric", () => {
  const flatten = (obj, prefix = "") =>
    Object.entries(obj).flatMap(([key, value]) =>
      value && typeof value === "object" && !Array.isArray(value)
        ? flatten(value, `${prefix}${key}.`)
        : [`${prefix}${key}`],
    );
  const vi = JSON.parse(readFileSync(new URL("../src/dictionaries/vi.json", import.meta.url), "utf8"));
  const en = JSON.parse(readFileSync(new URL("../src/dictionaries/en.json", import.meta.url), "utf8"));
  assert.deepEqual(flatten(vi.admin).sort(), flatten(en.admin).sort());
});

test("every non-home admin section is routed in [section]/page.tsx", () => {
  const sections = new Set([
    ...adminPolicy(["ADMIN"]).sections,
    ...adminPolicy(["SUPER_ADMIN"]).sections,
  ]);
  sections.delete("home");
  const routeSource = readFileSync(
    new URL("../src/app/[locale]/(admin)/admin/[section]/page.tsx", import.meta.url),
    "utf8",
  );
  for (const section of sections) {
    assert.ok(routeSource.includes(`case "${section}":`), `Missing route case for ${section}`);
  }
  assert.ok(routeSource.includes("disputes: \"order-support\""));
  assert.ok(routeSource.includes("sanctions: \"reputation\""));
  assert.ok(routeSource.includes("appeals: \"reputation\""));
});
