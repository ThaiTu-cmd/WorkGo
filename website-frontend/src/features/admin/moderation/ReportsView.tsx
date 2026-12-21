"use client";

import { inAdminRange } from "../adminData";
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { DataTable } from "@/components/ui/DataTable";
import { apiErrorMessage } from "@/lib/api/errors";
import adminApi from "@/marketplace/api/adminApi";
import { useAdmin } from "../AdminShell";
import { groupLabelKeyForSection, sectionLabelKey } from "../adminPolicy";
import { normalizeSearchText, shortCode, validateDateRange } from "../adminFilter";
import { AdminDateCell } from "../components/AdminDateCell";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminPagination } from "../components/AdminPagination";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { ReportResolutionModal, type ReportRow } from "./ReportResolutionModal";
import shared from "../components/AdminShared.module.css";

const PAGE_SIZE = 10;

export default function ReportsView() {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const { role, sessionKey } = useAdmin();

  const [queryText, setQueryText] = useState("");
  const [status, setStatus] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<ReportRow | null>(null);

  const dateErrorKey = validateDateRange(from, to);
  const dateError = dateErrorKey ? t(`users.${dateErrorKey}`) : null;

  const listQuery = useQuery({
    queryKey: ["admin", sessionKey, "mod-reports", status, page],
    refetchInterval: (query) => query.state.data?.data?.some(
      (row: ReportRow) => row.moderationStatus === "PENDING",
    ) ? 10_000 : false,
    queryFn: async () => {
      const params: Record<string, string | number> = { size: PAGE_SIZE };
      if (status) params.status = status;
      return (await adminApi.listModerationReports(page, params))?.result;
    },
  });

  const rows = useMemo(() => {
    const rawRows = (listQuery.data?.data ?? []) as ReportRow[];
    const q = normalizeSearchText(queryText.trim());
    return rawRows.filter((item) => {
      if (!dateError && item.createdAt) {
        const ts = Date.parse(item.createdAt);
        if (!inAdminRange(ts, from, to)) return false;
      }
      if (!q) return true;
      const fields: Record<string, string> = {
        TARGET: `${item.targetType} ${shortCode("RP", item.reportId)} ${item.reportId}`,
        REASON: `${item.reason} ${item.description ?? ""}`,
        DATE: item.createdAt ?? "",
      };
      const keys = columns.length > 0 ? columns : Object.keys(fields);
      return keys.some((key) => normalizeSearchText(fields[key] ?? "").includes(q));
    });
  }, [listQuery.data?.data, queryText, columns, from, to, dateError]);

  return (
    <>
      <AdminPageHeader
        breadcrumb={`${t(groupLabelKeyForSection(role, "reports"))} / ${t(sectionLabelKey(role, "reports"))}`}
        title={t(sectionLabelKey(role, "reports"))}
      />

      <section className={shared.card}>
        <AdminTableToolbar
          searchAriaLabel={t("common.search")}
          searchPlaceholder={t("common.searchPlaceholder")}
          query={queryText}
          onQueryChange={setQueryText}
          statusAriaLabel={t("users.status")}
          allStatusesLabel={t("common.allStatuses")}
          statusOptions={[
            { value: "PENDING", label: t("status.PENDING") },
            { value: "REVIEWING", label: t("status.REVIEWING") },
            { value: "RESOLVED", label: t("status.RESOLVED") },
            { value: "REJECTED", label: t("status.REJECTED") },
          ]}
          status={status}
          onStatusChange={(val) => {
            setStatus(val);
            setPage(0);
          }}
          columnsLabel={t("common.columns")}
          columnsAriaLabel={t("users.columnsAria")}
          columns={[
            { key: "TARGET", label: t("reports.target") },
            { key: "REASON", label: t("reports.violation") },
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
          onFromChange={setFrom}
          onToChange={setTo}
          resetLabel={t("common.reset")}
          onReset={() => {
            setQueryText("");
            setStatus("");
            setColumns([]);
            setFrom("");
            setTo("");
            setPage(0);
          }}
        />

        <DataTable
          className={shared.innerTable}
          headers={[
            t("reports.target"),
            t("reports.violation"),
            t("users.status"),
            t("users.time"),
            "",
          ]}
          loading={listQuery.isPending}
          error={listQuery.isError ? apiErrorMessage(listQuery.error, (key) => tErr(key)) : null}
          empty={!listQuery.isPending && !listQuery.isError && rows.length === 0}
          onRetry={() => void listQuery.refetch()}
          pagination={
            (listQuery.data?.totalElements ?? 0) > 0 ? (
              <AdminPagination
                page={page}
                pageSize={PAGE_SIZE}
                totalPages={listQuery.data?.totalPages ?? 1}
                totalElements={listQuery.data?.totalElements ?? 0}
                onChange={setPage}
              />
            ) : undefined
          }
        >
          {rows.map((item) => (
            <tr key={item.reportId} className={shared.row} onClick={() => setSelected(item)}>
              <td>
                <div className={shared.primaryText}>
                  <strong>{item.targetType}</strong>
                  <small>{shortCode("RP", item.reportId)}</small>
                </div>
              </td>
              <td className={shared.wrapCell}>{item.reason}</td>
              <td>
                <AdminStatusBadge status={item.status} />
                {item.moderationStatus === "FAILED" && <p>{t("reports.moderationFailed")}</p>}
              </td>
              <td>
                <AdminDateCell value={item.createdAt} />
              </td>
              <td className={shared.actionCell}>
                <button
                  type="button"
                  className={shared.rowBtn}
                  aria-label={t("users.view", { name: item.reason })}
                  onClick={(event) => {
                    event.stopPropagation();
                    setSelected(item);
                  }}
                >
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
              </td>
            </tr>
          ))}
        </DataTable>
      </section>

      <ReportResolutionModal
        report={selected?.moderationStatus === "PENDING"
          ? rows.find((row: ReportRow) => row.reportId === selected.reportId) ?? selected
          : selected}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
