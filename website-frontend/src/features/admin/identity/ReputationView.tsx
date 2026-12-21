"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { DataTable } from "@/components/ui/DataTable";
import { apiErrorMessage } from "@/lib/api/errors";
import adminApi from "@/marketplace/api/adminApi";
import { useAdmin } from "../AdminShell";
import { groupLabelKeyForSection, sectionLabelKey } from "../adminPolicy";
import { normalizeSearchText, shortCode } from "../adminFilter";
import { AdminAvatar } from "../components/AdminAvatar";
import { formatAdminTimestamp } from "../components/AdminDateCell";
import { AdminDetailPair } from "../components/AdminDetailPair";
import { AdminModal } from "../components/AdminModal";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminPagination } from "../components/AdminPagination";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { CopyIdButton } from "../components/CopyIdButton";
import { ReadOnlyNotice } from "../components/ReadOnlyNotice";
import shared from "../components/AdminShared.module.css";

const PAGE_SIZE = 20;

type AccountRow = {
  providerId: string;
  score: number;
  version?: number;
};

type LedgerEntry = {
  id: string;
  kind: string;
  appliedDelta: number;
  beforeScore: number;
  afterScore: number;
  reason: string;
  sourceKey: string;
  createdAt: string;
};

export default function ReputationView() {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const { role, sessionKey } = useAdmin();

  const [queryText, setQueryText] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<AccountRow | null>(null);
  const [ledgerPage, setLedgerPage] = useState(0);

  const accountsQuery = useQuery({
    queryKey: ["admin", sessionKey, "reputation", page],
    queryFn: async () => (await adminApi.listReputationAccounts({ page, size: PAGE_SIZE }))?.result,
  });

  const ledgerQuery = useQuery({
    queryKey: ["admin", sessionKey, "reputation-ledger", selected?.providerId, ledgerPage],
    enabled: Boolean(selected),
    queryFn: async () =>
      (await adminApi.listReputationLedger(selected!.providerId, { page: ledgerPage, size: 20 }))?.result,
  });

  const rows = useMemo(() => {
    const raw = (accountsQuery.data?.data ?? []) as AccountRow[];
    const q = normalizeSearchText(queryText.trim());
    if (!q) return raw;
    return raw.filter((row) => {
      const fields: Record<string, string> = {
        PROVIDER: `${shortCode("PR", row.providerId)} ${row.providerId}`,
        SCORE: `${row.score} / 100`,
      };
      const keys = columns.length > 0 ? columns : Object.keys(fields);
      return keys.some((key) => normalizeSearchText(fields[key] ?? "").includes(q));
    });
  }, [accountsQuery.data?.data, queryText, columns]);

  const ledgerRows = (ledgerQuery.data?.data ?? []) as LedgerEntry[];

  return (
    <>
      <AdminPageHeader
        breadcrumb={`${t(groupLabelKeyForSection(role, "reputation"))} / ${t(sectionLabelKey(role, "reputation"))}`}
        title={t(sectionLabelKey(role, "reputation"))}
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
            { key: "PROVIDER", label: t("reputation.provider") },
            { key: "SCORE", label: t("reputation.currentScore") },
          ]}
          selectedColumns={columns}
          onColumnsChange={setColumns}
          resetLabel={t("common.reset")}
          onReset={() => {
            setQueryText("");
            setColumns([]);
          }}
        />

        <DataTable
          className={shared.innerTable}
          headers={[
            t("reputation.provider"),
            t("reputation.currentScore"),
            "",
          ]}
          loading={accountsQuery.isPending}
          error={accountsQuery.isError ? apiErrorMessage(accountsQuery.error, (key) => tErr(key)) : null}
          empty={!accountsQuery.isPending && !accountsQuery.isError && rows.length === 0}
          onRetry={() => void accountsQuery.refetch()}
          pagination={
            (accountsQuery.data?.totalElements ?? 0) > 0 ? (
              <AdminPagination
                page={page}
                pageSize={PAGE_SIZE}
                totalPages={accountsQuery.data?.totalPages ?? 1}
                totalElements={accountsQuery.data?.totalElements ?? 0}
                onChange={setPage}
              />
            ) : undefined
          }
        >
          {rows.map((row) => {
            const code = shortCode("PR", row.providerId);
            return (
              <tr
                key={row.providerId}
                className={shared.row}
                onClick={() => {
                  setLedgerPage(0);
                  setSelected(row);
                }}
              >
                <td>
                  <div className={shared.primaryCell}>
                    <AdminAvatar name={code} />
                    <div className={shared.primaryText}>
                      <strong>{code}</strong>
                      <small>{row.providerId}</small>
                    </div>
                  </div>
                </td>
                <td>{row.score} / 100</td>
                <td className={shared.actionCell}>
                  <button
                    type="button"
                    className={shared.rowBtn}
                    aria-label={t("users.view", { name: code })}
                    onClick={(event) => {
                      event.stopPropagation();
                      setLedgerPage(0);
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
              <span>{t("sections.reputation")} · {shortCode("PR", selected.providerId)}</span>
              <CopyIdButton value={selected.providerId} label={t("copyId")} copiedMessage={t("copiedId")} />
            </span>
          ) : ""
        }
      >
        {selected && (
          <div className={shared.stack}>
            <div className={shared.summary}>
              <h2>{shortCode("PR", selected.providerId)}</h2>
              <div className={shared.pairs}>
                <AdminDetailPair label={t("reputation.currentScore")} value={`${selected.score} / 100`} />
              </div>
            </div>

            <section>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>{t("reputation.history")}</h3>
              {ledgerQuery.isError ? (
                <p className={shared.inlineError} role="alert">
                  {apiErrorMessage(ledgerQuery.error, (key) => tErr(key))}
                </p>
              ) : ledgerQuery.isPending ? (
                <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>…</p>
              ) : ledgerRows.length === 0 ? (
                <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>{t("reputation.noHistory")}</p>
              ) : (
                <ol className={shared.reputationList}>
                  {ledgerRows.map((entry) => {
                    const positive = entry.appliedDelta >= 0;
                    return (
                      <li key={entry.id} className={shared.reputationEntry}>
                        <div>
                          <strong>{entry.reason || entry.kind || entry.sourceKey}</strong>
                          <small>{formatAdminTimestamp(entry.createdAt, locale)}</small>
                        </div>
                        <div className={shared.reputationChange}>
                          <Badge tone={positive ? "success" : "danger"}>
                            {positive ? `+${entry.appliedDelta}` : `−${Math.abs(entry.appliedDelta)}`}
                          </Badge>
                          <small>
                            {entry.beforeScore} → {entry.afterScore} / 100
                          </small>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
              {(ledgerQuery.data?.totalElements ?? 0) > 20 && (
                <AdminPagination
                  page={ledgerPage}
                  pageSize={20}
                  totalPages={ledgerQuery.data?.totalPages ?? 1}
                  totalElements={ledgerQuery.data?.totalElements ?? 0}
                  onChange={setLedgerPage}
                />
              )}
            </section>
          </div>
        )}
      </AdminModal>
    </>
  );
}
