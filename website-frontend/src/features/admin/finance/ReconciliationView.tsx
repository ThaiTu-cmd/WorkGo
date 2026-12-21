"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DataTable } from "@/components/ui/DataTable";
import { Input, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { formatVnd } from "@/lib/format";
import { apiErrorMessage } from "@/lib/api/errors";
import adminApi from "@/marketplace/api/adminApi";
import { useAdmin } from "../AdminShell";
import { adminHref, groupLabelKeyForSection, sectionLabelKey } from "../adminPolicy";
import { normalizeSearchText, shortCode, validateDateRange } from "../adminFilter";
import { AdminDateCell, formatAdminTimestamp } from "../components/AdminDateCell";
import { AdminDetailPair } from "../components/AdminDetailPair";
import { AdminModal } from "../components/AdminModal";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminPagination } from "../components/AdminPagination";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { CopyIdButton } from "../components/CopyIdButton";
import { SlideConfirm } from "../components/SlideConfirm";
import {
  parseSourceEvidenceJson,
  readSourceEvidenceFile,
  type SourceEvidenceMap,
} from "./sourceEvidence";
import shared from "../components/AdminShared.module.css";

const PAGE_SIZE = 8;

type ReconRow = {
  caseType: string;
  referenceId: string;
  code?: string | null;
  orderId?: string | null;
  amount?: number | null;
  status: string;
  committedSteps?: string[] | null;
  pendingStep?: string | null;
  ledgerTransactionId?: string | null;
  since?: string | null;
};

type ConfirmOp = "RETRY" | "SUCCEEDED" | "FAILED" | null;

