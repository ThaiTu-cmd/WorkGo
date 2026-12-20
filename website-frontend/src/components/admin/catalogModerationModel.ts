export type CategoryRecord = {
  categoryId: string;
  name: string;
  slug?: string;
  description?: string;
  parent?: string | null;
  isActive?: boolean;
  sortOrder?: number;
  createdAt?: string;
  updatedAt?: string;
  children?: Array<{
    categoryId: string;
    name: string;
    slug?: string;
    isActive?: boolean;
    sortOrder?: number;
  }>;
};

export type CategoryTreeNode = CategoryRecord & {
  depth: number;
  childrenNodes: CategoryTreeNode[];
  directChildCount: number;
  descendantCount: number;
};

export type CategoryFormState = {
  name: string;
  slug: string;
  description: string;
  parent: string;
  isActive: boolean;
  sortOrder: string | number;
};

export type SkillRecord = {
  skillId: string;
  name: string;
  slug: string;
  description?: string | null;
  isActive?: boolean;
  createdAt?: string;
};

export type SkillFormState = {
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
  reason: string;
};

export type SkillPayload = {
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
  reason: string;
};

export type SkillValidationError =
  | "nameRequired"
  | "nameTooLong"
  | "slugRequired"
  | "slugTooLong"
  | "descriptionTooLong"
  | "reasonRequired"
  | "reasonTooLong";

export type ServiceRow = {
  serviceId: string;
  providerId?: string | null;
  categoryId?: string | null;
  executionType?: string | null;
  title: string;
  slug?: string;
  basePrice?: number;
  currency?: string;
  status?: string;
  moderationHidden: boolean;
  moderationReason?: string;
  moderationVersion: number;
  createdAt?: string;
};

export type ServiceVisibilityFilter = "ALL" | "VISIBLE" | "HIDDEN";

export type ServiceModerationFilters = {
  keyword: string;
  categoryId: string;
  visibility: ServiceVisibilityFilter;
};

export type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

export type JobModerationFilters = {
  status: string;
  categoryId: string;
  executionType: string;
  hidden: string;
  from: string;
  to: string;
};

export type ReviewModerationFilters = {
  status: string;
  direction: string;
  orderId: string;
  sort: string;
  from: string;
  to: string;
};

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const CATEGORY_IN_USE_CODE = 1063;

export const JOB_STATUS_OPTIONS = ["OPEN", "PAUSED", "CLOSED", "CANCELLED", "EXPIRED"] as const;
export const JOB_EXECUTION_TYPE_OPTIONS = [
  "DIGITAL",
  "ONSITE",
  "APPOINTMENT",
  "HOURLY",
  "PROJECT",
  "DELIVERY",
] as const;

export const REVIEW_STATUS_OPTIONS = ["PENDING", "APPROVED", "HIDDEN", "REJECTED"] as const;
export const REVIEW_DIRECTION_OPTIONS = ["CLIENT_TO_PROVIDER", "PROVIDER_TO_CLIENT"] as const;
export const REVIEW_SORT_OPTIONS = [
  "createdAt,desc",
  "createdAt,asc",
  "rating,desc",
  "rating,asc",
] as const;

export const EMPTY_JOB_FILTERS: JobModerationFilters = {
  status: "",
  categoryId: "",
  executionType: "",
  hidden: "",
  from: "",
  to: "",
};

export const EMPTY_REVIEW_FILTERS: ReviewModerationFilters = {
  status: "",
  direction: "",
  orderId: "",
  sort: "createdAt,desc",
  from: "",
  to: "",
};

export const EMPTY_SERVICE_FILTERS: ServiceModerationFilters = {
  keyword: "",
  categoryId: "",
  visibility: "ALL",
};

