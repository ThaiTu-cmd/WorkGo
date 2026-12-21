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
import { AdminTabs } from "../components/AdminTabs";
import { PayoutDetailModal, type PayoutRow } from "./PayoutDetailModal";
import shared from "../components/AdminShared.module.css";

const PAGE_SIZE = 8;

type PayoutGroup = "requested" | "paid" | "failed";

const GROUP_STATUSES: Record<PayoutGroup, readonly string[]> = {
  requested: ["REQUESTED", "PROCESSING", "UNKNOWN"],
  paid: ["PAID"],
  failed: ["FAILED", "CANCELLED"],
};

export default function PayoutsView() {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const { role, sessionKey } = useAdmin();

  const [group, setGroup] = useState<PayoutGroup>("requested");
  const [queryText, setQueryText] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<PayoutRow | null>(null);

  const dateErrorKey = validateDateRange(from, to);
  const dateError = dateErrorKey ? t(`users.${dateErrorKey}`) : null;

  const query = useQuery({
    queryKey: ["admin", sessionKey, "payouts", group],
    queryFn: async () => {
      const statuses = GROUP_STATUSES[group];
      const settled = await Promise.allSettled(statuses.map((status) => adminApi.listPayouts(status)));
      const merged: PayoutRow[] = [];
      for (const item of settled) {
        if (item.status === "fulfilled" && Array.isArray(item.value?.result)) {
          merged.push(...(item.value.result as PayoutRow[]));
        }
      }
      return merged.sort((a, b) => Date.parse(b.createdAt ?? "") - Date.parse(a.createdAt ?? ""));
    },
  });

  const rows = useMemo(() => {
    const raw = query.data ?? [];
    const q = normalizeSearchText(queryText.trim());
    return raw.filter((item) => {
      if (!dateError && item.createdAt) {
        const ts = Date.parse(item.createdAt);
        if (from && ts < Date.parse(`${from}T00:00:00`)) return false;
        if (to && ts > Date.parse(`${to}T23:59:59`)) return false;
      }
      if (!q) return true;
      const fields: Record<string, string> = {
        PAYOUT: `${item.payoutCode ?? ""} ${shortCode("PO", item.payoutId)} ${item.accountName ?? ""}`,
        BANK: `${item.bankCode ?? ""} ${item.accountNumber ?? ""}`,
        AMOUNT: String(item.amount),
        DATE: item.createdAt ?? "",
      };
      const keys = columns.length > 0 ? columns : Object.keys(fields);
      return keys.some((key) => normalizeSearchText(fields[key] ?? "").includes(q));
    });
  }, [query.data, queryText, columns, from, to, dateError]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedRows = rows.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  return (
    <>
      <AdminPageHeader
        breadcrumb={`${t(groupLabelKeyForSection(role, "payouts"))} / ${t(sectionLabelKey(role, "payouts"))}`}
        title={t(sectionLabelKey(role, "payouts"))}
      />

      <AdminTabs
        tabs={[
          { key: "requested", label: t("finance.tabRequested") },
          { key: "paid", label: t("finance.tabPaid") },
          { key: "failed", label: t("finance.tabFailed") },
        ]}
        active={group}
        onChange={(next) => {
          setGroup(next);
          setPage(0);
        }}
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
          columnsLabel={t("common.columns")}
          columnsAriaLabel={t("users.columnsAria")}
          columns={[
            { key: "PAYOUT", label: t("sections.payouts") },
            { key: "BANK", label: t("finance.bank") },
            { key: "AMOUNT", label: t("finance.amount") },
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
            setColumns([]);
            setFrom("");
            setTo("");
            setPage(0);
          }}
        />

        <DataTable
          className={shared.innerTable}
          headers={[
            t("finance.bank"),
            t("finance.amount"),
            t("users.status"),
            t("users.time"),
            "",
          ]}
          loading={query.isPending}
          error={query.isError ? apiErrorMessage(query.error, (key) => tErr(key)) : null}
          empty={!query.isPending && !query.isError && rows.length === 0}
          onRetry={() => void query.refetch()}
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
            <tr key={item.payoutId} className={shared.row} onClick={() => setSelected(item)}>
              <td>
                <div className={shared.primaryText}>
                  <strong>
                    {item.bankCode || t("common.missing")}
                    {item.accountName ? ` · ${item.accountName}` : ""}
                  </strong>
                  <small>{item.payoutCode || shortCode("PO", item.payoutId)}</small>
                </div>
              </td>
              <td>{formatVnd(item.amount, locale)}</td>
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
                  aria-label={t("users.view", { name: item.payoutCode || item.payoutId })}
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

      <PayoutDetailModal payout={selected} onClose={() => setSelected(null)} />
    </>
  );
}