export default function ReconciliationView() {
  const t = useTranslations("admin");
  const tOps = useTranslations("adminOperations");
  const tUi = useTranslations("ui");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { role, sessionKey } = useAdmin();

  const [queryText, setQueryText] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);

  const [selected, setSelected] = useState<ReconRow | null>(null);
  const [confirmOp, setConfirmOp] = useState<ConfirmOp>(null);
  const [externalRef, setExternalRef] = useState("");
  const [reason, setReason] = useState("");
  const [evidenceText, setEvidenceText] = useState("");
  const [evidenceMap, setEvidenceMap] = useState<SourceEvidenceMap | null>(null);
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  const [sliderOpen, setSliderOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const dateErrorKey = validateDateRange(from, to);
  const dateError = dateErrorKey ? t(`users.${dateErrorKey}`) : null;

  const query = useQuery({
    queryKey: ["admin", sessionKey, "reconciliation"],
    queryFn: async () => ((await adminApi.listReconciliationCases())?.result ?? []) as ReconRow[],
  });

  const resetEvidence = () => {
    setEvidenceText("");
    setEvidenceMap(null);
    setEvidenceError(null);
  };

  const resolveTopUpMutation = useMutation({
    mutationFn: ({ item, result }: { item: ReconRow; result: "SUCCEEDED" | "FAILED" }) =>
      adminApi.resolveTopUp(item.referenceId, {
        result,
        externalReference: externalRef.trim(),
        reason: reason.trim(),
        sourceEvidence: evidenceMap ?? undefined,
      }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("common.saved") });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "reconciliation"] });
      setConfirmOp(null);
      setSelected(null);
      setExternalRef("");
      setReason("");
      resetEvidence();
      setSliderOpen(false);
    },
    onError: (error) => setActionError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const retrySyncMutation = useMutation({
    mutationFn: (item: ReconRow) => {
      if (!item.orderId) {
        return Promise.reject(new Error("Missing orderId for ORDER_SYNC_FAILED"));
      }
      return adminApi.retryOrderSync(item.orderId, {
        reason: reason.trim() || "RETRY_ORDER_SYNC",
      });
    },
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("common.saved") });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "reconciliation"] });
      setConfirmOp(null);
      setSelected(null);
      setReason("");
      setSliderOpen(false);
    },
    onError: (error) => setActionError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const rows = useMemo(() => {
    const raw = query.data ?? [];
    const q = normalizeSearchText(queryText.trim());
    return raw.filter((item) => {
      if (!dateError && item.since) {
        const ts = Date.parse(item.since);
        if (from && ts < Date.parse(`${from}T00:00:00`)) return false;
        if (to && ts > Date.parse(`${to}T23:59:59`)) return false;
      }
      if (!q) return true;
      const fields: Record<string, string> = {
        CASE: `${item.code ?? ""} ${shortCode("RC", item.referenceId)} ${item.caseType}`,
        AMOUNT: String(item.amount ?? ""),
        STATUS: item.status,
        DATE: item.since ?? "",
      };
      const keys = columns.length > 0 ? columns : Object.keys(fields);
      return keys.some((key) => normalizeSearchText(fields[key] ?? "").includes(q));
    });
  }, [query.data, queryText, columns, from, to, dateError]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedRows = rows.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const normalizedCaseType = selected?.caseType.toUpperCase() ?? "";
  const isTopUp = normalizedCaseType === "TOP_UP_UNKNOWN";
  const isOrderSync = normalizedCaseType === "ORDER_SYNC_FAILED" && Boolean(selected?.orderId);
  const isPayoutCase = normalizedCaseType.startsWith("PAYOUT_");
  const busy = resolveTopUpMutation.isPending || retrySyncMutation.isPending;

  return (
    <>
      <AdminPageHeader
        breadcrumb={`${t(groupLabelKeyForSection(role, "reconciliation"))} / ${t(sectionLabelKey(role, "reconciliation"))}`}
        title={t(sectionLabelKey(role, "reconciliation"))}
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
            { key: "CASE", label: t("sections.reconciliation") },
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
            t("sections.reconciliation"),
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
            <tr
              key={`${item.caseType}-${item.referenceId}`}
              className={shared.row}
              onClick={() => {
                setActionError(null);
                setReason("");
                setExternalRef("");
                setSelected(item);
              }}
            >
              <td>
                <div className={shared.primaryText}>
                  <strong>{item.code || shortCode("RC", item.referenceId)}</strong>
                  <small>{item.caseType}{item.pendingStep ? ` · ${item.pendingStep}` : ""}</small>
                </div>
              </td>
              <td>{item.amount != null ? formatVnd(item.amount, locale) : t("common.missing")}</td>
              <td>
                <AdminStatusBadge status={item.status} />
              </td>
              <td>
                <AdminDateCell value={item.since} />
              </td>
              <td className={shared.actionCell}>
                <button
                  type="button"
                  className={shared.rowBtn}
                  aria-label={t("users.view", { name: item.code || item.referenceId })}
                  onClick={(event) => {
                    event.stopPropagation();
                    setActionError(null);
                    setReason("");
                    setExternalRef("");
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
        open={Boolean(selected) && !confirmOp}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={
          selected ? (
            <span className={shared.titleRow}>
              <span>{t("sections.reconciliation")} · {selected.code || shortCode("RC", selected.referenceId)}</span>
              <CopyIdButton value={selected.referenceId} label={t("copyId")} copiedMessage={t("copiedId")} />
            </span>
          ) : ""
        }
        actions={
          selected ? (
            isTopUp ? (
              <>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setReason("");
                    setExternalRef("");
                    resetEvidence();
                    setActionError(null);
                    setConfirmOp("FAILED");
                  }}
                >
                  {tOps("gatewayFailed")}
                </Button>
                <Button
                  variant="dark"
                  onClick={() => {
                    setReason("");
                    setExternalRef("");
                    resetEvidence();
                    setActionError(null);
                    setConfirmOp("SUCCEEDED");
                  }}
                >
                  {tOps("gatewaySuccess")}
                </Button>
              </>
            ) : isOrderSync ? (
              <Button
                variant="dark"
                onClick={() => {
                  setReason("");
                  setActionError(null);
                  setConfirmOp("RETRY");
                }}
              >
                {t("finance.retrySync")}
              </Button>
            ) : isPayoutCase ? (
              <Link
                href={adminHref(locale, "payouts")}
                className={shared.inlineLink}
                onClick={() => setSelected(null)}
              >
                {t("sections.payouts")}
              </Link>
            ) : undefined
          ) : undefined
        }
      >
        {selected && (
          <div className={shared.summary}>
            <AdminStatusBadge status={selected.status} />
            <h2>{selected.code || shortCode("RC", selected.referenceId)}</h2>
            <div className={shared.pairs}>
              <AdminDetailPair label={t("finance.feeType")} value={selected.caseType} />
              <AdminDetailPair label={t("finance.reference")} value={shortCode("RC", selected.referenceId)} />
              <AdminDetailPair
                label={t("orders.order")}
                value={selected.orderId ? shortCode("OD", selected.orderId) : t("common.missing")}
              />
              <AdminDetailPair
                label={t("finance.amount")}
                value={selected.amount != null ? formatVnd(selected.amount, locale) : t("common.missing")}
              />
              <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(selected.since, locale)} />
            </div>
          </div>
        )}
      </AdminModal>

      <AdminModal
        open={Boolean(selected && confirmOp)}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmOp(null);
            setSliderOpen(false);
            setActionError(null);
          }
        }}
        dismissible={!sliderOpen && !busy}
        title={
          confirmOp === "RETRY"
            ? t("finance.retrySync")
            : confirmOp === "FAILED"
              ? tOps("gatewayFailed")
              : confirmOp === "SUCCEEDED"
                ? tOps("gatewaySuccess")
                : ""
        }
        actions={
          selected && confirmOp ? (
            <>
              <Button variant="secondary" disabled={busy} onClick={() => setConfirmOp(null)}>
                {t("common.cancel")}
              </Button>
              <SlideConfirm
                tone={confirmOp === "FAILED" ? "danger" : "positive"}
                buttonVariant="dark"
                triggerLabel={t("common.confirm")}
                sliderLabel={confirmOp === "FAILED" ? t("common.slideDanger") : t("common.slideConfirm")}
                disabled={
                  confirmOp !== "RETRY" && (!externalRef.trim() || !reason.trim() || !evidenceMap)
                }
                loading={busy}
                onOpenChange={setSliderOpen}
                onConfirm={() => {
                  if (confirmOp === "RETRY") return retrySyncMutation.mutateAsync(selected);
                  return resolveTopUpMutation.mutateAsync({ item: selected, result: confirmOp });
                }}
              />
            </>
          ) : undefined
        }
      >
        {selected && confirmOp && (
          <div className={shared.stack}>
            <div className={shared.summary}>
              <AdminStatusBadge status={selected.status} />
              <h2>{selected.code || shortCode("RC", selected.referenceId)}</h2>
              <div className={shared.pairs}>
                <AdminDetailPair
                  label={t("finance.amount")}
                  value={selected.amount != null ? formatVnd(selected.amount, locale) : t("common.missing")}
                />
                <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(selected.since, locale)} />
              </div>
            </div>

            {confirmOp !== "RETRY" && (
              <>
                <Input
                  label={t("finance.reference")}
                  required
                  value={externalRef}
                  onChange={(event) => setExternalRef(event.target.value)}
                />
                <div className={shared.stack}>
                  <label style={{ fontSize: 13, fontWeight: 600 }}>
                    {t("finance.sourceEvidence")} ({tUi("c1e2f14a857")})
                    <input
                      type="file"
                      accept="application/json,.json"
                      style={{ display: "block", marginTop: 6 }}
                      onChange={async (event) => {
                        const file = event.target.files?.[0];
                        if (!file) {
                          resetEvidence();
                          return;
                        }
                        const parsed = await readSourceEvidenceFile(file);
                        if (!parsed) {
                          setEvidenceMap(null);
                          setEvidenceError(tErr("3506"));
                        } else {
                          setEvidenceMap(parsed);
                          setEvidenceText(JSON.stringify(parsed));
                          setEvidenceError(null);
                        }
                      }}
                    />
                  </label>
                  <Textarea
                    label={t("finance.sourceEvidence")}
                    required
                    rows={3}
                    value={evidenceText}
                    placeholder='{"vnp_TxnRef":"...","vnp_SecureHash":"..."}'
                    onChange={(event) => {
                      const next = event.target.value;
                      setEvidenceText(next);
                      if (!next.trim()) {
                        setEvidenceMap(null);
                        setEvidenceError(null);
                        return;
                      }
                      const parsed = parseSourceEvidenceJson(next);
                      setEvidenceMap(parsed);
                      setEvidenceError(parsed ? null : tErr("3506"));
                    }}
                  />
                  {evidenceError && <p className={shared.inlineError} role="alert">{evidenceError}</p>}
                </div>
              </>
            )}

            <Textarea
              label={t("common.reason")}
              required={confirmOp !== "RETRY"}
              rows={2}
              maxLength={1000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />

            {actionError && <p className={shared.inlineError} role="alert">{actionError}</p>}
          </div>
        )}
      </AdminModal>
    </>
  );
}