export function slugifyCatalogText(input: string): string {
  return String(input ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\u0111/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function compareCategories(a: CategoryRecord, b: CategoryRecord): number {
  const orderA = Number.isFinite(a.sortOrder) ? Number(a.sortOrder) : 0;
  const orderB = Number.isFinite(b.sortOrder) ? Number(b.sortOrder) : 0;
  if (orderA !== orderB) return orderA - orderB;
  const byName = (a.name ?? "").localeCompare(b.name ?? "");
  if (byName !== 0) return byName;
  const timeA = a.createdAt ? Date.parse(a.createdAt) : 0;
  const timeB = b.createdAt ? Date.parse(b.createdAt) : 0;
  return timeB - timeA;
}

export function buildCategoryTree(items: CategoryRecord[]): CategoryTreeNode[] {
  const byId = new Map<string, CategoryRecord>();
  for (const item of items ?? []) {
    if (item?.categoryId && !byId.has(item.categoryId)) {
      byId.set(item.categoryId, item);
    }
  }

  // Detect parent chains that form cycles so no node becomes unreachable.
  const effectiveParent = new Map<string, string | null>();
  for (const [id, item] of byId.entries()) {
    const rawParent = item.parent;
    effectiveParent.set(id, rawParent && byId.has(rawParent) && rawParent !== id ? rawParent : null);
  }

  for (const id of byId.keys()) {
    const path: string[] = [];
    const indexById = new Map<string, number>();
    let cursor: string | null | undefined = id;
    while (cursor) {
      const cycleStart = indexById.get(cursor);
      if (cycleStart !== undefined) {
        // Break the cycle deterministically on the node inside the cycle with the smallest sortOrder/name/id.
        const cycle = path.slice(cycleStart);
        const breaker = cycle.sort((a, b) => {
          const itemA = byId.get(a);
          const itemB = byId.get(b);
          const cmp = compareCategories(itemA ?? { categoryId: a, name: "" }, itemB ?? { categoryId: b, name: "" });
          if (cmp !== 0) return cmp;
          return a.localeCompare(b);
        })[0];
        effectiveParent.set(breaker, null);
        break;
      }
      indexById.set(cursor, path.length);
      path.push(cursor);
      cursor = effectiveParent.get(cursor);
    }
  }

  const childrenMap = new Map<string | null, CategoryRecord[]>();
  for (const item of byId.values()) {
    const parentId = effectiveParent.get(item.categoryId) ?? null;
    const bucket = childrenMap.get(parentId) ?? [];
    bucket.push(item);
    childrenMap.set(parentId, bucket);
  }

  const buildNode = (record: CategoryRecord, depth: number, path: Set<string>): CategoryTreeNode => {
    const nextPath = new Set(path);
    nextPath.add(record.categoryId);
    const rawChildren = (childrenMap.get(record.categoryId) ?? [])
      .filter((child) => !nextPath.has(child.categoryId))
      .sort(compareCategories);
    const childrenNodes = rawChildren.map((child) => buildNode(child, depth + 1, nextPath));
    const descendantCount = childrenNodes.reduce((sum, child) => sum + 1 + child.descendantCount, 0);
    return {
      ...record,
      depth,
      childrenNodes,
      directChildCount: childrenNodes.length,
      descendantCount,
    };
  };

  const roots = (childrenMap.get(null) ?? []).sort(compareCategories);
  return roots.map((root) => buildNode(root, 0, new Set()));
}

export function flattenVisibleCategoryTree(
  roots: CategoryTreeNode[],
  collapsedIds: ReadonlySet<string> | string[],
): CategoryTreeNode[] {
  const collapsed = collapsedIds instanceof Set ? collapsedIds : new Set(collapsedIds);
  const result: CategoryTreeNode[] = [];
  const walk = (nodes: CategoryTreeNode[]) => {
    for (const node of nodes) {
      result.push(node);
      if (!collapsed.has(node.categoryId) && node.childrenNodes.length > 0) {
        walk(node.childrenNodes);
      }
    }
  };
  walk(roots);
  return result;
}

export function collectExpandableCategoryIds(roots: CategoryTreeNode[]): string[] {
  const ids: string[] = [];
  const walk = (nodes: CategoryTreeNode[]) => {
    for (const node of nodes) {
      if (node.childrenNodes.length > 0) {
        ids.push(node.categoryId);
        walk(node.childrenNodes);
      }
    }
  };
  walk(roots);
  return ids;
}

export function collectDescendantIds(roots: CategoryTreeNode[], targetId: string): Set<string> {
  const ids = new Set<string>();
  const collectSubtree = (node: CategoryTreeNode) => {
    ids.add(node.categoryId);
    for (const child of node.childrenNodes) {
      collectSubtree(child);
    }
  };
  const find = (nodes: CategoryTreeNode[]): boolean => {
    for (const node of nodes) {
      if (node.categoryId === targetId) {
        collectSubtree(node);
        return true;
      }
      if (find(node.childrenNodes)) return true;
    }
    return false;
  };
  find(roots);
  if (ids.size === 0 && targetId) ids.add(targetId);
  return ids;
}

export function filterCategoryTree(
  roots: CategoryTreeNode[],
  query: string,
  statusFilter: StatusFilter = "ALL",
): { nodes: CategoryTreeNode[]; autoExpandedIds: Set<string> } {
  const needle = query.trim().toLowerCase();
  const autoExpandedIds = new Set<string>();

  const matchesStatus = (node: CategoryTreeNode) => {
    if (statusFilter === "ACTIVE") return node.isActive !== false;
    if (statusFilter === "INACTIVE") return node.isActive === false;
    return true;
  };

  const matchesText = (node: CategoryTreeNode) => {
    if (!needle) return true;
    return (
      (node.name ?? "").toLowerCase().includes(needle) ||
      (node.slug ?? "").toLowerCase().includes(needle)
    );
  };

  const filterNode = (node: CategoryTreeNode): CategoryTreeNode | null => {
    const keptChildren = node.childrenNodes
      .map(filterNode)
      .filter((child): child is CategoryTreeNode => child !== null);
    const selfMatch = matchesStatus(node) && matchesText(node);
    if (!selfMatch && keptChildren.length === 0) return null;
    if (keptChildren.length > 0) {
      autoExpandedIds.add(node.categoryId);
    }
    return {
      ...node,
      childrenNodes: keptChildren,
      descendantCount: keptChildren.reduce((sum, child) => sum + 1 + child.descendantCount, 0),
    };
  };

  if (!needle && statusFilter === "ALL") {
    return { nodes: roots, autoExpandedIds };
  }

  const nodes = roots
    .map(filterNode)
    .filter((node): node is CategoryTreeNode => node !== null);
  return { nodes, autoExpandedIds };
}

export function flattenCategorySelectOptions(
  roots: CategoryTreeNode[],
): Array<{ categoryId: string; name: string; label: string; depth: number; isActive: boolean }> {
  const options: Array<{ categoryId: string; name: string; label: string; depth: number; isActive: boolean }> = [];
  const walk = (nodes: CategoryTreeNode[], trail: string[]) => {
    for (const node of nodes) {
      const nextTrail = [...trail, node.name];
      options.push({
        categoryId: node.categoryId,
        name: node.name,
        label: nextTrail.join(" › "),
        depth: node.depth,
        isActive: node.isActive !== false,
      });
      if (node.childrenNodes.length > 0) {
        walk(node.childrenNodes, nextTrail);
      }
    }
  };
  walk(roots, []);
  return options;
}

export function buildCategoryPayload(form: CategoryFormState) {
  const name = form.name.trim();
  const slug = form.slug.trim() || slugifyCatalogText(name);
  const parsedOrder = Number.parseInt(String(form.sortOrder ?? "0"), 10);
  return {
    name,
    slug,
    description: form.description.trim(),
    parent: form.parent || null,
    isActive: Boolean(form.isActive),
    sortOrder: Number.isFinite(parsedOrder) ? parsedOrder : 0,
  };
}

// CategoryService.updateCategory sets parent = null if omitted and CategoryMapper overwrites fields,
// so always send the full current category record when toggling isActive.
export function buildCategoryDeactivatePayload(category: CategoryRecord) {
  return {
    name: category.name,
    slug: category.slug ?? "",
    description: category.description ?? "",
    parent: category.parent ?? null,
    isActive: false,
    sortOrder: Number.isFinite(category.sortOrder) ? Number(category.sortOrder) : 0,
  };
}

export function buildCategoryTogglePayload(category: CategoryRecord, nextActive: boolean) {
  return {
    name: category.name,
    slug: category.slug ?? "",
    description: category.description ?? "",
    parent: category.parent ?? null,
    isActive: Boolean(nextActive),
    sortOrder: Number.isFinite(category.sortOrder) ? Number(category.sortOrder) : 0,
  };
}

export function isCategoryInUseError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: number | string }).code;
  if (code === CATEGORY_IN_USE_CODE || String(code) === String(CATEGORY_IN_USE_CODE)) {
    return true;
  }
  const message = String((err as { message?: string }).message ?? "");
  return (
    message.includes("CATEGORY_IN_USE") ||
    message.toLowerCase().includes("referenced by child categories or services")
  );
}

