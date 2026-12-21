"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { DataTable } from "@/components/ui/DataTable";
import { apiErrorMessage } from "@/lib/api/errors";
import adminApi from "@/marketplace/api/adminApi";
import { useAdmin } from "../AdminShell";
import { collectPages, supportPageParams } from "../adminData";
import { groupLabelKeyForSection, sectionLabelKey } from "../adminPolicy";
import { normalizeSearchText, shortCode, validateDateRange } from "../adminFilter";
import { AdminDateCell } from "../components/AdminDateCell";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminPagination } from "../components/AdminPagination";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminTabs } from "../components/AdminTabs";
import BroadcastView from "./BroadcastView";
import { SupportCaseModal, type SupportCaseRow } from "./SupportCaseModal";
import shared from "../components/AdminShared.module.css";

const PAGE_SIZE = 8;

type Props = {
  initialTab?: "cases" | "broadcast";
};

export default function SupportCenterView({ initialTab = "cases" }: Props) {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const { role, roles, sessionKey } = useAdmin();
  const hasSystemRole = roles.includes("SUPER_ADMIN");

  const [tab, setTab] = useState<"cases" | "broadcast">(
    initialTab === "broadcast" && hasSystemRole ? "broadcast" : "cases",
  );
  const [queryText, setQueryText] = useState("");
  const [status, setStatus] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<SupportCaseRow | null>(null);

  const dateErrorKey = validateDateRange(from, to);
  const dateError = dateErrorKey ? t(`users.${dateErrorKey}`) : null;

  const listQuery = useQuery({
    queryKey: ["admin", sessionKey, "support-cases", status],
    enabled: tab === "cases",
    queryFn: ({ signal }) => collectPages<SupportCaseRow>(async (page, size) => ({
      data: (await adminApi.listSupportCases(supportPageParams(status, page, size))).result,
    }), signal),
  });

  const rows = useMemo(() => {
    const rawRows = listQuery.data ?? [];
    const q = normalizeSearchText(queryText.trim());
    return rawRows.filter((item) => {
      if (!dateError && item.createdAt) {
        const ts = Date.parse(item.createdAt);
        if (from && ts < Date.parse(`${from}T00:00:00`)) return false;
        if (to && ts > Date.parse(`${to}T23:59:59`)) return false;
      }
      if (!q) return true;
      const fields: Record<string, string> = {
        DETAILS: `${item.description ?? ""} ${shortCode("SP", item.id)} ${item.id}`,
        CONTACT: item.contact ?? "",
        STATUS: item.status ?? "",
        DATE: item.createdAt ?? "",
      };
      const keys = columns.length > 0 ? columns : Object.keys(fields);
      return keys.some((key) => normalizeSearchText(fields[key] ?? "").includes(q));
    });
  }, [listQuery.data, queryText, columns, from, to, dateError]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedRows = rows.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  return (
    <>
      <AdminPageHeader
        breadcrumb={`${t(groupLabelKeyForSection(role, "support"))} / ${t(sectionLabelKey(role, "support"))}`}
        title={t(sectionLabelKey(role, "support"))}
      />

      {hasSystemRole && (
        <AdminTabs
          tabs={[
            { key: "cases" as const, label: t("support.tabCases") },
            { key: "broadcast" as const, label: t("support.tabBroadcast") },
          ]}
          active={tab}
          onChange={(next) => {
            setTab(next);
            setPage(0);
          }}
        />
      )}

      {tab === "broadcast" && hasSystemRole ? (
        <BroadcastView embedded />
      ) : (
        <section className={shared.card}>
          <AdminTableToolbar
            searchAriaLabel={t("common.search")}
            searchPlaceholder={t("common.searchPlaceholder")}
            query={queryText}
            onQueryChange={(val) => {
              setQueryText(val);
              setPage(0);
            }}
            statusAriaLabel={t("users.status")}
            allStatusesLabel={t("common.allStatuses")}
            statusOptions={[
              { value: "OPEN", label: t("status.OPEN") },
              { value: "RECEIVED", label: t("status.RECEIVED") },
              { value: "AWAITING_USER", label: t("status.AWAITING_USER") },
              { value: "ESCALATED", label: t("status.ESCALATED") },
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
              { key: "DETAILS", label: t("support.details") },
              { key: "CONTACT", label: t("support.contact") },
              { key: "STATUS", label: t("users.status") },
              { key: "DATE", label: t("users.time") },
            ]}
            selectedColumns={columns}
            onColumnsChange={(next) => {
              setColumns(next);
              setPage(0);
            }}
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
              t("support.details"),
              t("support.contact"),
              t("users.status"),
              t("users.time"),
              "",
            ]}
            loading={listQuery.isPending}
            error={listQuery.isError ? apiErrorMessage(listQuery.error, (key) => tErr(key)) : null}
            empty={!listQuery.isPending && !listQuery.isError && rows.length === 0}
            onRetry={() => void listQuery.refetch()}
            pagination={
              rows.length > 0 ? (
                <AdminPagination
                  page={safePage}
                  pageSize={PAGE_SIZE}
                  totalPages={totalPages}
                  totalElements={rows.length}
                  onChange={setPage}
                />
              ) : undefined
            }
          >
            {pagedRows.map((item) => (
              <tr key={item.id} className={shared.row} onClick={() => setSelected(item)}>
                <td>
                  <div className={shared.primaryText}>
                    <strong>{item.description}</strong>
                    <small>{shortCode("SP", item.id)}</small>
                  </div>
                </td>
                <td>{item.contact}</td>
                <td>
                  <AdminStatusBadge status={item.status} />
                </td>
                <td>
                  <AdminDateCell value={item.createdAt} />
                </td>
                <td className={shared.actionCell}>
                  <button
                    type="button"
                    className={shared.rowBtn}
                    aria-label={t("users.view", { name: item.contact })}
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
      )}

      <SupportCaseModal item={selected} onClose={() => setSelected(null)} />
    </>
  );
}
