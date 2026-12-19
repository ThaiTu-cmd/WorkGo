"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Loader2,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { adminApi } from "@/components/shell/backend";
import {
  ConfirmDialog,
  FilterBar,
  ListState,
  Notice,
  PageHeader,
  cx,
  errorMessage,
  formatDate,
  useAdminArray,
} from "@/components/admin/ui";
import {
  buildCategoryDeactivatePayload,
  buildCategoryPayload,
  buildCategoryTogglePayload,
  buildCategoryTree,
  buildSkillPayload,
  collectDescendantIds,
  collectExpandableCategoryIds,
  filterCategoryTree,
  filterSkills,
  flattenCategorySelectOptions,
  flattenVisibleCategoryTree,
  isCategoryInUseError,
  slugifyCatalogText,
  type CategoryFormState,
  type CategoryRecord,
  type CategoryTreeNode,
  type SkillFormState,
  type SkillRecord,
  type StatusFilter,
} from "@/components/admin/catalogModerationModel";
import styles from "@/components/admin/admin.module.css";

type ActiveTab = "categories" | "skills";

const EMPTY_CATEGORY_FORM: CategoryFormState = {
  name: "",
  slug: "",
  description: "",
  parent: "",
  isActive: true,
  sortOrder: "0",
};

const EMPTY_SKILL_FORM: SkillFormState = {
  name: "",
  slug: "",
  description: "",
  isActive: true,
  reason: "",
};

const MAX_CATEGORY_PAGES = 5;
const CATEGORY_PAGE_SIZE = 200;

