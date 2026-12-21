"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DataTable } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { apiErrorMessage } from "@/lib/api/errors";
import adminApi from "@/marketplace/api/adminApi";
import { useAdmin } from "../AdminShell";
import { adminDayStart, collectPages } from "../adminData";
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
import { ColumnPicker } from "../components/ColumnPicker";
import { CopyIdButton } from "../components/CopyIdButton";
import { ReadOnlyNotice } from "../components/ReadOnlyNotice";
import shared from "../components/AdminShared.module.css";

const SOURCES = ["identity", "catalog", "payment", "order", "communication", "job", "trust"] as const;
type Source = (typeof SOURCES)[number];
type AuditTab = Source | "trace";

const SOURCE_LABELS: Record<Source, string> = {
  identity: "Identity",
  catalog: "Catalog",
  payment: "Payment",
  order: "Order",
  communication: "Communication",
  job: "Job",
  trust: "Trust",
};

const PAGE_SIZE = 10;

type AuditRow = {
  adminActionLogId?: string;
  id?: string;
  actorId?: string | null;
  actorRole?: string | null;
  actorRoles?: string | null;
  action?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  reason?: string | null;
  beforeState?: unknown;
  afterState?: unknown;
  correlationId?: string | null;
  traceId?: string | null;
  createdAt?: string | null;
  _source?: Source;
};

function toObject(val: unknown): Record<string, unknown> {
  if (!val) return {};
  if (typeof val === "object" && !Array.isArray(val)) return val as Record<string, unknown>;
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {
      return { value: val };
    }
  }
  return { value: String(val) };
}

function defaultRange() {
  const now = new Date();
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  return {
    from: date.format(weekAgo),
    to: date.format(now),
  };
}

