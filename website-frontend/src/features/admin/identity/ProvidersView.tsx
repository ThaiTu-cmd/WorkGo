"use client";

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
import { AdminAvatar } from "../components/AdminAvatar";
import { AdminDateCell } from "../components/AdminDateCell";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminPagination } from "../components/AdminPagination";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { ProviderDetailModal, type AdminProviderRow } from "./ProviderDetailModal";
import shared from "../components/AdminShared.module.css";

const PAGE_SIZE = 10;

export default function ProvidersView() {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const { role, sessionKey } = useAdmin();

  const [queryText, setQueryText] = useState("");
  const [status, setStatus] = useState("PENDING");
  const [columns, setColumns] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<AdminProviderRow | null>(null);

  const dateErrorKey = validateDateRange(from, to);
  const dateError = dateErrorKey ? t(`users.${dateErrorKey}`) : null;

  const listQuery = useQuery({
    queryKey: ["admin", sessionKey, "providers", status, queryText, page],
    queryFn: async () =>
      (await adminApi.listProviders({ status: status || "PENDING", page, size: PAGE_SIZE, query: queryText.trim() }))?.result,
  });

  const rows = useMemo(() => {
    const rawRows = (listQuery.data?.data ?? listQuery.data?.content ?? []) as AdminProviderRow[];
    const q = normalizeSearchText(queryText.trim());
    return rawRows.filter((item) => {
      if (!dateError && item.joinedAt) {
        const ts = Date.parse(item.joinedAt);
        if (from && ts < Date.parse(`${from}T00:00:00`)) return false;
        if (to && ts > Date.parse(`${to}T23:59:59`)) return false;
      }
      if (!q || columns.length === 0) return true;
      const fields: Record<string, string> = {
        USER: `${item.businessName ?? ""} ${item.userId ?? ""} ${shortCode("PR", item.providerProfileId)}`,
        EXPERTISE: `${item.headline ?? ""} ${item.serviceArea ?? ""}`,
        STATUS: item.verificationStatus ?? "",
        DATE: item.joinedAt ?? "",
      };
      return columns.some((key) => normalizeSearchText(fields[key] ?? "").includes(q));
    });
  }, [listQuery.data, queryText, columns, from, to, dateError]);

  const totalElements = listQuery.data?.totalElements ?? rows.length;
  const totalPages = listQuery.data?.totalPages ?? Math.max(1, Math.ceil(totalElements / PAGE_SIZE));

  return (
    <>
      <AdminPageHeader
        breadcrumb={`${t(groupLabelKeyForSection(role, "providers"))} / ${t(sectionLabelKey(role, "providers"))}`}
        title={t(sectionLabelKey(role, "providers"))}
      />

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
          allStatusesLabel={t("status.PENDING")}
          statusOptions={[
            { value: "PENDING", label: t("status.PENDING") },
            { value: "VERIFIED", label: t("status.APPROVED") },
            { value: "REJECTED", label: t("status.REJECTED") },
            { value: "SUSPENDED", label: t("status.SUSPENDED") },
          ]}
          status={status}
          onStatusChange={(val) => {
            setStatus(val || "PENDING");
            setPage(0);
          }}
          columnsLabel={t("common.columns")}
          columnsAriaLabel={t("users.columnsAria")}
          columns={[
            { key: "USER", label: t("providers.application") },
            { key: "EXPERTISE", label: t("providers.expertise") },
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
            setPage(0);
          }}
          onToChange={(val) => {
            setTo(val);
            setPage(0);
          }}
          resetLabel={t("common.reset")}
          onReset={() => {
            setQueryText("");
            setStatus("PENDING");
            setColumns([]);
            setFrom("");
            setTo("");
            setPage(0);
          }}
        />

        <DataTable
          className={shared.innerTable}
          headers={[
            t("providers.application"),
            t("providers.expertise"),
            t("users.status"),
            t("users.time"),
            "",
          ]}
          loading={listQuery.isPending}
          error={listQuery.isError ? apiErrorMessage(listQuery.error, (key) => tErr(key)) : null}
          empty={!listQuery.isPending && !listQuery.isError && rows.length === 0}
          onRetry={() => void listQuery.refetch()}
          pagination={
            totalElements > 0 ? (
              <AdminPagination
                page={page}
                pageSize={PAGE_SIZE}
                totalPages={totalPages}
                totalElements={totalElements}
                onChange={setPage}
              />
            ) : undefined
          }
        >
          {rows.map((item) => {
            const label = item.businessName || shortCode("PR", item.providerProfileId);
            return (
              <tr key={item.providerProfileId} className={shared.row} onClick={() => setSelected(item)}>
                <td>
                  <div className={shared.primaryCell}>
                    <AdminAvatar name={label} />
                    <div className={shared.primaryText}>
                      <strong>{label}</strong>
                      <small>{shortCode("PR", item.providerProfileId)}</small>
                    </div>
                  </div>
                </td>
                <td className={shared.wrapCell}>{item.headline || item.serviceArea || t("common.missing")}</td>
                <td>
                  <AdminStatusBadge status={item.verificationStatus} />
                </td>
                <td>
                  <AdminDateCell value={item.joinedAt} />
                </td>
                <td className={shared.actionCell}>
                  <button
                    type="button"
                    className={shared.rowBtn}
                    aria-label={t("users.view", { name: label })}
                    onClick={(event) => {
                      event.stopPropagation();
                      setSelected(item);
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

      <ProviderDetailModal provider={selected} onClose={() => setSelected(null)} />
    </>
  );
}
