/**
 * Flattens root categories and their direct children into a uniform node list
 * carrying parent and root placement metadata for filtering and display.
 *
 * @param {Array<Record<string, any>>} [roots]
 */
export function flattenCategoryTree(roots = []) {
  const safeRoots = Array.isArray(roots) ? roots : [];
  return safeRoots.flatMap((root) => {
    const rootNode = {
      ...root,
      parent: null,
      rootCategoryId: root.categoryId,
      rootCategorySlug: root.slug,
      rootCategoryName: root.name,
      displayName: root.name,
    };
    const rawChildren = Array.isArray(root.children) ? root.children : [];
    const children = rawChildren.map((child) => ({
      ...child,
      parent: root.categoryId,
      rootCategoryId: root.categoryId,
      rootCategorySlug: root.slug,
      rootCategoryName: root.name,
      displayName: `${root.name} › ${child.name}`,
    }));
    return [rootNode, ...children];
  });
}

/**
 * Builds fast lookup tables (`list`, `byId`, `bySlug`) from root categories.
 *
 * @param {Array<Record<string, any>>} [roots]
 */
export function buildCategoryLookup(roots = []) {
  const list = flattenCategoryTree(roots);
  const byId = Object.fromEntries(list.map((c) => [c.categoryId, c]));
  const bySlug = Object.fromEntries(list.map((c) => [c.slug, c]));
  return { list, byId, bySlug };
}

/**
 * Resolves a category node from `byId` with optional fallback category enrichment
 * when a child category was loaded individually via `getCategoryById`.
 *
 * @param {Record<string, any>} byId
 * @param {string | null | undefined} categoryId
 * @param {Record<string, any> | null} [fallbackCategory]
 */
export function resolveCategoryNode(byId, categoryId, fallbackCategory = null) {
  if (!categoryId) return null;
  if (byId && byId[categoryId]) return byId[categoryId];
  if (!fallbackCategory) return null;
  const parentNode = fallbackCategory.parent && byId ? byId[fallbackCategory.parent] : null;
  if (!parentNode) return fallbackCategory;
  return {
    ...fallbackCategory,
    rootCategoryId: parentNode.rootCategoryId,
    rootCategorySlug: parentNode.rootCategorySlug,
    rootCategoryName: parentNode.rootCategoryName,
    displayName: `${parentNode.name} › ${fallbackCategory.name}`,
  };
}

/**
 * Matches a service/job against a selected category slug, treating parent root
 * selections as matching all items placed in its child categories.
 *
 * @param {{ categorySlug?: string | null, rootCategorySlug?: string | null } | null | undefined} item
 * @param {string | null | undefined} selectedSlug
 */
export function matchesCategorySlug(item, selectedSlug) {
  if (!selectedSlug || selectedSlug === 'ALL') return true;
  if (!item) return false;
  return item.categorySlug === selectedSlug || item.rootCategorySlug === selectedSlug;
}

// Keep sidebar counts consistent with the same parent/child matching used by results.
export function buildCategoryFilterOptions(roots = [], services = null) {
  return flattenCategoryTree(roots).map(category => ({
    ...category,
    serviceCount: services === null ? undefined : services.filter(service => matchesCategorySlug(service, category.slug)).length,
  }));
}

/**
 * Matches a service/job against a selected category ID, treating parent root
 * selections as matching all items placed in its child categories.
 *
 * @param {{ categoryId?: string | null, rootCategoryId?: string | null } | null | undefined} item
 * @param {string | null | undefined} selectedCategoryId
 */
export function matchesCategoryId(item, selectedCategoryId) {
  if (!selectedCategoryId || selectedCategoryId === 'ALL') return true;
  if (!item) return false;
  return item.categoryId === selectedCategoryId || item.rootCategoryId === selectedCategoryId;
}