export default function AuditLogView() {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const toast = useToast();
  const { role, sessionKey } = useAdmin();

  const initialDates = useMemo(() => defaultRange(), []);
  const [tab, setTab] = useState<AuditTab>("identity");
  const [queryText, setQueryText] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [from, setFrom] = useState(initialDates.from);
  const [to, setTo] = useState(initialDates.to);
  const [page, setPage] = useState(0);
  const [exporting, setExporting] = useState(false);

  const [selected, setSelected] = useState<AuditRow | null>(null);
  const [changeSearch, setChangeSearch] = useState("");
  const [changeCols, setChangeCols] = useState<string[]>([]);

  const dateErrorKey = validateDateRange(from, to);
  const dateError = dateErrorKey ? t(`users.${dateErrorKey}`) : null;

  const [term, setTerm] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setTerm(queryText.trim()), 350);
    return () => clearTimeout(timer);
  }, [queryText]);

  const searching = Boolean(term);
  const localPaging = tab === "trace" || searching;
  const listQuery = useQuery({
    queryKey: ["admin", sessionKey, "audit", tab, from, to, tab === "trace" ? term : "", localPaging ? "all" : page],
    enabled: !dateError && term === queryText.trim(),
    retry: false,
    queryFn: async ({ signal }) => {
      const params: Record<string, string | number> = { page, size: PAGE_SIZE };
      if (from) params.from = adminDayStart(from);
      if (to) params.to = adminDayStart(to, 1);
      const allPages = (source: Source, correlationId?: string) =>
        collectPages<AuditRow>(async (index, size) => {
          const res = await adminApi.listAuditLogs(source, {
            ...params, page: index, size, ...(correlationId ? { correlationId } : {}),
          });
          return res?.result;
        }, signal, 20);

      if (tab === "trace") {
        const traceTerm = term;
        if (!traceTerm) {
          return { data: [], totalElements: 0, totalPages: 0, failedSources: [] as Source[] };
        }
        const settled = await Promise.allSettled(
          SOURCES.map(async (source) => {
            const items = await allPages(source, traceTerm);
            return items
              .filter((row) => (row.correlationId ?? row.traceId) === traceTerm)
              .map((row) => ({ ...row, _source: source }));
          }),
        );
        const failedSources: Source[] = [];
        const merged: AuditRow[] = [];
        settled.forEach((item, idx) => {
          if (item.status === "fulfilled") merged.push(...item.value);
          else if (item.reason instanceof RangeError) throw item.reason;
          else failedSources.push(SOURCES[idx]);
        });
        merged.sort((a, b) => Date.parse(b.createdAt ?? "") - Date.parse(a.createdAt ?? ""));
        const totalPages = Math.max(1, Math.ceil(merged.length / PAGE_SIZE));
        return { data: merged, totalElements: merged.length, totalPages, failedSources };
      }

      if (searching) {
        const data = await allPages(tab);
        return { data, totalElements: data.length, totalPages: Math.ceil(data.length / PAGE_SIZE), failedSources: [] as Source[] };
      }
      const res = await adminApi.listAuditLogs(tab, params);
      return { ...(res?.result ?? { data: [], totalElements: 0, totalPages: 0 }), failedSources: [] as Source[] };
    },
  });

  const matches = useMemo(() => {
    const rawRows = (listQuery.data?.data ?? []) as AuditRow[];
    if (tab === "trace" || !term) return rawRows;
    const q = normalizeSearchText(term);
    return rawRows.filter((row, idx) => {
      const logId = row.adminActionLogId ?? row.id ?? String(idx);
      const fields: Record<string, string> = {
        ACTOR: `${row.actorId ?? ""} ${row.actorId ? shortCode("US", row.actorId) : ""}`,
        ACTION: `${row.action ?? ""} ${shortCode("AU", logId)} ${row.targetType ?? ""} ${row.targetId ?? ""} ${row.reason ?? ""} ${row.correlationId ?? row.traceId ?? ""}`,
        DATE: row.createdAt ?? "",
      };
      const keys = columns.length > 0 ? columns : Object.keys(fields);
      return keys.some((key) => normalizeSearchText(fields[key] ?? "").includes(q));
    });
  }, [listQuery.data?.data, tab, term, columns]);
  const totalElements = localPaging ? matches.length : listQuery.data?.totalElements ?? 0;
  const rows = localPaging ? matches.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE) : matches;

  const handleExport = async () => {
    if (tab === "trace") return;
    if (!from || !to || dateError) {
      toast.show({ tone: "danger", message: t("audit.exportError") });
      return;
    }
    setExporting(true);
    try {
      const blob = await adminApi.exportAuditLogs(tab, {
        from: adminDayStart(from),
        to: adminDayStart(to, 1),
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `audit-${tab}-${from}-${to}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.show({ tone: "danger", message: apiErrorMessage(error, (key) => tErr(key)) });
    } finally {
      setExporting(false);
    }
  };

  const diffEntries = useMemo(() => {
    if (!selected) return [];
    const before = toObject(selected.beforeState);
    const after = toObject(selected.afterState);
    const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]));
    const term = normalizeSearchText(changeSearch.trim());
    return keys
      .map((field) => ({
        field,
        before: before[field] === undefined ? "—" : typeof before[field] === "object" ? JSON.stringify(before[field]) : String(before[field]),
        after: after[field] === undefined ? "—" : typeof after[field] === "object" ? JSON.stringify(after[field]) : String(after[field]),
      }))
      .filter((entry) => {
        if (!term) return true;
        const fields: Record<string, string> = {
          FIELD: entry.field,
          BEFORE: entry.before,
          AFTER: entry.after,
        };
        const activeCols = changeCols.length > 0 ? changeCols : ["FIELD", "BEFORE", "AFTER"];
        return activeCols.some((key) => normalizeSearchText(fields[key] ?? "").includes(term));
      });
  }, [selected, changeSearch, changeCols]);

  const failedSources = (listQuery.data?.failedSources ?? []) as Source[];
  const selectedLogId = selected ? (selected.adminActionLogId ?? selected.id ?? "") : "";
  const selectedSource: Source = selected?._source ?? (tab === "trace" ? "identity" : tab);

  return (
    <>
      <AdminPageHeader
        breadcrumb={`${t(groupLabelKeyForSection(role, "audit"))} / ${t(sectionLabelKey(role, "audit"))}`}
        title={t(sectionLabelKey(role, "audit"))}
        actions={
          tab !== "trace" ? (
            <Button
              variant="secondary"
              size="sm"
              loading={exporting}
              leftIcon={<Download size={15} aria-hidden="true" />}
              onClick={() => void handleExport()}
            >
              {t("common.exportCsv")}
            </Button>
          ) : undefined
        }
      />

      <AdminTabs
        tabs={[
          ...SOURCES.map((source) => ({ key: source as AuditTab, label: SOURCE_LABELS[source] })),
          { key: "trace" as AuditTab, label: t("audit.traceTab") },
        ]}
        active={tab}
        onChange={(next) => {
          setTab(next);
          setPage(0);
        }}
      />

      <ReadOnlyNotice />

      <section className={shared.card}>
        <AdminTableToolbar
          searchAriaLabel={t("common.search")}
          searchPlaceholder={tab === "trace" ? t("audit.traceId") : t("common.searchPlaceholder")}
          query={queryText}
          onQueryChange={(val) => {
            setQueryText(val);
            setPage(0);
          }}
          columnsLabel={t("common.columns")}
          columnsAriaLabel={t("users.columnsAria")}
          columns={[
            { key: "ACTOR", label: t("audit.actor") },
            { key: "ACTION", label: t("audit.action") },
            { key: "DATE", label: t("users.time") },
          ]}
          selectedColumns={columns}
          onColumnsChange={(next) => { setColumns(next); setPage(0); }}
          showDateRange
          from={from}
          to={to}
          fromAriaLabel={t("users.fromDate")}
          toAriaLabel={t("users.toDate")}
          dateError={dateError}
          onFromChange={(val) => {
            setFrom(val);
            setPage(0);
          }}
          onToChange={(val) => {
            setTo(val);
            setPage(0);
          }}
          resetLabel={t("common.reset")}
          onReset={() => {
            setQueryText("");
            setColumns([]);
            setFrom(initialDates.from);
            setTo(initialDates.to);
            setPage(0);
          }}
        />

        {failedSources.length > 0 && (
          <p className={shared.inlineError} role="alert" style={{ padding: "8px 16px", margin: 0 }}>
            {t("audit.source")}: {failedSources.map((s) => SOURCE_LABELS[s]).join(", ")} ({t("overview.unavailable")})
          </p>
        )}

        <DataTable
          className={shared.innerTable}
          headers={[
            t("audit.actor"),
            t("audit.action"),
            t("users.status"),
            t("users.time"),
            "",
          ]}
          loading={listQuery.isPending}
          error={listQuery.error instanceof RangeError ? t("audit.limit") : listQuery.isError ? apiErrorMessage(listQuery.error, (key) => tErr(key)) : null}
          empty={!listQuery.isPending && !listQuery.isError && rows.length === 0}
          onRetry={() => void listQuery.refetch()}
          pagination={
            totalElements > 0 ? (
              <AdminPagination
                page={page}
                pageSize={PAGE_SIZE}
                totalPages={Math.ceil(totalElements / PAGE_SIZE)}
                totalElements={totalElements}
                onChange={setPage}
              />
            ) : undefined
          }
        >
          {rows.map((row, idx) => {
            const logId = row.adminActionLogId ?? row.id ?? String(idx);
            return (
              <tr
                key={`${row._source ?? tab}-${logId}`}
                className={shared.row}
                onClick={() => {
                  setChangeSearch("");
                  setChangeCols([]);
                  setSelected(row);
                }}
              >
                <td>{row.actorId ? shortCode("US", row.actorId) : t("common.missing")}</td>
                <td>
                  <div className={shared.primaryText}>
                    <strong>{row.action || t("common.missing")}</strong>
                    <small>{shortCode("AU", logId)}</small>
                  </div>
                </td>
                <td>
                  <AdminStatusBadge status="COMPLETE" />
                </td>
                <td>
                  <AdminDateCell value={row.createdAt} />
                </td>
                <td className={shared.actionCell}>
                  <button
                    type="button"
                    className={shared.rowBtn}
                    aria-label={t("users.view", { name: row.action || logId })}
                    onClick={(event) => {
                      event.stopPropagation();
                      setChangeSearch("");
                      setChangeCols([]);
                      setSelected(row);
                    }}
                  >
                    <ChevronRight size={17} aria-hidden="true" />
                  </button>
                </td>
              </tr>
            );
          })}
        </DataTable>
      </section>

      <AdminModal
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={
          selected ? (
            <span className={shared.titleRow}>
              <span>{t("sections.audit")} · {shortCode("AU", selectedLogId)}</span>
              <CopyIdButton
                value={String(selected.correlationId ?? selected.traceId ?? selectedLogId)}
                label={t("copyId")}
                copiedMessage={t("copiedId")}
              />
            </span>
          ) : ""
        }
      >
        {selected && (
          <div className={shared.stack}>
            <div className={shared.summary}>
              <AdminStatusBadge status="COMPLETE" />
              <h2>{selected.action || t("sections.audit")}</h2>
              <div className={shared.pairs}>
                <AdminDetailPair
                  label={t("audit.actor")}
                  value={selected.actorId ? shortCode("US", selected.actorId) : t("common.missing")}
                />
                <AdminDetailPair
                  label={t("users.time")}
                  value={formatAdminTimestamp(selected.createdAt, locale)}
                />
                <AdminDetailPair label={t("audit.source")} value={SOURCE_LABELS[selectedSource]} />
                <AdminDetailPair
                  label={t("audit.roleAtTime")}
                  value={selected.actorRole || selected.actorRoles || t("common.missing")}
                />
                <AdminDetailPair
                  label={t("audit.target")}
                  value={`${selected.targetType ?? "—"} · ${selected.targetId ?? "—"}`}
                />
                {selected.reason && <AdminDetailPair label={t("common.reason")} value={selected.reason} />}
                <AdminDetailPair
                  label={t("audit.traceId")}
                  value={selected.correlationId || selected.traceId || t("common.missing")}
                />
              </div>
            </div>

            <section className={shared.stack}>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>{t("audit.changes")}</h3>
              <div className={shared.choiceRow}>
                <div style={{ flex: "1 1 130px" }}>
                  <Input
                    type="search"
                    aria-label={t("audit.searchChanges")}
                    placeholder={t("audit.searchChanges")}
                    value={changeSearch}
                    onChange={(event) => setChangeSearch(event.target.value)}
                  />
                </div>
                <ColumnPicker
                  label={t("common.columns")}
                  ariaLabel={t("users.columnsAria")}
                  columns={[
                    { key: "FIELD", label: t("audit.field") },
                    { key: "BEFORE", label: t("audit.before") },
                    { key: "AFTER", label: t("audit.after") },
                  ]}
                  selected={changeCols}
                  onChange={setChangeCols}
                />
              </div>

              {diffEntries.length === 0 ? (
                <p style={{ margin: 0, padding: "18px 0", textAlign: "center", fontSize: 13, color: "var(--ink-soft)" }}>
                  {t("common.noMatches")}
                </p>
              ) : (
                <div className={shared.auditChangesWrap}>
                  <table className={shared.auditChangesTable}>
                    <thead>
                      <tr>
                        <th>{t("audit.field")}</th>
                        <th>{t("audit.before")}</th>
                        <th>{t("audit.after")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {diffEntries.map((entry) => (
                        <tr key={entry.field}>
                          <td><strong>{entry.field}</strong></td>
                          <td>{entry.before}</td>
                          <td>{entry.after}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </AdminModal>
    </>
  );
}
