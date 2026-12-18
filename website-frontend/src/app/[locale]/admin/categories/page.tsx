"use client";

import { useTranslations as useUiCopy } from 'next-intl';
import { useEffect, useState, type FormEvent } from "react";
import { Loader2, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { adminApi } from "@/components/shell/backend";
import {
  AdminModal,
  ConfirmDialog,
  ListState,
  Notice,
  PageHeader,
  Pagination,
  cx,
  errorMessage,
  formatDate,
  useAdminList,
} from "@/components/admin/ui";
import styles from "@/components/admin/admin.module.css";

type Category = {
  categoryId: string;
  name: string;
  slug?: string;
  description?: string;
  parent?: string | null;
  createdAt?: string;
  children?: { categoryId: string; name: string }[];
};

type Form = { name: string; slug: string; description: string; parent: string };

const EMPTY_FORM: Form = { name: "", slug: "", description: "", parent: "" };

// "Dịch vụ Vệ sinh" -> "dich-vu-ve-sinh"
const slugify = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export default function AdminCategoriesPage() {
  const t = useUiCopy('adminOperations');

  const uiCopy = useUiCopy('ui');

  const list = useAdminList<Category>((page) => adminApi.listCategories({ page, size: 20 }), "categories");
  const [allCategories, setAllCategories] = useState<Category[]>([]);
  const [editing, setEditing] = useState<Category | null>(null);
  // Form chỉ mở khi bấm "Thêm danh mục" hoặc nút sửa (mục 5 góp ý lần 1).
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  // Parent picker options (all categories, not just the current page).
  const loadAll = () =>
    adminApi
      .listCategories({ page: 0, size: 200 })
      .then((res) => setAllCategories(res?.result?.data ?? []))
      .catch(() => setAllCategories([]));

  useEffect(() => {
    loadAll();
  }, []);

  const nameOf = (id?: string | null) => (id ? (allCategories.find((c) => c.categoryId === id)?.name ?? "—") : "—");

  const resetForm = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setSlugTouched(false);
    setFormError(null);
  };

  const startCreate = () => {
    resetForm();
    setFormOpen(true);
  };

  const closeForm = () => {
    resetForm();
    setFormOpen(false);
  };

  const startEdit = (c: Category) => {
    setEditing(c);
    setForm({ name: c.name ?? "", slug: c.slug ?? "", description: c.description ?? "", parent: c.parent ?? "" });
    setSlugTouched(true);
    setFormError(null);
    setFormOpen(true);
  };

  const refresh = () => {
    list.reload();
    loadAll();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const body = {
      name: form.name.trim(),
      slug: form.slug.trim() || slugify(form.name),
      description: form.description.trim(),
      parent: form.parent || null,
    };
    try {
      if (editing) {
        await adminApi.updateCategory(editing.categoryId, body);
        setNotice({ tone: "success", text: uiCopy('ca15793f79c', { p0: (body.name) }) });
      } else {
        await adminApi.createCategory(body);
        setNotice({ tone: "success", text: uiCopy('c056e10473e', { p0: (body.name) }) });
      }
      closeForm();
      refresh();
    } catch (err) {
      // Shown inside the form: the page-level notice is off-screen below the table.
      setFormError(errorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await adminApi.deleteCategory(deleting.categoryId);
      setNotice({ tone: "success", text: uiCopy('cce0eeb4764', { p0: (deleting.name) }) });
      if (editing?.categoryId === deleting.categoryId) closeForm();
      refresh();
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err, t) });
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  };

  // A category cannot be its own parent.
  const parentOptions = allCategories.filter((c) => c.categoryId !== editing?.categoryId);

  return (
    <>
      <PageHeader title={uiCopy('c47c0553c25')} sub={uiCopy('ce2f9c1d86b')}>
        <div className={styles.actions}>
          <button type="button" className={styles.btn} onClick={refresh}>
            <RefreshCw size={14} /> {" "}{uiCopy('c46140fa817')}</button>
          <button type="button" className={cx(styles.btn, styles.btnPrimary)} onClick={startCreate}>
            <Plus size={14} /> {" "}{uiCopy('cc378a9efe2')}</button>
        </div>
      </PageHeader>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <div>
        <div className={styles.card}>
          <ListState loading={list.loading} error={list.error} empty={!list.items.length} onRetry={list.reload} />
          {!list.loading && !list.error && list.items.length > 0 && (
            <>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>{uiCopy('cc8b172595a')}</th>
                      <th>{uiCopy('c2815cce06c')}</th>
                      <th>{uiCopy('c3b6f52aa79')}</th>
                      <th>{uiCopy('cb1415fd531')}</th>
                      <th>{uiCopy('cfc29e7e6df')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.items.map((c) => (
                      <tr key={c.categoryId}>
                        <td>
                          <div className={styles.cellMain}>{c.name}</div>
                          <div className={styles.cellSub}>/{c.slug}</div>
                        </td>
                        <td>{nameOf(c.parent)}</td>
                        <td>{c.children?.length ?? 0}</td>
                        <td>{formatDate(c.createdAt)}</td>
                        <td>
                          <div className={styles.actions}>
                            <button
                              type="button"
                              className={styles.btn}
                              onClick={() => startEdit(c)}
                              aria-label={uiCopy('cd271cc04e0', { p0: (c.name) })}
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              className={cx(styles.btn, styles.btnDanger)}
                              onClick={() => setDeleting(c)}
                              aria-label={uiCopy('cba4492fe10', { p0: (c.name) })}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={list.page}
                totalPages={list.totalPages}
                totalElements={list.totalElements}
                onChange={list.setPage}
              />
            </>
          )}
        </div>

      </div>

      {formOpen && <AdminModal title={editing ? uiCopy('c5f5d34190d', { p0: (editing.name) }) : uiCopy('cc378a9efe2')} busy={saving} onClose={closeForm}>
        <form className={styles.form} onSubmit={submit}>
          <label className={styles.field}>
            {uiCopy('cc8b172595a')}<input
              value={form.name}
              onChange={(e) => {
                const name = e.target.value;
                setForm((f) => ({ ...f, name, slug: slugTouched ? f.slug : slugify(name) }));
              }}
              required
            />
          </label>
          <label className={styles.field}>
            {uiCopy('cd15387ecc6')}<input
              value={form.slug}
              onChange={(e) => {
                setSlugTouched(true);
                setForm((f) => ({ ...f, slug: e.target.value }));
              }}
              required
            />
          </label>
          <label className={styles.field}>
            {uiCopy('c9eca256d0e')}<textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </label>
          <label className={styles.field}>
            {uiCopy('c2815cce06c')}<select value={form.parent} onChange={(e) => setForm((f) => ({ ...f, parent: e.target.value }))}>
              <option value="">{uiCopy('c6a058538cf')}</option>
              {parentOptions.map((c) => (
                <option key={c.categoryId} value={c.categoryId}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          {formError && <Notice tone="error">{formError}</Notice>}
          <div className={styles.actions}>
            <button type="submit" className={cx(styles.btn, styles.btnPrimary)} disabled={saving}>
              {saving && <Loader2 size={14} className={styles.spin} />}
              {editing ? uiCopy('c48ee3bfe58') : uiCopy('c098ccec085')}
            </button>
            <button type="button" className={styles.btn} onClick={closeForm} disabled={saving}>
              {t("cancel")}</button>
          </div>
        </form>
      </AdminModal>}

      {deleting && (
        <ConfirmDialog
          title={uiCopy('c9deb8baffc', { p0: (deleting.name) })}
          body={uiCopy('c1a9809b5b3')}
          confirmLabel={uiCopy('c777195abf3')}
          danger
          busy={busy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  );
}