export function filterSkills(
  skills: SkillRecord[],
  query: string,
  statusFilter: StatusFilter = "ALL",
): SkillRecord[] {
  const needle = query.trim().toLowerCase();
  return (skills ?? []).filter((skill) => {
    if (statusFilter === "ACTIVE" && skill.isActive === false) return false;
    if (statusFilter === "INACTIVE" && skill.isActive !== false) return false;
    if (!needle) return true;
    return (
      (skill.name ?? "").toLowerCase().includes(needle) ||
      (skill.slug ?? "").toLowerCase().includes(needle) ||
      (skill.description ?? "").toLowerCase().includes(needle)
    );
  });
}

export function buildSkillPayload(
  form: SkillFormState,
): { ok: true; payload: SkillPayload } | { ok: false; error: SkillValidationError } {
  const name = form.name.trim();
  if (!name) return { ok: false, error: "nameRequired" };
  if (name.length > 80) return { ok: false, error: "nameTooLong" };

  const slug = (form.slug.trim() || slugifyCatalogText(name)).toLowerCase();
  if (!slug) return { ok: false, error: "slugRequired" };
  if (slug.length > 100) return { ok: false, error: "slugTooLong" };

  const description = form.description.trim();
  if (description.length > 255) return { ok: false, error: "descriptionTooLong" };

  const reason = form.reason.trim();
  if (!reason) return { ok: false, error: "reasonRequired" };
  if (reason.length > 500) return { ok: false, error: "reasonTooLong" };

  return {
    ok: true,
    payload: {
      name,
      slug,
      description,
      isActive: Boolean(form.isActive),
      reason,
    },
  };
}

