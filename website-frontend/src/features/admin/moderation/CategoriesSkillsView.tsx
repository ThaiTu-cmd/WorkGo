"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DataTable } from "@/components/ui/DataTable";
import { Input, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { apiErrorMessage } from "@/lib/api/errors";
import adminApi from "@/marketplace/api/adminApi";
import { useAdmin } from "../AdminShell";
import { groupLabelKeyForSection, sectionLabelKey } from "../adminPolicy";
import { normalizeSearchText, shortCode, validateDateRange } from "../adminFilter";
import { AdminDateCell, formatAdminTimestamp } from "../components/AdminDateCell";
import { AdminDetailPair } from "../components/AdminDetailPair";
import { AdminModal } from "../components/AdminModal";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminPagination } from "../components/AdminPagination";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminTabs } from "../components/AdminTabs";
import { CopyIdButton } from "../components/CopyIdButton";
import { SlideConfirm } from "../components/SlideConfirm";
import shared from "../components/AdminShared.module.css";

type CatalogTab = "categories" | "skills";

type CatalogItem = {
  id: string;
  name: string;
  slug: string;
  parent?: string | null;
  description?: string | null;
  active: boolean;
  createdAt?: string | null;
};

type BulkItemResult = { id: string; ok: boolean; error?: string | null };

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\u0111/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export default function CategoriesSkillsView() {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { role, sessionKey } = useAdmin();

  const [tab, setTab] = useState<CatalogTab>("categories");
  const [catPage, setCatPage] = useState(0);
  const [queryText, setQueryText] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [inspecting, setInspecting] = useState<CatalogItem | null>(null);
  const [bulkActive, setBulkActive] = useState<boolean | null>(null);
  const [sliderOpen, setSliderOpen] = useState(false);

  const [editing, setEditing] = useState<{
    kind: CatalogTab;
    id?: string;
    parent?: string | null;
    isActive?: boolean;
  } | null>(null);
  const [bulkFailed, setBulkFailed] = useState<{ id: string; name: string; error: string }[]>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const dateErrorKey = validateDateRange(from, to);
  const dateError = dateErrorKey ? t(`users.${dateErrorKey}`) : null;

  const categoriesQuery = useQuery({
    queryKey: ["admin", sessionKey, "categories", catPage],
    enabled: tab === "categories",
    queryFn: async () => (await adminApi.listCategories({ page: catPage, size: 20, includeInactive: true }))?.result,
  });

  const skillsQuery = useQuery({
    queryKey: ["admin", sessionKey, "skills"],
    enabled: tab === "skills",
    queryFn: async () => {
      const res = await adminApi.listSkills({ includeInactive: true });
      const data = res?.result?.data ?? res?.result ?? [];
      return (Array.isArray(data) ? data : []) as Record<string, unknown>[];
    },
  });

  const rawRows = useMemo<CatalogItem[]>(() => {
    if (tab === "categories") {
      const list = (categoriesQuery.data?.data ?? []) as Record<string, unknown>[];
      return list.map((c) => ({
        id: String(c.categoryId ?? ""),
        name: String(c.name ?? ""),
        slug: String(c.slug ?? ""),
        parent: c.parent ? String(c.parent) : null,
        description: c.description ? String(c.description) : null,
        active: c.isActive !== false,
        createdAt: c.createdAt ? String(c.createdAt) : null,
      }));
    }
    return (skillsQuery.data ?? []).map((s) => ({
      id: String(s.skillId ?? ""),
      name: String(s.name ?? ""),
      slug: String(s.slug ?? ""),
      description: s.description ? String(s.description) : null,
      active: s.isActive !== false,
      createdAt: s.createdAt ? String(s.createdAt) : null,
    }));
  }, [tab, categoriesQuery.data, skillsQuery.data]);

  const rows = useMemo(() => {
    const q = normalizeSearchText(queryText.trim());
    return rawRows.filter((row) => {
      if (statusFilter === "ACTIVE" && !row.active) return false;
      if (statusFilter === "INACTIVE" && row.active) return false;
      if (!dateError && row.createdAt) {
        const ts = Date.parse(row.createdAt);
        if (from && ts < Date.parse(`${from}T00:00:00`)) return false;
        if (to && ts > Date.parse(`${to}T23:59:59`)) return false;
      }
      if (!q) return true;
      return normalizeSearchText(`${row.name} ${row.slug} ${row.id}`).includes(q);
    });
  }, [rawRows, queryText, statusFilter, from, to, dateError]);

  const allChecked = rows.length > 0 && rows.every((row) => selectedIds.includes(row.id));
  const toggleAll = () => setSelectedIds(allChecked ? [] : rows.map((row) => row.id));
  const toggleOne = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "categories"] });
    await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "skills"] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const cleanName = name.trim();
      const cleanSlug = slug.trim() || slugify(cleanName);
      if (!cleanName || !cleanSlug) throw new Error(t("users.validationError"));
      if (editing?.kind === "categories") {
        const body = {
          name: cleanName,
          slug: cleanSlug,
          description: description.trim() || undefined,
          parent: editing.id ? (editing.parent ?? null) : null,
        };
        return editing.id ? adminApi.updateCategory(editing.id, body) : adminApi.createCategory(body);
      }
      const skillBody = {
        name: cleanName,
        slug: cleanSlug,
        description: description.trim() || undefined,
        isActive: editing?.isActive ?? true,
        reason: reason.trim() || "CATALOG_UPDATED",
      };
      return editing?.id ? adminApi.updateSkill(editing.id, skillBody) : adminApi.createSkill(skillBody);
    },
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("common.saved") });
      await invalidate();
      setEditing(null);
      setInspecting(null);
      setSliderOpen(false);
      setFormError(null);
    },
    onError: (error) => setFormError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const bulkMutation = useMutation({
    mutationFn: async (active: boolean) => {
      const visibleIds = selectedItems.map((item) => item.id);
      const payload = { ids: visibleIds, active };
      const res = tab === "categories"
        ? await adminApi.bulkCategoryStatus(payload)
        : await adminApi.bulkSkillStatus(payload);
      return (res?.result ?? []) as BulkItemResult[];
    },
    onSuccess: async (results) => {
      const ok = results.filter((item) => item.ok).length;
      const failed = results
        .filter((item) => !item.ok)
        .map((item) => {
          const match = selectedItems.find((row) => row.id === item.id);
          return {
            id: item.id,
            name: match?.name ?? shortCode(prefix, item.id),
            error: item.error || t("common.missing"),
          };
        });
      setBulkFailed(failed);
      toast.show({
        tone: failed.length === 0 ? "success" : "info",
        message: t("categories.bulkResult", { ok, total: results.length }),
      });
      await invalidate();
      setSelectedIds(failed.map((item) => item.id));
      if (failed.length === 0) {
        setBulkActive(null);
      }
      setSliderOpen(false);
    },
    onError: (error) => toast.show({ tone: "danger", message: apiErrorMessage(error, (key) => tErr(key)) }),
  });

  const openEditor = (kind: CatalogTab, row?: CatalogItem) => {
    setFormError(null);
    setName(row?.name ?? "");
    setSlug(row?.slug ?? "");
    setDescription(row?.description ?? "");
    setReason("");
    setInspecting(null);
    setEditing({ kind, id: row?.id, parent: row?.parent ?? null, isActive: row?.active ?? true });
  };

  const selectedItems = rows.filter((row) => selectedIds.includes(row.id));
  const currentQuery = tab === "categories" ? categoriesQuery : skillsQuery;
  const prefix = tab === "categories" ? "CA" : "SK";

  return (
    <>
      <AdminPageHeader
        breadcrumb={`${t(groupLabelKeyForSection(role, "categories"))} / ${t(sectionLabelKey(role, "categories"))}`}
        title={t(sectionLabelKey(role, "categories"))}
        actions={
          <Button
            variant="dark"
            size="sm"
            leftIcon={<Plus size={15} aria-hidden="true" />}
            onClick={() => openEditor(tab)}
          >
            {tab === "categories" ? t("categories.newCategory") : t("categories.newSkill")}
          </Button>
        }
      />

      <AdminTabs
        tabs={[
          { key: "categories", label: t("categories.tabCategories") },
          { key: "skills", label: t("categories.tabSkills") },
        ]}
        active={tab}
        onChange={(next) => {
          setTab(next);
          setSelectedIds([]);
          setQueryText("");
          setStatusFilter("");
        }}
      />

      <section className={shared.card}>
        <AdminTableToolbar
          searchAriaLabel={t("common.search")}
          searchPlaceholder={t("common.searchPlaceholder")}
          query={queryText}
          onQueryChange={(val) => {
            setQueryText(val);
            setSelectedIds([]);
          }}
          statusAriaLabel={t("users.status")}
          allStatusesLabel={t("common.allStatuses")}
          statusOptions={[
            { value: "ACTIVE", label: t("categories.active") },
            { value: "INACTIVE", label: t("categories.inactive") },
          ]}
          status={statusFilter}
          onStatusChange={(val) => {
            setStatusFilter(val);
            setSelectedIds([]);
          }}
          columnsLabel={t("common.columns")}
          columnsAriaLabel={t("users.columnsAria")}
          columns={[
            { key: "NAME", label: tab === "categories" ? t("categories.tabCategories") : t("categories.tabSkills") },
            { key: "STATUS", label: t("users.status") },
            { key: "DATE", label: t("users.time") },
          ]}
          selectedColumns={columns}
          onColumnsChange={setColumns}
          showDateRange
          from={from}
          to={to}
          fromAriaLabel={t("users.fromDate")}
          toAriaLabel={t("users.toDate")}
          dateError={dateError}
          onFromChange={(val) => {
            setFrom(val);
            setSelectedIds([]);
          }}
          onToChange={(val) => {
            setTo(val);
            setSelectedIds([]);
          }}
          resetLabel={t("common.reset")}
          onReset={() => {
            setQueryText("");
            setStatusFilter("");
            setColumns([]);
            setFrom("");
            setTo("");
            setSelectedIds([]);
          }}
        />

        {rows.length > 0 && (
          <div className={shared.bulkBar}>
            <label>
              <input type="checkbox" checked={allChecked} onChange={toggleAll} />
              <span>{t("common.selectAll")}</span>
            </label>
            <button
              type="button"
              className={shared.miniBtn}
              disabled={selectedItems.length === 0}
              onClick={() => {
                setBulkFailed([]);
                setBulkActive(true);
              }}
            >
              {t("common.activate")}
            </button>
            <button
              type="button"
              className={shared.miniBtn}
              disabled={selectedItems.length === 0}
              onClick={() => {
                setBulkFailed([]);
                setBulkActive(false);
              }}
            >
              {t("common.deactivate")}
            </button>
          </div>
        )}

        <DataTable
          className={shared.innerTable}
          headers={[
            tab === "categories" ? t("categories.tabCategories") : t("categories.tabSkills"),
            t("users.status"),
            t("users.time"),
            "",
          ]}
          loading={currentQuery.isPending}
          error={currentQuery.isError ? apiErrorMessage(currentQuery.error, (key) => tErr(key)) : null}
          empty={!currentQuery.isPending && !currentQuery.isError && rows.length === 0}
          onRetry={() => void currentQuery.refetch()}
          pagination={
            tab === "categories" && (categoriesQuery.data?.totalElements ?? 0) > 0 ? (
              <AdminPagination
                page={catPage}
                pageSize={20}
                totalPages={categoriesQuery.data?.totalPages ?? 0}
                totalElements={categoriesQuery.data?.totalElements ?? 0}
                onChange={(nextPage) => {
                  setCatPage(nextPage);
                  setSelectedIds([]);
                }}
              />
            ) : undefined
          }
        >
          {rows.map((row) => (
            <tr key={row.id} className={shared.row} onClick={() => setInspecting(row)}>
              <td>
                <div className={shared.primaryCell}>
                  <input
                    type="checkbox"
                    className={shared.catalogCheck}
                    checked={selectedIds.includes(row.id)}
                    aria-label={row.name}
                    onClick={(event) => event.stopPropagation()}
                    onChange={() => toggleOne(row.id)}
                  />
                  <div className={shared.primaryText}>
                    <strong>{row.name}</strong>
                    <small>{shortCode(prefix, row.id)}</small>
                  </div>
                </div>
              </td>
              <td>
                <AdminStatusBadge status={row.active ? "ACTIVE" : "INACTIVE"} />
              </td>
              <td>
                <AdminDateCell value={row.createdAt} />
              </td>
              <td className={shared.actionCell}>
                <button
                  type="button"
                  className={shared.rowBtn}
                  aria-label={t("users.view", { name: row.name })}
                  onClick={(event) => {
                    event.stopPropagation();
                    setInspecting(row);
                  }}
                >
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
              </td>
            </tr>
          ))}
        </DataTable>
      </section>

      <AdminModal
        open={Boolean(inspecting)}
        onOpenChange={(open) => {
          if (!open) setInspecting(null);
        }}
        title={
          inspecting ? (
            <span className={shared.titleRow}>
              <span>
                {tab === "categories" ? t("categories.tabCategories") : t("categories.tabSkills")} · {shortCode(prefix, inspecting.id)}
              </span>
              <CopyIdButton value={inspecting.id} label={t("copyId")} copiedMessage={t("copiedId")} />
            </span>
          ) : ""
        }
        actions={
          inspecting ? (
            <Button variant="dark" onClick={() => openEditor(tab, inspecting)}>
              {t("common.edit")}
            </Button>
          ) : undefined
        }
      >
        {inspecting && (
          <div className={shared.summary}>
            <AdminStatusBadge status={inspecting.active ? "ACTIVE" : "INACTIVE"} />
            <h2>{inspecting.name}</h2>
            <div className={shared.pairs}>
              <AdminDetailPair label={t("categories.slug")} value={inspecting.slug} />
              <AdminDetailPair label={t("categories.description")} value={inspecting.description || t("common.missing")} />
              <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(inspecting.createdAt, locale)} />
            </div>
          </div>
        )}
      </AdminModal>

      <AdminModal
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(null);
            setSliderOpen(false);
          }
        }}
        dismissible={!sliderOpen && !saveMutation.isPending}
        title={
          editing?.id
            ? t("common.edit")
            : editing?.kind === "categories"
              ? t("categories.newCategory")
              : t("categories.newSkill")
        }
        actions={
          <>
            <Button variant="secondary" disabled={saveMutation.isPending} onClick={() => setEditing(null)}>
              {t("common.cancel")}
            </Button>
            <SlideConfirm
              tone="positive"
              buttonVariant="dark"
              triggerLabel={t("common.confirm")}
              sliderLabel={t("common.slideConfirm")}
              disabled={!name.trim()}
              loading={saveMutation.isPending}
              onOpenChange={setSliderOpen}
              onConfirm={() => saveMutation.mutateAsync()}
            />
          </>
        }
      >
        <div className={shared.stack}>
          <Input
            label={t("categories.name")}
            required
            value={name}
            onChange={(event) => {
              const val = event.target.value;
              setName(val);
              if (!editing?.id) setSlug(slugify(val));
            }}
          />
          <Input label={t("categories.slug")} required value={slug} onChange={(event) => setSlug(event.target.value)} />
          <Textarea label={t("categories.description")} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
          {editing?.kind === "skills" && (
            <Input
              label={t("common.reason")}
              value={reason}
              placeholder={t("common.otherReasonPlaceholder")}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
          {formError && <p className={shared.inlineError} role="alert">{formError}</p>}
        </div>
      </AdminModal>

      <AdminModal
        open={bulkActive !== null}
        onOpenChange={(open) => {
          if (!open) {
            setBulkActive(null);
            setSliderOpen(false);
          }
        }}
        dismissible={!sliderOpen && !bulkMutation.isPending}
        title={bulkActive ? t("common.activate") : t("common.deactivate")}
        actions={
          bulkActive !== null ? (
            <>
              <Button variant="secondary" disabled={bulkMutation.isPending} onClick={() => setBulkActive(null)}>
                {t("common.cancel")}
              </Button>
              <SlideConfirm
                tone={bulkActive ? "positive" : "danger"}
                buttonVariant="dark"
                triggerLabel={t("common.confirm")}
                sliderLabel={bulkActive ? t("common.slideConfirm") : t("common.slideDanger")}
                loading={bulkMutation.isPending}
                onOpenChange={setSliderOpen}
                onConfirm={() => bulkMutation.mutateAsync(bulkActive)}
              />
            </>
          ) : undefined
        }
      >
        <p>{t("common.selectedCount", { count: selectedItems.length })}</p>
        <ul className={shared.bulkList}>
          {selectedItems.map((item) => (
            <li key={item.id}>
              {item.name} <small>{shortCode(prefix, item.id)}</small>
            </li>
          ))}
        </ul>
        {bulkFailed.length > 0 && (
          <ul className={shared.bulkList} role="alert">
            {bulkFailed.map((item) => (
              <li key={item.id} className={shared.inlineError}>
                {item.name} ({shortCode(prefix, item.id)}): {item.error}
              </li>
            ))}
          </ul>
        )}
      </AdminModal>
    </>
  );
}
