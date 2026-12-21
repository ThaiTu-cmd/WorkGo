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
import { AdminDetailPair } from "../components/AdminDetailPair";
import { AdminModal } from "../components/AdminModal";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminPagination } from "../components/AdminPagination";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminTabs } from "../components/AdminTabs";
import { CopyIdButton } from "../components/CopyIdButton";
import { ReadOnlyNotice } from "../components/ReadOnlyNotice";
import shared from "../components/AdminShared.module.css";

const PAGE_SIZE = 10;

type FinanceTab = "escrow" | "payments" | "top-ups" | "refunds" | "restrictions";
type GenericRow = Record<string, unknown>;

function pickId(row: GenericRow, idx: number): string {
  return String(
    row.escrowAccountId ?? row.paymentId ?? row.topUpId ?? row.refundId ?? row.restrictionId ?? row.id ?? idx,
  );
}

function pickStatus(row: GenericRow): string {
  return String(row.status ?? row.restrictionStatus ?? (row.active ? "ACTIVE" : "RESOLVED"));
}

function pickAmount(row: GenericRow): number | null {
  const raw = row.amount ?? row.heldAmount ?? row.grossAmount ?? row.refundAmount;
  return raw === undefined || raw === null ? null : Number(raw);
}

function pickTime(row: GenericRow): string | null {
  const raw = row.createdAt ?? row.updatedAt ?? row.appliedAt;
  return typeof raw === "string" ? raw : null;
}

export default function EscrowView() {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const { role, sessionKey } = useAdmin();

  const [tab, setTab] = useState<FinanceTab>("escrow");
  const [queryText, setQueryText] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<GenericRow | null>(null);

  const dateErrorKey = validateDateRange(from, to);
  const dateError = dateErrorKey ? t(`users.${dateErrorKey}`) : null;

  const query = useQuery({
    queryKey: ["admin", sessionKey, "finance-ledger", tab, page],
    queryFn: async () => {
      if (tab === "escrow") return (await adminApi.listEscrows({ page, size: PAGE_SIZE }))?.result;
      if (tab === "payments") return (await adminApi.listPayments({ page, size: PAGE_SIZE }))?.result;
      if (tab === "top-ups") return (await adminApi.listTopUps({ page, size: PAGE_SIZE }))?.result;
      if (tab === "refunds") return (await adminApi.listRefunds({ page, size: PAGE_SIZE }))?.result;
      return (await adminApi.listFinancialRestrictions({ page, size: PAGE_SIZE }))?.result;
    },
  });

  const rows = useMemo(() => {
    const raw = (query.data?.data ?? query.data?.content ?? []) as GenericRow[];
    const q = normalizeSearchText(queryText.trim());
    return raw.filter((row, idx) => {
      const time = pickTime(row);
      if (!dateError && time) {
        const ts = Date.parse(time);
        if (from && ts < Date.parse(`${from}T00:00:00`)) return false;
        if (to && ts > Date.parse(`${to}T23:59:59`)) return false;
      }
      if (!q) return true;
      const id = pickId(row, idx);
      const fields: Record<string, string> = {
        ID: `${shortCode("FN", id)} ${id} ${String(row.orderId ?? "")}`,
        AMOUNT: String(pickAmount(row) ?? ""),
        STATUS: pickStatus(row),
        DATE: time ?? "",
      };
      const keys = columns.length > 0 ? columns : Object.keys(fields);
      return keys.some((key) => normalizeSearchText(fields[key] ?? "").includes(q));
    });
  }, [query.data, queryText, columns, from, to, dateError]);

  const selectedId = selected ? pickId(selected, 0) : "";

  return (
    <>
      <AdminPageHeader
        breadcrumb={`${t(groupLabelKeyForSection(role, "escrow"))} / ${t(sectionLabelKey(role, "escrow"))}`}
        title={t(sectionLabelKey(role, "escrow"))}
      />

      <AdminTabs
        tabs={[
          { key: "escrow", label: t("finance.tabEscrow") },
          { key: "payments", label: t("finance.tabPayments") },
          { key: "top-ups", label: t("finance.tabTopUps") },
          { key: "refunds", label: t("finance.tabRefunds") },
          { key: "restrictions", label: t("finance.tabRestrictions") },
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
          searchPlaceholder={t("common.searchPlaceholder")}
          query={queryText}
          onQueryChange={setQueryText}
          columnsLabel={t("common.columns")}
          columnsAriaLabel={t("users.columnsAria")}
          columns={[
            { key: "ID", label: "ID" },
            { key: "AMOUNT", label: t("finance.amount") },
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
            setColumns([]);
            setFrom("");
            setTo("");
            setPage(0);
          }}
        />

        <DataTable
          className={shared.innerTable}
          headers={[t("orders.order"), t("finance.amount"), t("users.status"), t("users.time"), ""]}
          loading={query.isPending}
          error={query.isError ? apiErrorMessage(query.error, (key) => tErr(key)) : null}
          empty={!query.isPending && !query.isError && rows.length === 0}
          onRetry={() => void query.refetch()}
          pagination={
            (query.data?.totalElements ?? 0) > 0 ? (
              <AdminPagination
                page={page}
                pageSize={PAGE_SIZE}
                totalPages={query.data?.totalPages ?? 1}
                totalElements={query.data?.totalElements ?? 0}
                onChange={setPage}
              />
            ) : undefined
          }
        >
          {rows.map((row, idx) => {
            const id = pickId(row, idx);
            const amount = pickAmount(row);
            const time = pickTime(row);
            return (
              <tr key={id} className={shared.row} onClick={() => setSelected(row)}>
                <td>
                  <div className={shared.primaryText}>
                    <strong>{shortCode("FN", id)}</strong>
                    <small>{row.orderId ? shortCode("OD", String(row.orderId)) : id}</small>
                  </div>
                </td>
                <td>{amount !== null ? formatVnd(amount, locale) : t("common.missing")}</td>
                <td>
                  <AdminStatusBadge status={pickStatus(row)} />
                </td>
                <td>
                  <AdminDateCell value={time} />
                </td>
                <td className={shared.actionCell}>
                  <button
                    type="button"
                    className={shared.rowBtn}
                    aria-label={t("users.view", { name: id })}
                    onClick={(event) => {
                      event.stopPropagation();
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
              <span>{t(sectionLabelKey(role, "escrow"))} · {shortCode("FN", selectedId)}</span>
              <CopyIdButton value={selectedId} label={t("copyId")} copiedMessage={t("copiedId")} />
            </span>
          ) : ""
        }
      >
        {selected && (
          <div className={shared.summary}>
            <AdminStatusBadge status={pickStatus(selected)} />
            <h2>{shortCode("FN", selectedId)}</h2>
            <div className={shared.pairs}>
              {Object.entries(selected).map(([key, value]) => (
                <AdminDetailPair
                  key={key}
                  label={key}
                  value={
                    value === null || value === undefined || value === ""
                      ? t("common.missing")
                      : typeof value === "object"
                        ? JSON.stringify(value)
                        : String(value)
                  }
                />
              ))}
            </div>
          </div>
        )}
      </AdminModal>
    </>
  );
}