export default function AdminCategoriesPage() {
  const t = useTranslations("adminOperations");
  const locale = useLocale();
  const [activeTab, setActiveTab] = useState<ActiveTab>("categories");

  // ---------- Categories state ----------
  const [allCategories, setAllCategories] = useState<CategoryRecord[]>([]);
  const [catLoading, setCatLoading] = useState(true);
  const [catError, setCatError] = useState<string | null>(null);
  const [catTruncated, setCatTruncated] = useState(false);
  const [catNonce, setCatNonce] = useState(0);
  const [catQuery, setCatQuery] = useState("");
  const [catStatus, setCatStatus] = useState<StatusFilter>("ALL");
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());

  const [editingCat, setEditingCat] = useState<CategoryRecord | null>(null);
  const [catForm, setCatForm] = useState<CategoryFormState>(EMPTY_CATEGORY_FORM);
  const [catSlugTouched, setCatSlugTouched] = useState(false);
  const [catSaving, setCatSaving] = useState(false);
  const [catFormError, setCatFormError] = useState<string | null>(null);
  const [catNotice, setCatNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const [deletingCat, setDeletingCat] = useState<CategoryRecord | null>(null);
  const [catDeleteBusy, setCatDeleteBusy] = useState(false);
  const [catDeleteError, setCatDeleteError] = useState<string | null>(null);
  const [catDeleteInUse, setCatDeleteInUse] = useState(false);

  // ---------- Skills state ----------
  const skillsList = useAdminArray<SkillRecord>(
    () => adminApi.listSkills({ includeInactive: true }),
    "admin-skills",
  );
  const [skillQuery, setSkillQuery] = useState("");
  const [skillStatus, setSkillStatus] = useState<StatusFilter>("ALL");
  const [editingSkill, setEditingSkill] = useState<SkillRecord | null>(null);
  const [skillForm, setSkillForm] = useState<SkillFormState>(EMPTY_SKILL_FORM);
  const [skillSlugTouched, setSkillSlugTouched] = useState(false);
  const [skillSaving, setSkillSaving] = useState(false);
  const [skillFormError, setSkillFormError] = useState<string | null>(null);
  const [skillNotice, setSkillNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const [deletingSkill, setDeletingSkill] = useState<SkillRecord | null>(null);
  const [skillDeleteReason, setSkillDeleteReason] = useState("");
  const [skillDeleteBusy, setSkillDeleteBusy] = useState(false);
  const [skillDeleteError, setSkillDeleteError] = useState<string | null>(null);

  const [togglingSkill, setTogglingSkill] = useState<SkillRecord | null>(null);
  const [skillToggleReason, setSkillToggleReason] = useState("");
  const [skillToggleBusy, setSkillToggleBusy] = useState(false);
  const [skillToggleError, setSkillToggleError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const collected: CategoryRecord[] = [];
        let page = 0;
        let totalPages = 1;
        while (page < totalPages && page < MAX_CATEGORY_PAGES) {
          const res = await adminApi.listCategories({ page, size: CATEGORY_PAGE_SIZE });
          const payload = res?.result ?? {};
          const rows = (payload.data ?? []) as CategoryRecord[];
          collected.push(...rows);
          totalPages = Number(payload.totalPages ?? 1);
          if (rows.length === 0) break;
          page += 1;
        }
        if (alive) {
          setAllCategories(collected);
          setCatTruncated(totalPages > MAX_CATEGORY_PAGES);
          setCatError(null);
          setCatLoading(false);
        }
      } catch (err) {
        if (alive) {
          setCatError(errorMessage(err, t));
          setCatLoading(false);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [catNonce, t]);

  const reloadCategories = useCallback(() => {
    setCatLoading(true);
    setCatError(null);
    setCatNonce((n) => n + 1);
  }, []);

  const categoryTree = useMemo(() => buildCategoryTree(allCategories), [allCategories]);
  const allExpandableIds = useMemo(() => collectExpandableCategoryIds(categoryTree), [categoryTree]);
  const categoryNameById = useMemo(
    () => new Map(allCategories.map((cat) => [cat.categoryId, cat.name])),
    [allCategories],
  );

  const { nodes: filteredTree, autoExpandedIds } = useMemo(
    () => filterCategoryTree(categoryTree, catQuery, catStatus),
    [categoryTree, catQuery, catStatus],
  );

  const effectiveCollapsedIds = useMemo(() => {
    if (!catQuery.trim() && catStatus === "ALL") return collapsedIds;
    const next = new Set(collapsedIds);
    for (const id of autoExpandedIds) next.delete(id);
    return next;
  }, [collapsedIds, autoExpandedIds, catQuery, catStatus]);

  const visibleCategoryRows = useMemo(
    () => flattenVisibleCategoryTree(filteredTree, effectiveCollapsedIds),
    [filteredTree, effectiveCollapsedIds],
  );

  const blockedParentIds = useMemo(
    () => (editingCat ? collectDescendantIds(categoryTree, editingCat.categoryId) : new Set<string>()),
    [categoryTree, editingCat],
  );

  const parentSelectOptions = useMemo(
    () => flattenCategorySelectOptions(categoryTree).filter((opt) => !blockedParentIds.has(opt.categoryId)),
    [categoryTree, blockedParentIds],
  );

  const filteredSkills = useMemo(
    () => filterSkills(skillsList.items, skillQuery, skillStatus),
    [skillsList.items, skillQuery, skillStatus],
  );

  const toggleExpand = (categoryId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(categoryId)) next.delete(categoryId);
      else next.add(categoryId);
      return next;
    });
  };

  const expandAll = () => setCollapsedIds(new Set());
  const collapseAll = () => setCollapsedIds(new Set(allExpandableIds));

  const startCreateCategory = (parentId = "") => {
    setEditingCat(null);
    setCatForm({ ...EMPTY_CATEGORY_FORM, parent: parentId });
    setCatSlugTouched(false);
    setCatFormError(null);
  };

  const startEditCategory = (cat: CategoryRecord) => {
    setEditingCat(cat);
    setCatForm({
      name: cat.name ?? "",
      slug: cat.slug ?? "",
      description: cat.description ?? "",
      parent: cat.parent ?? "",
      isActive: cat.isActive !== false,
      sortOrder: String(cat.sortOrder ?? 0),
    });
    setCatSlugTouched(true);
    setCatFormError(null);
  };

  const submitCategory = async (e: FormEvent) => {
    e.preventDefault();
    setCatSaving(true);
    setCatFormError(null);
    setCatNotice(null);
    const body = buildCategoryPayload(catForm);
    try {
      if (editingCat) {
        await adminApi.updateCategory(editingCat.categoryId, body);
        setCatNotice({ tone: "success", text: t("catUpdatedMsg", { name: body.name }) });
      } else {
        await adminApi.createCategory(body);
        setCatNotice({ tone: "success", text: t("catCreatedMsg", { name: body.name }) });
      }
      startCreateCategory();
      reloadCategories();
    } catch (err) {
      setCatFormError(errorMessage(err, t));
    } finally {
      setCatSaving(false);
    }
  };

  const toggleCategoryActive = async (cat: CategoryRecord) => {
    const nextActive = cat.isActive === false;
    setCatNotice(null);
    try {
      await adminApi.updateCategory(cat.categoryId, buildCategoryTogglePayload(cat, nextActive));
      setCatNotice({
        tone: "success",
        text: nextActive
          ? t("catUpdatedMsg", { name: cat.name })
          : t("catDeactivatedMsg", { name: cat.name }),
      });
      reloadCategories();
    } catch (err) {
      setCatNotice({ tone: "error", text: errorMessage(err, t) });
    }
  };

  const openDeleteCategory = (cat: CategoryRecord) => {
    setDeletingCat(cat);
    setCatDeleteError(null);
    setCatDeleteInUse(false);
  };

  const closeDeleteCategory = () => {
    if (catDeleteBusy) return;
    setDeletingCat(null);
    setCatDeleteError(null);
    setCatDeleteInUse(false);
  };

  const confirmDeleteCategory = async () => {
    if (!deletingCat) return;
    setCatDeleteBusy(true);
    setCatDeleteError(null);
    setCatDeleteInUse(false);
    try {
      await adminApi.deleteCategory(deletingCat.categoryId);
      setCatNotice({ tone: "success", text: t("catDeletedMsg", { name: deletingCat.name }) });
      if (editingCat?.categoryId === deletingCat.categoryId) startCreateCategory();
      setDeletingCat(null);
      reloadCategories();
    } catch (err) {
      if (isCategoryInUseError(err)) {
        setCatDeleteInUse(true);
        setCatDeleteError(errorMessage(err, t));
      } else {
        setCatDeleteError(errorMessage(err, t));
      }
    } finally {
      setCatDeleteBusy(false);
    }
  };

  const deactivateInUseCategory = async () => {
    if (!deletingCat) return;
    setCatDeleteBusy(true);
    setCatDeleteError(null);
    try {
      await adminApi.updateCategory(
        deletingCat.categoryId,
        buildCategoryDeactivatePayload(deletingCat),
      );
      setCatNotice({ tone: "success", text: t("catDeactivatedMsg", { name: deletingCat.name }) });
      if (editingCat?.categoryId === deletingCat.categoryId) startCreateCategory();
      setDeletingCat(null);
      setCatDeleteInUse(false);
      reloadCategories();
    } catch (err) {
      setCatDeleteError(errorMessage(err, t));
    } finally {
      setCatDeleteBusy(false);
    }
  };

  // ---------- Skills handlers ----------
  const startCreateSkill = () => {
    setEditingSkill(null);
    setSkillForm(EMPTY_SKILL_FORM);
    setSkillSlugTouched(false);
    setSkillFormError(null);
  };

  const startEditSkill = (skill: SkillRecord) => {
    setEditingSkill(skill);
    setSkillForm({
      name: skill.name ?? "",
      slug: skill.slug ?? "",
      description: skill.description ?? "",
      isActive: skill.isActive !== false,
      reason: "",
    });
    setSkillSlugTouched(true);
    setSkillFormError(null);
  };

  const skillValidationText = (errKey: string) => {
    switch (errKey) {
      case "nameRequired":
        return t("skillErrNameRequired");
      case "nameTooLong":
        return t("skillErrNameTooLong");
      case "slugRequired":
        return t("skillErrSlugRequired");
      case "slugTooLong":
        return t("skillErrSlugTooLong");
      case "descriptionTooLong":
        return t("skillErrDescriptionTooLong");
      case "reasonRequired":
        return t("reasonRequired");
      case "reasonTooLong":
        return t("skillErrReasonTooLong");
      default:
        return t("failedRequest");
    }
  };

  const submitSkill = async (e: FormEvent) => {
    e.preventDefault();
    const built = buildSkillPayload(skillForm);
    if (!built.ok) {
      setSkillFormError(skillValidationText(built.error));
      return;
    }
    setSkillSaving(true);
    setSkillFormError(null);
    setSkillNotice(null);
    try {
      if (editingSkill) {
        await adminApi.updateSkill(editingSkill.skillId, built.payload);
        setSkillNotice({ tone: "success", text: t("skillUpdatedMsg", { name: built.payload.name }) });
      } else {
        await adminApi.createSkill(built.payload);
        setSkillNotice({ tone: "success", text: t("skillCreatedMsg", { name: built.payload.name }) });
      }
      startCreateSkill();
      skillsList.reload();
    } catch (err) {
      setSkillFormError(errorMessage(err, t));
    } finally {
      setSkillSaving(false);
    }
  };

  const openToggleSkill = (skill: SkillRecord) => {
    setTogglingSkill(skill);
    setSkillToggleReason("");
    setSkillToggleError(null);
  };

  const closeToggleSkill = () => {
    if (skillToggleBusy) return;
    setTogglingSkill(null);
    setSkillToggleReason("");
    setSkillToggleError(null);
  };

  const confirmToggleSkillActive = async () => {
    if (!togglingSkill) return;
    const cleanReason = skillToggleReason.trim();
    if (!cleanReason) {
      setSkillToggleError(t("reasonRequired"));
      return;
    }
    const nextActive = togglingSkill.isActive === false;
    setSkillToggleBusy(true);
    setSkillToggleError(null);
    setSkillNotice(null);
    try {
      await adminApi.updateSkill(togglingSkill.skillId, {
        name: togglingSkill.name,
        slug: togglingSkill.slug,
        description: togglingSkill.description ?? "",
        isActive: nextActive,
        reason: cleanReason,
      });
      setSkillNotice({ tone: "success", text: t("skillUpdatedMsg", { name: togglingSkill.name }) });
      setTogglingSkill(null);
      setSkillToggleReason("");
      skillsList.reload();
    } catch (err) {
      setSkillToggleError(errorMessage(err, t));
    } finally {
      setSkillToggleBusy(false);
    }
  };

  const openDeleteSkill = (skill: SkillRecord) => {
    setDeletingSkill(skill);
    setSkillDeleteReason("");
    setSkillDeleteError(null);
  };

  const closeDeleteSkill = () => {
    if (skillDeleteBusy) return;
    setDeletingSkill(null);
    setSkillDeleteReason("");
    setSkillDeleteError(null);
  };

  const confirmDeleteSkill = async () => {
    if (!deletingSkill) return;
    const cleanReason = skillDeleteReason.trim();
    if (!cleanReason) {
      setSkillDeleteError(t("reasonRequired"));
      return;
    }
    setSkillDeleteBusy(true);
    setSkillDeleteError(null);
    try {
      const res = await adminApi.deleteSkill(deletingSkill.skillId, cleanReason);
      const deleted = (res?.result as { deleted?: boolean } | undefined)?.deleted !== false;
      setSkillNotice({
        tone: "success",
        text: deleted
          ? t("skillDeletedMsg", { name: deletingSkill.name })
          : t("skillDisabledInUseMsg", { name: deletingSkill.name }),
      });
      if (editingSkill?.skillId === deletingSkill.skillId) startCreateSkill();
      setDeletingSkill(null);
      setSkillDeleteReason("");
      skillsList.reload();
    } catch (err) {
      setSkillDeleteError(errorMessage(err, t));
    } finally {
      setSkillDeleteBusy(false);
    }
  };

  const refreshActiveTab = () => {
    if (activeTab === "categories") reloadCategories();
    else skillsList.reload();
  };

  const renderCategoryRow = (node: CategoryTreeNode) => {
    const hasChildren = node.childrenNodes.length > 0;
    const isCollapsed = effectiveCollapsedIds.has(node.categoryId);
    const active = node.isActive !== false;
    return (
      <tr key={node.categoryId} className={node.depth > 0 ? styles.treeRowChild : undefined}>
        <td>
          <div className={styles.treeCell} style={{ paddingLeft: `${node.depth * 20}px` }}>
            {hasChildren ? (
              <button
                type="button"
                className={styles.treeToggle}
                onClick={() => toggleExpand(node.categoryId)}
                aria-expanded={!isCollapsed}
                aria-label={
                  isCollapsed
                    ? t("catExpandNode", { name: node.name })
                    : t("catCollapseNode", { name: node.name })
                }
              >
                {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
              </button>
            ) : (
              <span className={styles.treeSpacer} aria-hidden="true" />
            )}
            <div className={styles.treeNodeText}>
              <div className={styles.cellMain}>{node.name}</div>
              <div className={styles.cellSub}>/{node.slug}</div>
            </div>
          </div>
        </td>
        <td>{node.parent ? categoryNameById.get(node.parent) ?? "—" : "—"}</td>
        <td>{node.sortOrder ?? 0}</td>
        <td>
          <span className={cx(styles.badge, active ? styles.badgeSuccess : styles.badgeDanger)}>
            {active ? t("catStatusActive") : t("catStatusInactive")}
          </span>
        </td>
        <td>{node.directChildCount}</td>
        <td>{formatDate(node.createdAt, locale)}</td>
        <td>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.btn}
              onClick={() => startCreateCategory(node.categoryId)}
              title={t("catAddChild")}
              aria-label={`${t("catAddChild")}: ${node.name}`}
            >
              <Plus size={14} />
            </button>
            <button
              type="button"
              className={styles.btn}
              onClick={() => startEditCategory(node)}
              aria-label={t("catEditAria", { name: node.name })}
            >
              <Pencil size={14} />
            </button>
            <button
              type="button"
              className={cx(styles.btn, active ? undefined : styles.btnSuccess)}
              onClick={() => void toggleCategoryActive(node)}
              aria-label={t("catToggleActiveAria", { name: node.name })}
              title={active ? t("catStatusInactive") : t("catStatusActive")}
            >
              <Power size={14} />
            </button>
            <button
              type="button"
              className={cx(styles.btn, styles.btnDanger)}
              onClick={() => openDeleteCategory(node)}
              aria-label={t("catDeleteAria", { name: node.name })}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </td>
      </tr>
    );
  };

  return (
    <>
      <PageHeader title={t("catSkillsTitle")} sub={t("catSkillsSub")}>
        <div className={styles.actions}>
          <button type="button" className={styles.btn} onClick={refreshActiveTab}>
            <RefreshCw size={14} /> {t("catRefresh")}
          </button>
          <button
            type="button"
            className={cx(styles.btn, styles.btnPrimary)}
            onClick={() => {
              if (activeTab === "categories") startCreateCategory();
              else startCreateSkill();
            }}
          >
            <Plus size={14} /> {activeTab === "categories" ? t("catNew") : t("skillNew")}
          </button>
        </div>
      </PageHeader>

      <div className={styles.tabs} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "categories"}
          className={cx(styles.tab, activeTab === "categories" && styles.tabActive)}
          onClick={() => setActiveTab("categories")}
        >
          {t("tabCategories")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "skills"}
          className={cx(styles.tab, activeTab === "skills" && styles.tabActive)}
          onClick={() => setActiveTab("skills")}
        >
          {t("tabSkills")}
        </button>
      </div>

      {activeTab === "categories" && (
        <>
          {catNotice && <Notice tone={catNotice.tone}>{catNotice.text}</Notice>}
          {catTruncated && (
            <Notice>{t("catLoadTruncated", { count: allCategories.length })}</Notice>
          )}

          <FilterBar
            onReset={() => {
              setCatQuery("");
              setCatStatus("ALL");
            }}
          >
            <label className={styles.field}>
              {t("search")}
              <input
                value={catQuery}
                onChange={(e) => setCatQuery(e.target.value)}
                placeholder={t("catSearchPlaceholder")}
              />
            </label>
            <label className={styles.field}>
              {t("catFilterStatus")}
              <select value={catStatus} onChange={(e) => setCatStatus(e.target.value as StatusFilter)}>
                <option value="ALL">{t("all")}</option>
                <option value="ACTIVE">{t("catStatusActive")}</option>
                <option value="INACTIVE">{t("catStatusInactive")}</option>
              </select>
            </label>
          </FilterBar>

          <div className={styles.toolbarRow}>
            <div className={styles.actions}>
              <button type="button" className={styles.btn} onClick={expandAll} disabled={allExpandableIds.length === 0}>
                <ChevronsUpDown size={14} /> {t("catExpandAll")}
              </button>
              <button type="button" className={styles.btn} onClick={collapseAll} disabled={allExpandableIds.length === 0}>
                <ChevronsDownUp size={14} /> {t("catCollapseAll")}
              </button>
            </div>
          </div>

          <div className={styles.split}>
            <div className={styles.card}>
              <ListState
                loading={catLoading}
                error={catError}
                empty={!catLoading && !catError && visibleCategoryRows.length === 0}
                onRetry={reloadCategories}
              />
              {!catLoading && !catError && visibleCategoryRows.length === 0 && allCategories.length > 0 && (
                <p className={styles.metaHint}>{t("catNoMatches")}</p>
              )}
              {!catLoading && !catError && visibleCategoryRows.length > 0 && (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th scope="col">{t("catColName")}</th>
                        <th scope="col">{t("catColParent")}</th>
                        <th scope="col">{t("catColOrder")}</th>
                        <th scope="col">{t("catColStatus")}</th>
                        <th scope="col">{t("catColChildren")}</th>
                        <th scope="col">{t("catColCreated")}</th>
                        <th scope="col">{t("catColActions")}</th>
                      </tr>
                    </thead>
                    <tbody>{visibleCategoryRows.map(renderCategoryRow)}</tbody>
                  </table>
                </div>
              )}
            </div>

            <form className={cx(styles.card, styles.cardPad, styles.form)} onSubmit={submitCategory}>
              <h2 className={styles.dialogTitle}>
                {editingCat ? t("catFormEdit", { name: editingCat.name }) : t("catFormCreate")}
              </h2>
              <label className={styles.field}>
                {t("catName")}
                <input
                  value={catForm.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setCatForm((f) => ({
                      ...f,
                      name,
                      slug: catSlugTouched ? f.slug : slugifyCatalogText(name),
                    }));
                  }}
                  required
                />
              </label>
              <label className={styles.field}>
                {t("catSlug")}
                <input
                  value={catForm.slug}
                  onChange={(e) => {
                    setCatSlugTouched(true);
                    setCatForm((f) => ({ ...f, slug: e.target.value }));
                  }}
                  required
                />
              </label>
              <label className={styles.field}>
                {t("catDescription")}
                <textarea
                  rows={3}
                  value={catForm.description}
                  onChange={(e) => setCatForm((f) => ({ ...f, description: e.target.value }))}
                />
              </label>
              <label className={styles.field}>
                {t("catParent")}
                <select
                  value={catForm.parent}
                  onChange={(e) => setCatForm((f) => ({ ...f, parent: e.target.value }))}
                >
                  <option value="">{t("catRootOption")}</option>
                  {parentSelectOptions.map((opt) => (
                    <option key={opt.categoryId} value={opt.categoryId}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                {t("catSortOrder")}
                <input
                  type="number"
                  value={catForm.sortOrder}
                  onChange={(e) => setCatForm((f) => ({ ...f, sortOrder: e.target.value }))}
                />
              </label>
              <label className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  checked={catForm.isActive}
                  onChange={(e) => setCatForm((f) => ({ ...f, isActive: e.target.checked }))}
                />
                <span>{t("catIsActive")}</span>
              </label>
              {catFormError && <Notice tone="error">{catFormError}</Notice>}
              <div className={styles.actions}>
                <button type="submit" className={cx(styles.btn, styles.btnPrimary)} disabled={catSaving}>
                  {catSaving && <Loader2 size={14} className={styles.spin} />}
                  {editingCat ? t("catSaveUpdate") : t("catSaveCreate")}
                </button>
                {editingCat && (
                  <button type="button" className={styles.btn} onClick={() => startCreateCategory()} disabled={catSaving}>
                    {t("cancel")}
                  </button>
                )}
              </div>
            </form>
          </div>
        </>
      )}

      {activeTab === "skills" && (
        <>
          {skillNotice && <Notice tone={skillNotice.tone}>{skillNotice.text}</Notice>}

          <FilterBar
            onReset={() => {
              setSkillQuery("");
              setSkillStatus("ALL");
            }}
          >
            <label className={styles.field}>
              {t("search")}
              <input
                value={skillQuery}
                onChange={(e) => setSkillQuery(e.target.value)}
                placeholder={t("skillSearchPlaceholder")}
              />
            </label>
            <label className={styles.field}>
              {t("catFilterStatus")}
              <select value={skillStatus} onChange={(e) => setSkillStatus(e.target.value as StatusFilter)}>
                <option value="ALL">{t("all")}</option>
                <option value="ACTIVE">{t("catStatusActive")}</option>
                <option value="INACTIVE">{t("catStatusInactive")}</option>
              </select>
            </label>
          </FilterBar>

          <div className={styles.split}>
            <div className={styles.card}>
              <ListState
                loading={skillsList.loading}
                error={skillsList.error}
                empty={!skillsList.loading && !skillsList.error && filteredSkills.length === 0}
                onRetry={skillsList.reload}
              />
              {!skillsList.loading && !skillsList.error && filteredSkills.length === 0 && skillsList.items.length > 0 && (
                <p className={styles.metaHint}>{t("skillNoMatches")}</p>
              )}
              {!skillsList.loading && !skillsList.error && filteredSkills.length > 0 && (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th scope="col">{t("skillColName")}</th>
                        <th scope="col">{t("skillColDescription")}</th>
                        <th scope="col">{t("skillColStatus")}</th>
                        <th scope="col">{t("skillColCreated")}</th>
                        <th scope="col">{t("skillColActions")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredSkills.map((skill) => {
                        const active = skill.isActive !== false;
                        return (
                          <tr key={skill.skillId}>
                            <td>
                              <div className={styles.cellMain}>{skill.name}</div>
                              <div className={styles.cellSub}>/{skill.slug}</div>
                            </td>
                            <td>{skill.description || "—"}</td>
                            <td>
                              <span className={cx(styles.badge, active ? styles.badgeSuccess : styles.badgeDanger)}>
                                {active ? t("catStatusActive") : t("catStatusInactive")}
                              </span>
                            </td>
                            <td>{formatDate(skill.createdAt, locale)}</td>
                            <td>
                              <div className={styles.actions}>
                                <button
                                  type="button"
                                  className={styles.btn}
                                  onClick={() => startEditSkill(skill)}
                                  aria-label={t("skillEditAria", { name: skill.name })}
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  className={cx(styles.btn, active ? undefined : styles.btnSuccess)}
                                  onClick={() => openToggleSkill(skill)}
                                  aria-label={t("skillToggleActiveAria", { name: skill.name })}
                                  title={active ? t("catStatusInactive") : t("catStatusActive")}
                                >
                                  <Power size={14} />
                                </button>
                                <button
                                  type="button"
                                  className={cx(styles.btn, styles.btnDanger)}
                                  onClick={() => openDeleteSkill(skill)}
                                  aria-label={t("skillDeleteAria", { name: skill.name })}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <form className={cx(styles.card, styles.cardPad, styles.form)} onSubmit={submitSkill}>
              <h2 className={styles.dialogTitle}>
                {editingSkill ? t("skillFormEdit", { name: editingSkill.name }) : t("skillFormCreate")}
              </h2>
              <label className={styles.field}>
                {t("skillName")}
                <input
                  value={skillForm.name}
                  maxLength={80}
                  onChange={(e) => {
                    const name = e.target.value;
                    setSkillForm((f) => ({
                      ...f,
                      name,
                      slug: skillSlugTouched ? f.slug : slugifyCatalogText(name),
                    }));
                  }}
                  required
                />
              </label>
              <label className={styles.field}>
                {t("skillSlug")}
                <input
                  value={skillForm.slug}
                  maxLength={100}
                  onChange={(e) => {
                    setSkillSlugTouched(true);
                    setSkillForm((f) => ({ ...f, slug: e.target.value }));
                  }}
                  required
                />
              </label>
              <label className={styles.field}>
                {t("skillDescription")}
                <textarea
                  rows={3}
                  maxLength={255}
                  value={skillForm.description}
                  onChange={(e) => setSkillForm((f) => ({ ...f, description: e.target.value }))}
                />
              </label>
              <label className={styles.field}>
                {t("skillReason")}
                <textarea
                  required
                  rows={2}
                  maxLength={500}
                  value={skillForm.reason}
                  placeholder={t("skillReasonPlaceholder")}
                  onChange={(e) => setSkillForm((f) => ({ ...f, reason: e.target.value }))}
                />
              </label>
              <label className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  checked={skillForm.isActive}
                  onChange={(e) => setSkillForm((f) => ({ ...f, isActive: e.target.checked }))}
                />
                <span>{t("skillIsActive")}</span>
              </label>
              {skillFormError && <Notice tone="error">{skillFormError}</Notice>}
              <div className={styles.actions}>
                <button type="submit" className={cx(styles.btn, styles.btnPrimary)} disabled={skillSaving}>
                  {skillSaving && <Loader2 size={14} className={styles.spin} />}
                  {editingSkill ? t("skillSaveUpdate") : t("skillSaveCreate")}
                </button>
                {editingSkill && (
                  <button type="button" className={styles.btn} onClick={startCreateSkill} disabled={skillSaving}>
                    {t("cancel")}
                  </button>
                )}
              </div>
            </form>
          </div>
        </>
      )}

      {deletingCat && (
        <ConfirmDialog
          title={t("catDeleteTitle", { name: deletingCat.name })}
          body={
            <div className={styles.inUseBox}>
              <p>{t("catDeleteBody")}</p>
              {catDeleteError && <Notice tone="error">{catDeleteError}</Notice>}
              {catDeleteInUse && (
                <>
                  <p className={styles.metaHint}>
                    {deletingCat.isActive === false ? t("catAlreadyInactiveHint") : t("catInUseHint")}
                  </p>
                  {deletingCat.isActive !== false && (
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={cx(styles.btn, styles.btnPrimary)}
                        disabled={catDeleteBusy}
                        onClick={() => void deactivateInUseCategory()}
                      >
                        {catDeleteBusy && <Loader2 size={14} className={styles.spin} />}
                        {t("catDeactivateInstead")}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          }
          confirmLabel={t("catDeleteConfirm")}
          danger
          busy={catDeleteBusy}
          disabled={catDeleteInUse}
          onConfirm={() => void confirmDeleteCategory()}
          onCancel={closeDeleteCategory}
        />
      )}

      {togglingSkill && (
        <ConfirmDialog
          title={t("skillToggleActiveAria", { name: togglingSkill.name })}
          body={
            <div className={styles.inUseBox}>
              <label className={styles.field}>
                {t("skillReason")}
                <textarea
                  required
                  rows={2}
                  maxLength={500}
                  value={skillToggleReason}
                  disabled={skillToggleBusy}
                  placeholder={t("skillReasonPlaceholder")}
                  onChange={(e) => setSkillToggleReason(e.target.value)}
                />
              </label>
              {skillToggleError && <Notice tone="error">{skillToggleError}</Notice>}
            </div>
          }
          confirmLabel={t("confirm")}
          busy={skillToggleBusy}
          disabled={!skillToggleReason.trim()}
          onConfirm={() => void confirmToggleSkillActive()}
          onCancel={closeToggleSkill}
        />
      )}

      {deletingSkill && (
        <ConfirmDialog
          title={t("skillDeleteTitle", { name: deletingSkill.name })}
          body={
            <div className={styles.inUseBox}>
              <p>{t("skillDeleteBody")}</p>
              <label className={styles.field}>
                {t("skillDeleteReasonLabel")}
                <textarea
                  required
                  rows={2}
                  maxLength={500}
                  value={skillDeleteReason}
                  disabled={skillDeleteBusy}
                  placeholder={t("skillReasonPlaceholder")}
                  onChange={(e) => setSkillDeleteReason(e.target.value)}
                />
              </label>
              {skillDeleteError && <Notice tone="error">{skillDeleteError}</Notice>}
            </div>
          }
          confirmLabel={t("skillDeleteConfirm")}
          danger
          busy={skillDeleteBusy}
          disabled={!skillDeleteReason.trim()}
          onConfirm={() => void confirmDeleteSkill()}
          onCancel={closeDeleteSkill}
        />
      )}
    </>
  );
}