export function filterServiceRows(
  rows: ServiceRow[],
  filters: ServiceModerationFilters,
  categoryTree?: CategoryTreeNode[],
): ServiceRow[] {
  const needle = filters.keyword.trim().toLowerCase();
  const allowedCategoryIds = filters.categoryId
    ? categoryTree && categoryTree.length > 0
      ? collectDescendantIds(categoryTree, filters.categoryId)
      : new Set([filters.categoryId])
    : null;

  return (rows ?? []).filter((row) => {
    if (filters.visibility === "VISIBLE" && row.moderationHidden) return false;
    if (filters.visibility === "HIDDEN" && !row.moderationHidden) return false;
    if (allowedCategoryIds && (!row.categoryId || !allowedCategoryIds.has(row.categoryId))) {
      return false;
    }
    if (!needle) return true;
    return (
      (row.title ?? "").toLowerCase().includes(needle) ||
      (row.slug ?? "").toLowerCase().includes(needle) ||
      (row.serviceId ?? "").toLowerCase().includes(needle) ||
      (row.providerId ?? "").toLowerCase().includes(needle)
    );
  });
}

function parseIsoInstant(raw?: string | null): { ok: true; value: string | null } | { ok: false } {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return { ok: true, value: null };
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return { ok: false };
  return { ok: true, value: date.toISOString() };
}

