"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DataTable } from "@/components/ui/DataTable";
import { Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { apiErrorMessage } from "@/lib/api/errors";
import adminApi from "@/marketplace/api/adminApi";
import { submitSupportAction, supportActions } from "@/marketplace/api/orderSupportContract";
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
import { SlideConfirm } from "../components/SlideConfirm";
import { DisputeDetailModal, type DisputeRow } from "./DisputeDetailModal";
import shared from "../components/AdminShared.module.css";

const PAGE_SIZE = 10;

type SupportTab = "disputes" | "input" | "revision" | "preview";

type QueueSupportRow = {
  orderId: string;
  orderNumber?: string;
  orderVersion?: number;
  revisionRequestId?: string;
  expectedVersion?: number;
  id?: string;
  version?: number;
  status?: string;
  reason?: string;
  createdAt?: string;
};

export default function OrderSupportView() {
  const t = useTranslations("admin");
  const tOps = useTranslations("adminOperations");
  const tErr = useTranslations("apiErrors");
  const toast = useToast();
  const queryClient = useQueryClient();
  const { role, sessionKey } = useAdmin();

  const [tab, setTab] = useState<SupportTab>("disputes");
  const [queryText, setQueryText] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);

  const [selectedDispute, setSelectedDispute] = useState<DisputeRow | null>(null);
  const [selectedQueue, setSelectedQueue] = useState<QueueSupportRow | null>(null);
  const [confirmQueueAction, setConfirmQueueAction] = useState<string | null>(null);
  const [queueNote, setQueueNote] = useState("");
  const [sliderOpen, setSliderOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const dateErrorKey = validateDateRange(from, to);
  const dateError = dateErrorKey ? t(`users.${dateErrorKey}`) : null;

  const disputesQuery = useQuery({
    queryKey: ["admin", sessionKey, "disputes", page],
    enabled: tab === "disputes",
    queryFn: async () => (await adminApi.listModerationDisputes(page, { size: PAGE_SIZE }))?.result,
  });

  const inputQuery = useQuery({
    queryKey: ["admin", sessionKey, "input-support", page],
    enabled: tab === "input",
    queryFn: async () => (await adminApi.listInputSupport(page))?.result,
  });

  const revisionQuery = useQuery({
    queryKey: ["admin", sessionKey, "revision-support", page],
    enabled: tab === "revision",
    queryFn: async () => (await adminApi.listRevisionSupport(page))?.result,
  });

  const previewQuery = useQuery({
    queryKey: ["admin", sessionKey, "preview-support", page],
    enabled: tab === "preview",
    queryFn: async () => (await adminApi.listPreviewSupport(page))?.result,
  });

  const queueMutation = useMutation({
    mutationFn: async ({ queue, row, action }: { queue: "input" | "revision" | "preview"; row: QueueSupportRow; action: string }) => {
      if (queue === "preview") {
        return adminApi.closePreviewSupport(row.orderId, row.id!, row.version ?? 0, queueNote.trim());
      }
      return submitSupportAction(adminApi, queue, row, action, queueNote);
    },
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("common.saved") });
      setConfirmQueueAction(null);
      setSelectedQueue(null);
      setQueueNote("");
      setSliderOpen(false);
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, `${tab}-support`] });
    },
    onError: (error) => setActionError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const activeQuery =
    tab === "disputes"
      ? disputesQuery
      : tab === "input"
        ? inputQuery
        : tab === "revision"
          ? revisionQuery
          : previewQuery;

  const disputeRows = useMemo(() => {
    const raw = (disputesQuery.data?.data ?? []) as DisputeRow[];
    const q = normalizeSearchText(queryText.trim());
    return raw.filter((item) => {
      if (statusFilter && item.status.toUpperCase() !== statusFilter) return false;
      if (!dateError && item.createdAt) {
        const ts = Date.parse(item.createdAt);
        if (from && ts < Date.parse(`${from}T00:00:00`)) return false;
        if (to && ts > Date.parse(`${to}T23:59:59`)) return false;
      }
      if (!q) return true;
      const fields: Record<string, string> = {
        ORDER: `${shortCode("DP", item.disputeId)} ${shortCode("OD", item.orderId)} ${item.orderId}`,
        REASON: `${item.reason ?? ""} ${item.caseType ?? ""}`,
        STATUS: item.status,
        DATE: item.createdAt ?? "",
      };
      const keys = columns.length > 0 ? columns : Object.keys(fields);
      return keys.some((key) => normalizeSearchText(fields[key] ?? "").includes(q));
    });
  }, [disputesQuery.data?.data, queryText, statusFilter, columns, from, to, dateError]);

  const queueRows = useMemo(() => {
    const raw = (activeQuery.data?.data ?? []) as QueueSupportRow[];
    const q = normalizeSearchText(queryText.trim());
    return raw.filter((item) => {
      if (!dateError && item.createdAt) {
        const ts = Date.parse(item.createdAt);
        if (from && ts < Date.parse(`${from}T00:00:00`)) return false;
        if (to && ts > Date.parse(`${to}T23:59:59`)) return false;
      }
      if (!q) return true;
      return normalizeSearchText(`${item.orderNumber ?? ""} ${item.orderId} ${item.status ?? ""}`).includes(q);
    });
  }, [activeQuery.data?.data, queryText, from, to, dateError]);

  const supportActionLabel = (action: string) => {
    const key = `supportAction_${action}` as "supportAction_CLOSE";
    return tOps.has(key) ? tOps(key) : action;
  };

  const queueActionsForTab: readonly string[] =
    tab === "preview" ? ["CLOSE"] : tab === "input" || tab === "revision" ? supportActions[tab] : [];

  return (
    <>
      <AdminPageHeader
        breadcrumb={`${t(groupLabelKeyForSection(role, "order-support"))} / ${t(sectionLabelKey(role, "order-support"))}`}
        title={t(sectionLabelKey(role, "order-support"))}
      />

      <AdminTabs
        tabs={[
          { key: "disputes", label: t("orders.tabDisputes") },
          { key: "input", label: t("orders.tabInput") },
          { key: "revision", label: t("orders.tabRevision") },
          { key: "preview", label: t("orders.tabPreview") },
        ]}
        active={tab}
        onChange={(next) => {
          setTab(next);
          setQueryText("");
          setStatusFilter("");
          setColumns([]);
          setFrom("");
          setTo("");
          setPage(0);
        }}
      />

      <section className={shared.card}>
        <AdminTableToolbar
          searchAriaLabel={t("common.search")}
          searchPlaceholder={t("common.searchPlaceholder")}
          query={queryText}
          onQueryChange={setQueryText}
          statusAriaLabel={tab === "disputes" ? t("users.status") : undefined}
          allStatusesLabel={tab === "disputes" ? t("common.allStatuses") : undefined}
          statusOptions={
            tab === "disputes"
              ? [
                  { value: "OPEN", label: t("status.OPEN") },
                  { value: "UNDER_REVIEW", label: t("status.UNDER_REVIEW") },
                  { value: "RESOLVED", label: t("status.RESOLVED") },
                  { value: "REJECTED", label: t("status.REJECTED") },
                ]
              : undefined
          }
          status={statusFilter}
          onStatusChange={setStatusFilter}
          columnsLabel={t("common.columns")}
          columnsAriaLabel={t("users.columnsAria")}
          columns={[
            { key: "ORDER", label: t("orders.order") },
            { key: "REASON", label: t("common.reason") },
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
            setStatusFilter("");
            setColumns([]);
            setFrom("");
            setTo("");
            setPage(0);
          }}
        />

        {tab === "disputes" ? (
          <DataTable
            className={shared.innerTable}
            headers={[
              t("orders.order"),
              t("common.reason"),
              t("users.status"),
              t("users.time"),
              "",
            ]}
            loading={disputesQuery.isPending}
            error={disputesQuery.isError ? apiErrorMessage(disputesQuery.error, (key) => tErr(key)) : null}
            empty={!disputesQuery.isPending && !disputesQuery.isError && disputeRows.length === 0}
            onRetry={() => void disputesQuery.refetch()}
            pagination={
              (disputesQuery.data?.totalElements ?? 0) > 0 ? (
                <AdminPagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  totalPages={disputesQuery.data?.totalPages ?? 1}
                  totalElements={disputesQuery.data?.totalElements ?? 0}
                  onChange={setPage}
                />
              ) : undefined
            }
          >
            {disputeRows.map((item) => (
              <tr key={item.disputeId} className={shared.row} onClick={() => setSelectedDispute(item)}>
                <td>
                  <div className={shared.primaryText}>
                    <strong>{shortCode("DP", item.disputeId)}</strong>
                    <small>{shortCode("OD", item.orderId)}</small>
                  </div>
                </td>
                <td className={shared.wrapCell}>{item.reason || item.caseType || t("common.missing")}</td>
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
                    aria-label={t("users.view", { name: shortCode("DP", item.disputeId) })}
                    onClick={(event) => {
                      event.stopPropagation();
                      setSelectedDispute(item);
                    }}
                  >
                    <ChevronRight size={17} aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <DataTable
            className={shared.innerTable}
            headers={[t("orders.order"), t("users.status"), t("users.time"), ""]}
            loading={activeQuery.isPending}
            error={activeQuery.isError ? apiErrorMessage(activeQuery.error, (key) => tErr(key)) : null}
            empty={!activeQuery.isPending && !activeQuery.isError && queueRows.length === 0}
            onRetry={() => void activeQuery.refetch()}
            pagination={
              (activeQuery.data?.totalElements ?? 0) > 0 ? (
                <AdminPagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  totalPages={activeQuery.data?.totalPages ?? 1}
                  totalElements={activeQuery.data?.totalElements ?? 0}
                  onChange={setPage}
                />
              ) : undefined
            }
          >
            {queueRows.map((item, idx) => (
              <tr
                key={item.id ?? item.revisionRequestId ?? `${item.orderId}-${idx}`}
                className={shared.row}
                onClick={() => {
                  setActionError(null);
                  setQueueNote("");
                  setSelectedQueue(item);
                }}
              >
                <td>
                  <div className={shared.primaryText}>
                    <strong>{item.orderNumber || shortCode("OD", item.orderId)}</strong>
                    <small>{shortCode("OD", item.orderId)}</small>
                  </div>
                </td>
                <td>
                  <AdminStatusBadge status={item.status || "OPEN"} />
                </td>
                <td>
                  <AdminDateCell value={item.createdAt} />
                </td>
                <td className={shared.actionCell}>
                  <button
                    type="button"
                    className={shared.rowBtn}
                    aria-label={t("users.view", { name: item.orderId })}
                    onClick={(event) => {
                      event.stopPropagation();
                      setActionError(null);
                      setQueueNote("");
                      setSelectedQueue(item);
                    }}
                  >
                    <ChevronRight size={17} aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>

      <DisputeDetailModal dispute={selectedDispute} onClose={() => setSelectedDispute(null)} />

      <AdminModal
        open={Boolean(selectedQueue) && !confirmQueueAction}
        onOpenChange={(open) => {
          if (!open) setSelectedQueue(null);
        }}
        title={
          selectedQueue ? (
            <span className={shared.titleRow}>
              <span>{t("sections.order-support")} · {shortCode("OD", selectedQueue.orderId)}</span>
              <CopyIdButton value={selectedQueue.orderId} label={t("copyId")} copiedMessage={t("copiedId")} />
            </span>
          ) : ""
        }
        actions={
          selectedQueue && queueActionsForTab.length > 0 ? (
            <>
              {queueActionsForTab.map((action, idx) => (
                <Button
                  key={action}
                  variant={idx === queueActionsForTab.length - 1 ? "dark" : "secondary"}
                  onClick={() => {
                    setQueueNote("");
                    setActionError(null);
                    setConfirmQueueAction(action);
                  }}
                >
                  {supportActionLabel(action)}
                </Button>
              ))}
            </>
          ) : undefined
        }
      >
        {selectedQueue && (
          <div className={shared.summary}>
            <AdminStatusBadge status={selectedQueue.status || "OPEN"} />
            <h2>{selectedQueue.orderNumber || shortCode("OD", selectedQueue.orderId)}</h2>
            <div className={shared.pairs}>
              <AdminDetailPair label={t("orders.order")} value={shortCode("OD", selectedQueue.orderId)} />
              {selectedQueue.reason && <AdminDetailPair label={t("common.reason")} value={selectedQueue.reason} />}
            </div>
          </div>
        )}
      </AdminModal>

      <AdminModal
        open={Boolean(selectedQueue && confirmQueueAction)}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmQueueAction(null);
            setSliderOpen(false);
            setActionError(null);
          }
        }}
        dismissible={!sliderOpen && !queueMutation.isPending}
        title={confirmQueueAction ? supportActionLabel(confirmQueueAction) : ""}
        actions={
          selectedQueue && confirmQueueAction && tab !== "disputes" ? (
            <>
              <Button
                variant="secondary"
                disabled={queueMutation.isPending}
                onClick={() => setConfirmQueueAction(null)}
              >
                {t("common.cancel")}
              </Button>
              <SlideConfirm
                tone={confirmQueueAction.includes("CANCEL") || confirmQueueAction === "CLOSE" ? "danger" : "positive"}
                buttonVariant="dark"
                triggerLabel={t("common.confirm")}
                sliderLabel={t("common.slideConfirm")}
                disabled={!queueNote.trim()}
                loading={queueMutation.isPending}
                onOpenChange={setSliderOpen}
                onConfirm={() => queueMutation.mutateAsync({ queue: tab, row: selectedQueue, action: confirmQueueAction })}
              />
            </>
          ) : undefined
        }
      >
        {selectedQueue && confirmQueueAction && (
          <div className={shared.stack}>
            <div className={shared.summary}>
              <AdminStatusBadge status={selectedQueue.status || "OPEN"} />
              <h2>{selectedQueue.orderNumber || shortCode("OD", selectedQueue.orderId)}</h2>
            </div>
            <Textarea
              label={t("common.note")}
              required
              rows={3}
              maxLength={1000}
              value={queueNote}
              placeholder={t("common.otherReasonPlaceholder")}
              onChange={(event) => setQueueNote(event.target.value)}
            />
            {actionError && <p className={shared.inlineError} role="alert">{actionError}</p>}
          </div>
        )}
      </AdminModal>
    </>
  );
}
