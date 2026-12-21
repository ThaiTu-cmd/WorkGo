"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DataTable } from "@/components/ui/DataTable";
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
import { AdminPagination } from "../components/AdminPagination";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { CopyIdButton } from "../components/CopyIdButton";
import { OTHER_REASON, ReasonRadioField, resolveSelectedReason } from "../components/ReasonRadioField";
import { SlideConfirm } from "../components/SlideConfirm";
import shared from "../components/AdminShared.module.css";

const PAGE_SIZE = 10;

type JobRow = {
  jobId: string;
  clientId?: string;
  title: string;
  description?: string | null;
  budgetMin?: number | null;
  budgetMax?: number | null;
  status?: string;
  moderationHidden: boolean;
  version: number;
  createdAt?: string | null;
};

export default function JobsModerationView() {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { role, sessionKey } = useAdmin();

  const [queryText, setQueryText] = useState("");
  const [hiddenFilter, setHiddenFilter] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);

  const [selected, setSelected] = useState<JobRow | null>(null);
  const [hideConfirmTarget, setHideConfirmTarget] = useState<JobRow | null>(null);
  const [reasonOpt, setReasonOpt] = useState("");
  const [reasonCustom, setReasonCustom] = useState("");
  const [sliderOpen, setSliderOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const dateErrorKey = validateDateRange(from, to);
  const dateError = dateErrorKey ? t(`users.${dateErrorKey}`) : null;

  const listQuery = useQuery({
    queryKey: ["admin", sessionKey, "mod-jobs", queryText, hiddenFilter, page],
    queryFn: async () => {
      const params: Record<string, string | number | boolean> = { size: PAGE_SIZE };
      if (queryText.trim()) params.query = queryText.trim();
      if (hiddenFilter === "true") params.hidden = true;
      if (hiddenFilter === "false") params.hidden = false;
      return (await adminApi.listModerationJobs(page, params))?.result;
    },
  });

  const rows = useMemo(() => {
    const raw = (listQuery.data?.data ?? []) as JobRow[];
    const q = normalizeSearchText(queryText.trim());
    return raw.filter((item) => {
      if (!dateError && item.createdAt) {
        const ts = Date.parse(item.createdAt);
        if (from && ts < Date.parse(`${from}T00:00:00`)) return false;
        if (to && ts > Date.parse(`${to}T23:59:59`)) return false;
      }
      if (!q || columns.length === 0) return true;
      const fields: Record<string, string> = {
        TITLE: `${item.title} ${shortCode("JB", item.jobId)}`,
        STATUS: item.moderationHidden ? t("moderation.hidden") : t("moderation.visible"),
        DATE: item.createdAt ?? "",
      };
      return columns.some((key) => normalizeSearchText(fields[key] ?? "").includes(q));
    });
  }, [listQuery.data?.data, queryText, columns, from, to, dateError, t]);

  const moderateMutation = useMutation({
    mutationFn: ({ target, hidden, reason }: { target: JobRow; hidden: boolean; reason?: string }) =>
      adminApi.moderateJob(target.jobId, {
        hidden,
        expectedVersion: target.version,
        reason: reason || (hidden ? undefined : "JOB_RESTORED"),
      }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("common.saved") });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "mod-jobs"] });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "stats"] });
      setHideConfirmTarget(null);
      setSelected(null);
      setReasonOpt("");
      setReasonCustom("");
      setActionError(null);
      setSliderOpen(false);
    },
    onError: (error) => setActionError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const reasons = (t.raw("moderation.jobReasons") as string[]) ?? [];
  const hideReason = resolveSelectedReason(reasonOpt, reasonCustom);

  const budgetLabel = (job: JobRow) => {
    if (job.budgetMin == null && job.budgetMax == null) return t("common.missing");
    if (job.budgetMin != null && job.budgetMax != null && job.budgetMin !== job.budgetMax) {
      return `${formatVnd(job.budgetMin, locale)} – ${formatVnd(job.budgetMax, locale)}`;
    }
    return formatVnd(job.budgetMax ?? job.budgetMin ?? 0, locale);
  };

  return (
    <>
      <AdminPageHeader
        breadcrumb={`${t(groupLabelKeyForSection(role, "jobs"))} / ${t(sectionLabelKey(role, "jobs"))}`}
        title={t(sectionLabelKey(role, "jobs"))}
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
          allStatusesLabel={t("common.allStatuses")}
          statusOptions={[
            { value: "false", label: t("moderation.visible") },
            { value: "true", label: t("moderation.hidden") },
          ]}
          status={hiddenFilter}
          onStatusChange={(val) => {
            setHiddenFilter(val);
            setPage(0);
          }}
          columnsLabel={t("common.columns")}
          columnsAriaLabel={t("users.columnsAria")}
          columns={[
            { key: "TITLE", label: t("moderation.job") },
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
            setHiddenFilter("");
            setColumns([]);
            setFrom("");
            setTo("");
            setPage(0);
          }}
        />

        <DataTable
          className={shared.innerTable}
          headers={[
            t("moderation.job"),
            t("moderation.budget"),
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
            <tr
              key={item.jobId}
              className={shared.row}
              onClick={() => {
                setActionError(null);
                setSelected(item);
              }}
            >
              <td>
                <div className={shared.primaryText}>
                  <strong>{item.title}</strong>
                  <small>{shortCode("JB", item.jobId)}</small>
                </div>
              </td>
              <td>{budgetLabel(item)}</td>
              <td>
                <AdminStatusBadge status={item.moderationHidden ? "HIDDEN" : "VISIBLE"} />
              </td>
              <td>
                <AdminDateCell value={item.createdAt} />
              </td>
              <td className={shared.actionCell}>
                <button
                  type="button"
                  className={shared.rowBtn}
                  aria-label={t("users.view", { name: item.title })}
                  onClick={(event) => {
                    event.stopPropagation();
                    setActionError(null);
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
        open={Boolean(selected) && !hideConfirmTarget}
        onOpenChange={(open) => {
          if (!open) {
            setSelected(null);
            setSliderOpen(false);
          }
        }}
        dismissible={!sliderOpen && !moderateMutation.isPending}
        title={
          selected ? (
            <span className={shared.titleRow}>
              <span>{t("moderation.job")} · {shortCode("JB", selected.jobId)}</span>
              <CopyIdButton value={selected.jobId} label={t("copyId")} copiedMessage={t("copiedId")} />
            </span>
          ) : ""
        }
        actions={
          selected ? (
            selected.moderationHidden ? (
              <SlideConfirm
                tone="positive"
                buttonVariant="dark"
                triggerLabel={t("moderation.restoreJob")}
                sliderLabel={t("common.slideConfirm")}
                loading={moderateMutation.isPending}
                onOpenChange={setSliderOpen}
                onConfirm={() => moderateMutation.mutateAsync({ target: selected, hidden: false })}
              />
            ) : (
              <Button
                variant="dark"
                onClick={() => {
                  setReasonOpt("");
                  setReasonCustom("");
                  setActionError(null);
                  setHideConfirmTarget(selected);
                }}
              >
                {t("moderation.hideJob")}
              </Button>
            )
          ) : undefined
        }
      >
        {selected && (
          <div className={shared.stack}>
            <div className={shared.summary}>
              <AdminStatusBadge status={selected.moderationHidden ? "HIDDEN" : "VISIBLE"} />
              <h2>{selected.title}</h2>
              <div className={shared.pairs}>
                <AdminDetailPair
                  label={t("orders.client")}
                  value={selected.clientId ? shortCode("US", selected.clientId) : t("common.missing")}
                />
                <AdminDetailPair label={t("moderation.budget")} value={budgetLabel(selected)} />
                <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(selected.createdAt, locale)} />
              </div>
            </div>
            {selected.description && <p className={shared.excerpt}>{selected.description}</p>}
            {actionError && <p className={shared.inlineError} role="alert">{actionError}</p>}
          </div>
        )}
      </AdminModal>

      <AdminModal
        open={Boolean(hideConfirmTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setHideConfirmTarget(null);
            setSliderOpen(false);
            setActionError(null);
          }
        }}
        dismissible={!sliderOpen && !moderateMutation.isPending}
        title={t("moderation.hideJob")}
        actions={
          hideConfirmTarget ? (
            <>
              <Button
                variant="secondary"
                disabled={moderateMutation.isPending}
                onClick={() => setHideConfirmTarget(null)}
              >
                {t("common.cancel")}
              </Button>
              <SlideConfirm
                tone="danger"
                buttonVariant="dark"
                triggerLabel={t("common.confirm")}
                sliderLabel={t("common.slideDanger")}
                disabled={!hideReason}
                loading={moderateMutation.isPending}
                onOpenChange={setSliderOpen}
                onConfirm={() =>
                  moderateMutation.mutateAsync({ target: hideConfirmTarget, hidden: true, reason: hideReason })
                }
              />
            </>
          ) : undefined
        }
      >
        {hideConfirmTarget && (
          <div className={shared.stack}>
            <div className={shared.summary}>
              <AdminStatusBadge status="VISIBLE" />
              <h2>{hideConfirmTarget.title}</h2>
              <div className={shared.pairs}>
                <AdminDetailPair label={t("moderation.budget")} value={budgetLabel(hideConfirmTarget)} />
                <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(hideConfirmTarget.createdAt, locale)} />
              </div>
            </div>
            <ReasonRadioField
              legend={t("users.reasonLegend")}
              options={reasons}
              otherLabel={t("common.otherReason")}
              otherPlaceholder={t("common.otherReasonPlaceholder")}
              selected={reasonOpt}
              customReason={reasonCustom}
              error={reasonOpt === OTHER_REASON && !reasonCustom.trim() ? t("common.reasonRequired") : null}
              onSelect={setReasonOpt}
              onCustomChange={setReasonCustom}
            />
            {actionError && <p className={shared.inlineError} role="alert">{actionError}</p>}
          </div>
        )}
      </AdminModal>
    </>
  );
}
