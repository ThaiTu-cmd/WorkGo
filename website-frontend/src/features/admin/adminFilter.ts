export type AdminFilterState = {
  query: string;
  fields: string[];
  status: string;
  from: string;
  to: string;
  page: number;
  size: number;
};

export function normalizeAdminFilter(
  input: Partial<AdminFilterState>,
  allowedFields: readonly string[],
  defaultSize = 10,
): AdminFilterState {
  const allowed = new Set(allowedFields);
  const query = typeof input.query === "string" ? input.query.trim() : "";
  const seen = new Set<string>();
  const fields: string[] = [];
  if (Array.isArray(input.fields)) {
    for (const field of input.fields) {
      if (allowed.has(field) && !seen.has(field)) {
        seen.add(field);
        fields.push(field);
      }
    }
  }
  const status = typeof input.status === "string" ? input.status.trim() : "";
  const from = typeof input.from === "string" ? input.from.trim() : "";
  const to = typeof input.to === "string" ? input.to.trim() : "";
  const rawPage = Number(input.page);
  const rawSize = Number(input.size);
  const page = Number.isInteger(rawPage) && rawPage >= 0 ? rawPage : 0;
  const size = Number.isInteger(rawSize) && rawSize >= 1 && rawSize <= 100 ? rawSize : defaultSize;
  return { query, fields, status, from, to, page, size };
}

/**
 * Toggle a search column inside the "Columns" picker.
 * Unchecking the last selected column restores searching across all searchable columns.
 */
export function toggleSearchColumn(current: readonly string[], column: string): string[] {
  if (current.includes(column)) {
    return current.filter((item) => item !== column);
  }
  return [...current, column];
}

export function validateDateRange(from: string, to: string): "dateError" | null {
  if (from && to && to < from) return "dateError";
  return null;
}

export const USER_SEARCH_FIELDS = ["ACCOUNT", "ROLE", "STATUS", "DATE"] as const;

export function buildUserListParams(filter: Partial<AdminFilterState>) {
  const normalized = normalizeAdminFilter(filter, USER_SEARCH_FIELDS, 10);
  return {
    page: normalized.page,
    size: normalized.size,
    query: normalized.query,
    status: normalized.status || undefined,
    fields: normalized.fields.length > 0 ? normalized.fields : undefined,
    from: normalized.from || undefined,
    to: normalized.to || undefined,
  };
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\u0111/g, "d");
}

export function formatAdminInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "WG";
  return parts
    .slice(-2)
    .map((word) => word[0] ?? "")
    .join("")
    .toUpperCase();
}

export function switchAdminLocalePath(pathname: string, targetLocale: string): string {
  if (/^\/(vi|en)(?=\/|$)/.test(pathname)) {
    return pathname.replace(/^\/[^/]+/, `/${targetLocale}`);
  }
  return `/${targetLocale}${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
}

export function shortCode(prefix: string, id: string | null | undefined): string {
  const clean = String(id ?? "").replaceAll("-", "").slice(0, 6).toUpperCase();
  return clean ? `${prefix}-${clean}` : prefix;
}
