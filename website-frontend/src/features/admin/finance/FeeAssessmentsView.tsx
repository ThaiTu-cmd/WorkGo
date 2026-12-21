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
import { AdminDateCell, formatAdminTimestamp } from "../components/AdminDateCell";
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

const PAGE_SIZE = 8;

type FeeAssessmentRow = {
  feeAssessmentId: string;
  orderId?: string | null;
  feeType: string;
  chargedParty?: string | null;
  amount: number;
  collectedAmount?: number;
  outstandingAmount?: number;
  status: string;
  createdAt?: string | null;
};

export default function FeeAssessmentsView() {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const { role, sessionKey } = useAdmin();

  const [status, setStatus] = useState("OUTSTANDING");
  const [queryText, setQueryText] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<FeeAssessmentRow | null>(null);

  const dateErrorKey = validateDateRange(from, to);
  const dateError = dateErrorKey ? t(`users.${dateErrorKey}`) : null;

  const query = useQuery({
    queryKey: ["admin", sessionKey, "fee-assessments", status],
    queryFn: async () => ((await adminApi.listFeeAssessments(status))?.result ?? []) as FeeAssessmentRow[],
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
        ORDER: `${item.orderId ? shortCode("OD", item.orderId) : shortCode("FA", item.feeAssessmentId)} ${item.chargedParty ?? ""}`,
        FEE_TYPE: item.feeType,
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
        breadcrumb={`${t(groupLabelKeyForSection(role, "fees"))} / ${t(sectionLabelKey(role, "fees"))}`}
        title={t(sectionLabelKey(role, "fees"))}
      />

      <AdminTabs
        tabs={[
          { key: "OUTSTANDING", label: t("status.OUTSTANDING") },
          { key: "PARTIALLY_COLLECTED", label: t("status.PARTIALLY_COLLECTED") },
          { key: "COLLECTED", label: t("status.COLLECTED") },
          { key: "WAIVED", label: t("status.WAIVED") },
        ]}
        active={status}
        onChange={(next) => {
          setStatus(next);
          setPage(0);
        }}
      />

      <ReadOnlyNotice />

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
            { key: "ORDER", label: t("orders.order") },
            { key: "FEE_TYPE", label: t("finance.feeType") },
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
            t("orders.order"),
            t("finance.feeType"),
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
            <tr key={item.feeAssessmentId} className={shared.row} onClick={() => setSelected(item)}>
              <td>
                <div className={shared.primaryText}>
                  <strong>{item.orderId ? shortCode("OD", item.orderId) : shortCode("FA", item.feeAssessmentId)}</strong>
                  <small>{shortCode("FA", item.feeAssessmentId)}</small>
                </div>
              </td>
              <td>{item.feeType}</td>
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
                  aria-label={t("users.view", { name: shortCode("FA", item.feeAssessmentId) })}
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

      <AdminModal
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={
          selected ? (
            <span className={shared.titleRow}>
              <span>{t("sections.fees")} · {shortCode("FA", selected.feeAssessmentId)}</span>
              <CopyIdButton value={selected.feeAssessmentId} label={t("copyId")} copiedMessage={t("copiedId")} />
            </span>
          ) : ""
        }
      >
        {selected && (
          <div className={shared.summary}>
            <AdminStatusBadge status={selected.status} />
            <h2>{selected.orderId ? shortCode("OD", selected.orderId) : shortCode("FA", selected.feeAssessmentId)}</h2>
            <div className={shared.pairs}>
              <AdminDetailPair label={t("finance.feeType")} value={selected.feeType} />
              <AdminDetailPair label={t("finance.amount")} value={formatVnd(selected.amount, locale)} />
              <AdminDetailPair label={t("overview.collected")} value={formatVnd(selected.collectedAmount ?? 0, locale)} />
              <AdminDetailPair label={t("overview.outstanding")} value={formatVnd(selected.outstandingAmount ?? 0, locale)} />
              {selected.chargedParty && <AdminDetailPair label={t("providers.user")} value={selected.chargedParty} />}
              <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(selected.createdAt, locale)} />
            </div>
          </div>
        )}
      </AdminModal>
    </>
  );
}