export function buildJobModerationParams(
  filters: Partial<JobModerationFilters>,
): {
  params: Record<string, string | boolean>;
  error: "invalidCategoryId" | "invalidDate" | "invalidDateRange" | null;
} {
  const params: Record<string, string | boolean> = {};

  if (filters.status && (JOB_STATUS_OPTIONS as readonly string[]).includes(filters.status)) {
    params.status = filters.status;
  }

  const categoryId = String(filters.categoryId ?? "").trim();
  if (categoryId) {
    if (!UUID_RE.test(categoryId)) return { params: {}, error: "invalidCategoryId" };
    params.categoryId = categoryId;
  }

  if (
    filters.executionType &&
    (JOB_EXECUTION_TYPE_OPTIONS as readonly string[]).includes(filters.executionType)
  ) {
    params.executionType = filters.executionType;
  }

  if (filters.hidden === "true") params.hidden = true;
  if (filters.hidden === "false") params.hidden = false;

  const fromParsed = parseIsoInstant(filters.from);
  if (!fromParsed.ok) return { params: {}, error: "invalidDate" };
  const toParsed = parseIsoInstant(filters.to);
  if (!toParsed.ok) return { params: {}, error: "invalidDate" };

  if (fromParsed.value && toParsed.value && Date.parse(fromParsed.value) >= Date.parse(toParsed.value)) {
    return { params: {}, error: "invalidDateRange" };
  }

  if (fromParsed.value) params.from = fromParsed.value;
  if (toParsed.value) params.to = toParsed.value;

  return { params, error: null };
}

export const CASE_STATUSES = {
  disputes: ["OPEN", "UNDER_REVIEW", "RESOLVED_CLIENT", "RESOLVED_PROVIDER", "RESOLVED", "REJECTED", "CANCELLED", "CLOSED"],
  reports: ["PENDING", "REVIEWING", "RESOLVED", "REJECTED"],
};
export const REPORT_TARGETS = ["USER", "POST", "JOB", "SERVICE", "MESSAGE", "ORDER", "REVIEW"];
export const EMPTY_CASE_FILTERS = { status: "", targetType: "", mine: false, orderId: "", from: "", to: "" };

export function buildCaseFilters(section: keyof typeof CASE_STATUSES, draft: typeof EMPTY_CASE_FILTERS, userId?: string) {
  const params: Record<string, string> = {};
  if (CASE_STATUSES[section].includes(draft.status)) params.status = draft.status;
  if (section === "reports") {
    if (REPORT_TARGETS.includes(draft.targetType)) params.targetType = draft.targetType;
  } else {
    const range = buildReviewModerationParams({ orderId: draft.orderId, from: draft.from, to: draft.to });
    if (range.error) return range;
    Object.assign(params, range.params);
    if (draft.mine) {
      if (!userId) return { params: {}, error: "missingUser" };
      params.assignedAdminId = userId;
    }
  }
  return { params, error: null };
}

export function buildReviewModerationParams(
  filters: Partial<ReviewModerationFilters>,
): {
  params: Record<string, string>;
  error: "invalidOrderId" | "invalidDate" | "invalidDateRange" | null;
} {
  const params: Record<string, string> = {};

  if (filters.status && (REVIEW_STATUS_OPTIONS as readonly string[]).includes(filters.status)) {
    params.status = filters.status;
  }

  if (filters.direction && (REVIEW_DIRECTION_OPTIONS as readonly string[]).includes(filters.direction)) {
    params.direction = filters.direction;
  }

  const orderId = String(filters.orderId ?? "").trim();
  if (orderId) {
    if (!UUID_RE.test(orderId)) return { params: {}, error: "invalidOrderId" };
    params.orderId = orderId;
  }

  if (filters.sort && (REVIEW_SORT_OPTIONS as readonly string[]).includes(filters.sort)) {
    params.sort = filters.sort;
  }

  const fromParsed = parseIsoInstant(filters.from);
  if (!fromParsed.ok) return { params: {}, error: "invalidDate" };
  const toParsed = parseIsoInstant(filters.to);
  if (!toParsed.ok) return { params: {}, error: "invalidDate" };

  if (fromParsed.value && toParsed.value && Date.parse(fromParsed.value) >= Date.parse(toParsed.value)) {
    return { params: {}, error: "invalidDateRange" };
  }

  if (fromParsed.value) params.from = fromParsed.value;
  if (toParsed.value) params.to = toParsed.value;

  return { params, error: null };
}
