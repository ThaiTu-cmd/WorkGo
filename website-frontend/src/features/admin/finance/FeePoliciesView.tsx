"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DataTable } from "@/components/ui/DataTable";
import { Input, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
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
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { CopyIdButton } from "../components/CopyIdButton";
import { SlideConfirm } from "../components/SlideConfirm";
import shared from "../components/AdminShared.module.css";

type FeePolicyRow = {
  feePolicyVersionId: string;
  versionNo: number;
  successFeeRate: number;
  cancellationFeeRate: number;
  cancellationFeeCap: number;
  effectiveFrom?: string | null;
  active: boolean;
  endedAt?: string | null;
  version?: number;
  reason?: string | null;
  createdAt?: string | null;
};

function displayEffectiveDate(row: FeePolicyRow): string | null {
  if (row.effectiveFrom && Date.parse(row.effectiveFrom) > 86400000) return row.effectiveFrom;
  return row.createdAt ?? row.effectiveFrom ?? null;
}

export default function FeePoliciesView() {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { role, sessionKey } = useAdmin();

  const [queryText, setQueryText] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [selected, setSelected] = useState<FeePolicyRow | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<FeePolicyRow | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [successPct, setSuccessPct] = useState("10");
  const [cancelPct, setCancelPct] = useState("2");
  const [cancelCap, setCancelCap] = useState("100000");
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [sliderOpen, setSliderOpen] = useState(false);

  const dateErrorKey = validateDateRange(from, to);
  const dateError = dateErrorKey ? t(`users.${dateErrorKey}`) : null;

  const query = useQuery({
    queryKey: ["admin", sessionKey, "fee-policies"],
    queryFn: async () => ((await adminApi.listFeeVersions())?.result ?? []) as FeePolicyRow[],
  });

  const allRows = useMemo(() => query.data ?? [], [query.data]);
  const rows = useMemo(() => {
    const q = normalizeSearchText(queryText.trim());
    return allRows.filter((row) => {
      if (statusFilter === "ACTIVE" && !row.active) return false;
      if (statusFilter === "EXPIRED" && row.active) return false;
      const dateStr = displayEffectiveDate(row);
      if (!dateError && dateStr) {
        const ts = Date.parse(dateStr);
        if (from && ts < Date.parse(`${from}T00:00:00`)) return false;
        if (to && ts > Date.parse(`${to}T23:59:59`)) return false;
      }
      if (!q) return true;
      const title = `v${row.versionNo} · ${Number((row.successFeeRate * 100).toFixed(2))}% ${shortCode("FE", row.feePolicyVersionId)}`;
      return normalizeSearchText(title).includes(q);
    });
  }, [allRows, queryText, statusFilter, from, to, dateError]);

  const createMutation = useMutation({
    mutationFn: () => {
      const sRate = Number(successPct);
      const cRate = Number(cancelPct);
      const cap = Number(cancelCap);
      if (!Number.isFinite(sRate) || sRate < 0 || sRate > 50 || !Number.isFinite(cRate) || cRate < 0 || cRate > 50 || !Number.isFinite(cap) || cap < 0) {
        throw new Error(t("users.validationError"));
      }
      return adminApi.createFeeVersion({
        successFeeRate: sRate / 100,
        cancellationFeeRate: cRate / 100,
        cancellationFeeCap: Math.round(cap),
        reason: reason.trim() || "FEE_POLICY_CREATED",
      });
    },
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("finance.policyCreated") });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "fee-policies"] });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "stats"] });
      setCreateOpen(false);
      setReason("");
      setFormError(null);
      setSliderOpen(false);
    },
    onError: (error) => setFormError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const statusMutation = useMutation({
    mutationFn: (row: FeePolicyRow) =>
      adminApi.setFeePolicyStatus(row.feePolicyVersionId, {
        active: !row.active,
        expectedVersion: row.version ?? 0,
        reason: row.active ? "POLICY_DEACTIVATED" : "POLICY_ACTIVATED",
      }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("finance.policyUpdated") });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "fee-policies"] });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "stats"] });
      setConfirmTarget(null);
      setSelected(null);
      setSliderOpen(false);
    },
    onError: (error) => toast.show({ tone: "danger", message: apiErrorMessage(error, (key) => tErr(key)) }),
  });

  const policyTitle = (item: FeePolicyRow) =>
    `v${item.versionNo} · ${Number((item.successFeeRate * 100).toFixed(2))}%`;

  const hasOtherActive = Boolean(
    confirmTarget && !confirmTarget.active && allRows.some((item) => item.active && item.feePolicyVersionId !== confirmTarget.feePolicyVersionId),
  );

  return (
    <>
      <AdminPageHeader
        breadcrumb={`${t(groupLabelKeyForSection(role, "fee-policies"))} / ${t(sectionLabelKey(role, "fee-policies"))}`}
        title={t(sectionLabelKey(role, "fee-policies"))}
        actions={
          <Button
            variant="dark"
            size="sm"
            leftIcon={<Plus size={15} aria-hidden="true" />}
            onClick={() => {
              setFormError(null);
              setCreateOpen(true);
            }}
          >
            {t("finance.newPolicy")}
          </Button>
        }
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
            { value: "ACTIVE", label: t("finance.policyActive") },
            { value: "EXPIRED", label: t("finance.policyExpired") },
          ]}
          status={statusFilter}
          onStatusChange={setStatusFilter}
          columnsLabel={t("common.columns")}
          columnsAriaLabel={t("users.columnsAria")}
          columns={[
            { key: "VERSION", label: t("finance.policyVersion") },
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
            setStatusFilter("");
            setColumns([]);
            setFrom("");
            setTo("");
          }}
        />

        <DataTable
          className={shared.innerTable}
          headers={[
            t("finance.policyVersion"),
            t("users.status"),
            t("users.time"),
            "",
          ]}
          loading={query.isPending}
          error={query.isError ? apiErrorMessage(query.error, (key) => tErr(key)) : null}
          empty={!query.isPending && !query.isError && rows.length === 0}
          onRetry={() => void query.refetch()}
        >
          {rows.map((item) => (
            <tr key={item.feePolicyVersionId} className={shared.row} onClick={() => setSelected(item)}>
              <td>
                <div className={shared.primaryText}>
                  <strong>{policyTitle(item)}</strong>
                  <small>{shortCode("FE", item.feePolicyVersionId)}</small>
                </div>
              </td>
              <td>
                <AdminStatusBadge status={item.active ? "ACTIVE" : "EXPIRED"} />
              </td>
              <td>
                <AdminDateCell value={displayEffectiveDate(item)} />
              </td>
              <td className={shared.actionCell}>
                <button
                  type="button"
                  className={shared.rowBtn}
                  aria-label={t("users.view", { name: policyTitle(item) })}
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
        open={Boolean(selected) && !confirmTarget}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={
          selected ? (
            <span className={shared.titleRow}>
              <span>{t("sections.fee-policies")} · {shortCode("FE", selected.feePolicyVersionId)}</span>
              <CopyIdButton value={selected.feePolicyVersionId} label={t("copyId")} copiedMessage={t("copiedId")} />
            </span>
          ) : ""
        }
        actions={
          selected ? (
            <Button variant="dark" onClick={() => setConfirmTarget(selected)}>
              {selected.active ? t("finance.deactivatePolicy") : t("finance.activatePolicy")}
            </Button>
          ) : undefined
        }
      >
        {selected && (
          <div className={shared.summary}>
            <AdminStatusBadge status={selected.active ? "ACTIVE" : "EXPIRED"} />
            <h2>{policyTitle(selected)}</h2>
            <div className={shared.pairs}>
              <AdminDetailPair label={t("finance.successRate")} value={`${Number((selected.successFeeRate * 100).toFixed(2))}%`} />
              <AdminDetailPair label={t("finance.cancelRate")} value={`${Number((selected.cancellationFeeRate * 100).toFixed(2))}%`} />
              <AdminDetailPair label={t("finance.cancelCap")} value={formatVnd(selected.cancellationFeeCap, locale)} />
              <AdminDetailPair label={t("finance.effectiveFrom")} value={formatAdminTimestamp(displayEffectiveDate(selected), locale)} />
              {selected.endedAt && (
                <AdminDetailPair label={t("finance.endedAt")} value={formatAdminTimestamp(selected.endedAt, locale)} />
              )}
              {selected.reason && <AdminDetailPair label={t("common.note")} value={selected.reason} />}
            </div>
          </div>
        )}
      </AdminModal>

      <AdminModal
        open={Boolean(confirmTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmTarget(null);
            setSliderOpen(false);
          }
        }}
        dismissible={!sliderOpen && !statusMutation.isPending}
        title={
          confirmTarget
            ? (confirmTarget.active ? t("finance.deactivatePolicy") : t("finance.activatePolicy"))
            : ""
        }
        actions={
          confirmTarget ? (
            <>
              <Button variant="secondary" disabled={statusMutation.isPending} onClick={() => setConfirmTarget(null)}>
                {t("common.cancel")}
              </Button>
              <SlideConfirm
                tone={confirmTarget.active ? "danger" : "positive"}
                buttonVariant="dark"
                triggerLabel={t("common.confirm")}
                sliderLabel={confirmTarget.active ? t("common.slideDanger") : t("common.slideConfirm")}
                loading={statusMutation.isPending}
                onOpenChange={setSliderOpen}
                onConfirm={() => statusMutation.mutateAsync(confirmTarget)}
              />
            </>
          ) : undefined
        }
      >
        {confirmTarget && (
          <div className={shared.summary}>
            <AdminStatusBadge status={confirmTarget.active ? "ACTIVE" : "EXPIRED"} />
            <h2>{policyTitle(confirmTarget)}</h2>
            <div className={shared.pairs}>
              <AdminDetailPair label={t("finance.successRate")} value={`${Number((confirmTarget.successFeeRate * 100).toFixed(2))}%`} />
              <AdminDetailPair label={t("finance.cancelRate")} value={`${Number((confirmTarget.cancellationFeeRate * 100).toFixed(2))}%`} />
              <AdminDetailPair label={t("finance.cancelCap")} value={formatVnd(confirmTarget.cancellationFeeCap, locale)} />
            </div>
            {hasOtherActive && <p>{t("finance.deactivateOthersNotice")}</p>}
          </div>
        )}
      </AdminModal>

      <AdminModal
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setSliderOpen(false);
          }
        }}
        dismissible={!sliderOpen && !createMutation.isPending}
        title={t("finance.newPolicy")}
        actions={
          <>
            <Button variant="secondary" disabled={createMutation.isPending} onClick={() => setCreateOpen(false)}>
              {t("common.cancel")}
            </Button>
            <SlideConfirm
              tone="positive"
              buttonVariant="dark"
              triggerLabel={t("common.confirm")}
              sliderLabel={t("common.slideConfirm")}
              loading={createMutation.isPending}
              onOpenChange={setSliderOpen}
              onConfirm={() => createMutation.mutateAsync()}
            />
          </>
        }
      >
        <div className={shared.stack}>
          <div className={shared.twoCol}>
            <Input
              label={t("finance.successRate")}
              type="number"
              step="0.01"
              min="0"
              max="50"
              value={successPct}
              onChange={(event) => setSuccessPct(event.target.value)}
            />
            <Input
              label={t("finance.cancelRate")}
              type="number"
              step="0.01"
              min="0"
              max="50"
              value={cancelPct}
              onChange={(event) => setCancelPct(event.target.value)}
            />
          </div>
          <Input
            label={t("finance.cancelCap")}
            type="number"
            min="0"
            value={cancelCap}
            onChange={(event) => setCancelCap(event.target.value)}
          />
          <Textarea
            label={t("common.reason")}
            rows={2}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          {formError && <p className={shared.inlineError} role="alert">{formError}</p>}
        </div>
      </AdminModal>
    </>
  );
}
