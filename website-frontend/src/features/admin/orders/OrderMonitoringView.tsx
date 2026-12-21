"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { DataTable } from "@/components/ui/DataTable";
import { formatVnd } from "@/lib/format";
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
import { ReadOnlyNotice } from "../components/ReadOnlyNotice";
import { OrderDetailModal, type AdminOrderRow } from "./OrderDetailModal";
import shared from "../components/AdminShared.module.css";

const PAGE_SIZE = 10;

export default function OrderMonitoringView() {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const { role, sessionKey } = useAdmin();

  const [queryText, setQueryText] = useState("");
  const [status, setStatus] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<AdminOrderRow | null>(null);

  const dateErrorKey = validateDateRange(from, to);
  const dateError = dateErrorKey ? t(`users.${dateErrorKey}`) : null;

  const listQuery = useQuery({
    queryKey: ["admin", sessionKey, "orders", status, page],
    queryFn: async () => {
      const params: Record<string, string | number> = { page, size: PAGE_SIZE };
      if (status) params.status = status;
      return (await adminApi.listOrders(params))?.result;
    },
  });

  const rows = useMemo(() => {
    const rawRows = (listQuery.data?.data ?? []) as AdminOrderRow[];
    const q = normalizeSearchText(queryText.trim());
    return rawRows.filter((item) => {
      if (!dateError && item.createdAt) {
        const ts = Date.parse(item.createdAt);
        if (from && ts < Date.parse(`${from}T00:00:00`)) return false;
        if (to && ts > Date.parse(`${to}T23:59:59`)) return false;
      }
      if (!q) return true;
      const fields: Record<string, string> = {
        ORDER: `${item.orderId} ${item.orderNumber ?? ""} ${item.title ?? ""}`,
        AMOUNT: String(item.totalAmount ?? ""),
        STATUS: item.orderStatus,
        DATE: item.createdAt ?? "",
      };
      const keys = columns.length > 0 ? columns : Object.keys(fields);
      return keys.some((key) => normalizeSearchText(fields[key] ?? "").includes(q));
    });
  }, [listQuery.data?.data, queryText, columns, from, to, dateError]);

  return (
    <>
      <AdminPageHeader
        breadcrumb={`${t(groupLabelKeyForSection(role, "monitoring"))} / ${t(sectionLabelKey(role, "monitoring"))}`}
        title={t(sectionLabelKey(role, "monitoring"))}
      />

      <ReadOnlyNotice />

      <section className={shared.card}>
        <AdminTableToolbar
          searchAriaLabel={t("common.search")}
          searchPlaceholder={t("common.searchPlaceholder")}
          query={queryText}
          onQueryChange={setQueryText}
          statusAriaLabel={t("users.status")}
          allStatusesLabel={t("common.allStatuses")}
          statusOptions={[
            { value: "PENDING_PAYMENT", label: t("status.PENDING_PAYMENT") },
            { value: "CONFIRMED", label: t("status.CONFIRMED") },
            { value: "IN_PROGRESS", label: t("status.IN_PROGRESS") },
            { value: "DELIVERED", label: t("status.DELIVERED") },
            { value: "COMPLETED", label: t("status.COMPLETED") },
            { value: "CANCELLED", label: t("status.CANCELLED") },
            { value: "DISPUTED", label: t("status.DISPUTED") },
          ]}
          status={status}
          onStatusChange={(val) => {
            setStatus(val);
            setPage(0);
          }}
          columnsLabel={t("common.columns")}
          columnsAriaLabel={t("users.columnsAria")}
          columns={[
            { key: "ORDER", label: t("orders.order") },
            { key: "AMOUNT", label: t("orders.amount") },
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
            t("orders.order"),
            t("orders.amount"),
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
            <tr key={item.orderId} className={shared.row} onClick={() => setSelected(item)}>
              <td>
                <div className={shared.primaryText}>
                  <strong>{item.title || item.orderNumber || shortCode("OD", item.orderId)}</strong>
                  <small>{item.orderNumber || shortCode("OD", item.orderId)}</small>
                </div>
              </td>
              <td>{formatVnd(item.totalAmount ?? 0, locale)}</td>
              <td>
                <AdminStatusBadge status={item.orderStatus} />
              </td>
              <td>
                <AdminDateCell value={item.createdAt} />
              </td>
              <td className={shared.actionCell}>
                <button
                  type="button"
                  className={shared.rowBtn}
                  aria-label={t("users.view", { name: item.orderNumber || item.orderId })}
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

      <OrderDetailModal
        orderId={selected?.orderId ?? null}
        initialOrder={selected}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
