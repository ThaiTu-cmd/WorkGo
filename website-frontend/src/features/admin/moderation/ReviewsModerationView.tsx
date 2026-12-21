"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DataTable } from "@/components/ui/DataTable";
import { useToast } from "@/components/ui/Toast";
import { apiErrorMessage } from "@/lib/api/errors";
import adminApi from "@/marketplace/api/adminApi";
import { useAdmin } from "../AdminShell";
import { groupLabelKeyForSection, sectionLabelKey } from "../adminPolicy";
import { normalizeSearchText, shortCode, validateDateRange } from "../adminFilter";
import { AdminAvatar } from "../components/AdminAvatar";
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

type ReviewRow = {
  reviewId: string;
  orderId?: string | null;
  serviceId?: string | null;
  reviewerId: string;
  revieweeId: string;
  direction: string;
  rating: number;
  comment?: string | null;
  moderationStatus: string;
  version: number;
  createdAt?: string | null;
};

export default function ReviewsModerationView() {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { role, sessionKey } = useAdmin();

  const [queryText, setQueryText] = useState("");
  const [status, setStatus] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);

  const [selected, setSelected] = useState<ReviewRow | null>(null);
  const [hideConfirmTarget, setHideConfirmTarget] = useState<ReviewRow | null>(null);
  const [reasonOpt, setReasonOpt] = useState("");
  const [reasonCustom, setReasonCustom] = useState("");
  const [sliderOpen, setSliderOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const dateErrorKey = validateDateRange(from, to);
  const dateError = dateErrorKey ? t(`users.${dateErrorKey}`) : null;

  const listQuery = useQuery({
    queryKey: ["admin", sessionKey, "mod-reviews", status, page],
    queryFn: async () => {
      const params: Record<string, string | number> = { size: PAGE_SIZE };
      if (status) params.status = status;
      return (await adminApi.listModerationReviews(page, params))?.result;
    },
  });

  const rows = useMemo(() => {
    const rawRows = (listQuery.data?.data ?? []) as ReviewRow[];
    const q = normalizeSearchText(queryText.trim());
    return rawRows.filter((item) => {
      if (!dateError && item.createdAt) {
        const ts = Date.parse(item.createdAt);
        if (from && ts < Date.parse(`${from}T00:00:00`)) return false;
        if (to && ts > Date.parse(`${to}T23:59:59`)) return false;
      }
      if (!q) return true;
      const fields: Record<string, string> = {
        REVIEWER: `${shortCode("US", item.reviewerId)} ${item.reviewerId} ${shortCode("RV", item.reviewId)}`,
        DIRECTION: `${item.direction} ${item.revieweeId} ${item.comment ?? ""}`,
        RATING: `${item.rating} / 5`,
        DATE: item.createdAt ?? "",
      };
      const keys = columns.length > 0 ? columns : Object.keys(fields);
      return keys.some((key) => normalizeSearchText(fields[key] ?? "").includes(q));
    });
  }, [listQuery.data?.data, queryText, columns, from, to, dateError]);

  const moderateMutation = useMutation({
    mutationFn: ({ target, nextStatus, reason }: { target: ReviewRow; nextStatus: "APPROVED" | "HIDDEN"; reason?: string }) =>
      adminApi.moderateReview(target.reviewId, {
        status: nextStatus,
        expectedVersion: target.version,
        reason: reason || (nextStatus === "APPROVED" ? "REVIEW_RESTORED" : undefined),
      }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("common.saved") });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "mod-reviews"] });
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

  const reasons = (t.raw("moderation.reviewReasons") as string[]) ?? [];
  const hideReason = resolveSelectedReason(reasonOpt, reasonCustom);

  const directionLabel = (dir: string) =>
    dir === "CLIENT_TO_PROVIDER" ? t("moderation.clientToProvider") : t("moderation.providerToClient");

  return (
    <>
      <AdminPageHeader
        breadcrumb={`${t(groupLabelKeyForSection(role, "reviews"))} / ${t(sectionLabelKey(role, "reviews"))}`}
        title={t(sectionLabelKey(role, "reviews"))}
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
            { value: "APPROVED", label: t("moderation.visible") },
            { value: "PENDING", label: t("status.PENDING") },
            { value: "HIDDEN", label: t("moderation.hidden") },
            { value: "REJECTED", label: t("status.REJECTED") },
          ]}
          status={status}
          onStatusChange={(val) => {
            setStatus(val);
            setPage(0);
          }}
          columnsLabel={t("common.columns")}
          columnsAriaLabel={t("users.columnsAria")}
          columns={[
            { key: "REVIEWER", label: t("providers.user") },
            { key: "DIRECTION", label: t("moderation.direction") },
            { key: "RATING", label: t("moderation.rating") },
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
            t("providers.user"),
            t("moderation.direction"),
            t("moderation.rating"),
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
          {rows.map((item) => {
            const reviewerCode = shortCode("US", item.reviewerId);
            return (
              <tr
                key={item.reviewId}
                className={shared.row}
                onClick={() => {
                  setActionError(null);
                  setSelected(item);
                }}
              >
                <td>
                  <div className={shared.primaryCell}>
                    <AdminAvatar name={reviewerCode} />
                    <div className={shared.primaryText}>
                      <strong>{reviewerCode}</strong>
                      <small>{shortCode("RV", item.reviewId)}</small>
                    </div>
                  </div>
                </td>
                <td className={shared.wrapCell}>
                  <div className={shared.primaryText}>
                    <strong>{shortCode("US", item.revieweeId)}</strong>
                    <small>{directionLabel(item.direction)}</small>
                  </div>
                </td>
                <td>{item.rating} / 5</td>
                <td>
                  <AdminStatusBadge status={item.moderationStatus === "APPROVED" ? "VISIBLE" : item.moderationStatus} />
                </td>
                <td>
                  <AdminDateCell value={item.createdAt} />
                </td>
                <td className={shared.actionCell}>
                  <button
                    type="button"
                    className={shared.rowBtn}
                    aria-label={t("users.view", { name: reviewerCode })}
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
            );
          })}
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
              <span>{t("moderation.review")} · {shortCode("RV", selected.reviewId)}</span>
              <CopyIdButton value={selected.reviewId} label={t("copyId")} copiedMessage={t("copiedId")} />
            </span>
          ) : ""
        }
        actions={
          selected ? (
            selected.moderationStatus === "HIDDEN" ? (
              <SlideConfirm
                tone="positive"
                buttonVariant="dark"
                triggerLabel={t("moderation.restoreReview")}
                sliderLabel={t("common.slideConfirm")}
                loading={moderateMutation.isPending}
                onOpenChange={setSliderOpen}
                onConfirm={() => moderateMutation.mutateAsync({ target: selected, nextStatus: "APPROVED" })}
              />
            ) : selected.moderationStatus !== "REJECTED" ? (
              <Button
                variant="dark"
                onClick={() => {
                  setReasonOpt("");
                  setReasonCustom("");
                  setActionError(null);
                  setHideConfirmTarget(selected);
                }}
              >
                {t("moderation.hideReview")}
              </Button>
            ) : undefined
          ) : undefined
        }
      >
        {selected && (
          <div className={shared.stack}>
            <div className={shared.summary}>
              <AdminStatusBadge status={selected.moderationStatus === "APPROVED" ? "VISIBLE" : selected.moderationStatus} />
              <h2>{shortCode("RV", selected.reviewId)}</h2>
              <div className={shared.pairs}>
                <AdminDetailPair label={t("providers.user")} value={shortCode("US", selected.reviewerId)} />
                <AdminDetailPair label={t("moderation.reviewed")} value={shortCode("US", selected.revieweeId)} />
                <AdminDetailPair label={t("moderation.direction")} value={directionLabel(selected.direction)} />
                <AdminDetailPair label={t("moderation.rating")} value={`${selected.rating} / 5`} />
                <AdminDetailPair
                  label={t("moderation.order")}
                  value={selected.orderId ? shortCode("OR", selected.orderId) : t("common.missing")}
                />
                <AdminDetailPair
                  label={t("moderation.service")}
                  value={selected.serviceId ? shortCode("SV", selected.serviceId) : t("common.missing")}
                />
                <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(selected.createdAt, locale)} />
              </div>
            </div>
            {selected.comment && <p className={shared.excerpt}>{selected.comment}</p>}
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
        title={t("moderation.hideReview")}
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
                  moderateMutation.mutateAsync({ target: hideConfirmTarget, nextStatus: "HIDDEN", reason: hideReason })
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
              <h2>{shortCode("RV", hideConfirmTarget.reviewId)}</h2>
              <div className={shared.pairs}>
                <AdminDetailPair label={t("moderation.rating")} value={`${hideConfirmTarget.rating} / 5`} />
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
