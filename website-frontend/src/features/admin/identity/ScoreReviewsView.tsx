"use client";

import { inAdminRange } from "../adminData";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DataTable } from "@/components/ui/DataTable";
import { Textarea } from "@/components/ui/Field";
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
import { SlideConfirm } from "../components/SlideConfirm";
import shared from "../components/AdminShared.module.css";

const PAGE_SIZE = 8;

type PendingScoreRow = {
  providerId: string;
  userId?: string | null;
  score: number;
  sourceVersion: number;
  lowScoreSince?: string | null;
  recovering?: boolean;
  usedAttempts?: number;
  remainingAttempts?: number;
};

export default function ScoreReviewsView() {
  const t = useTranslations("admin");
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

  const [selected, setSelected] = useState<PendingScoreRow | null>(null);
  const [confirmDecision, setConfirmDecision] = useState<"APPROVE" | "REJECT" | null>(null);
  const [sliderOpen, setSliderOpen] = useState(false);
  const [note, setNote] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const dateErrorKey = validateDateRange(from, to);
  const dateError = dateErrorKey ? t(`users.${dateErrorKey}`) : null;

  const query = useQuery({
    queryKey: ["admin", sessionKey, "score-reviews"],
    queryFn: async () => ((await adminApi.pendingScoreReviews())?.result ?? []) as PendingScoreRow[],
  });

  const decideMutation = useMutation({
    mutationFn: ({ row, decision }: { row: PendingScoreRow; decision: "APPROVE" | "REJECT" }) =>
      adminApi.decideScoreReview(row.providerId, {
        decision,
        expectedReputationVersion: row.sourceVersion,
        reason: note.trim() || undefined,
      }),
    onSuccess: async (_res, vars) => {
      toast.show({
        tone: "success",
        message: vars.decision === "APPROVE" ? t("scoreReviews.successApproved") : t("scoreReviews.successRejected"),
      });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "score-reviews"] });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "stats"] });
      setConfirmDecision(null);
      setSelected(null);
      setNote("");
      setActionError(null);
      setSliderOpen(false);
    },
    onError: async (error) => {
      setActionError(apiErrorMessage(error, (key) => tErr(key)));
      const { data } = await query.refetch();
      setSelected(current => data?.find(row =>
        row.providerId === current?.providerId && row.sourceVersion === current.sourceVersion) ?? current);
    },
  });

  const rows = useMemo(() => {
    const raw = query.data ?? [];
    const q = normalizeSearchText(queryText.trim());
    return raw.filter((row) => {
      if (!dateError && row.lowScoreSince) {
        const ts = Date.parse(row.lowScoreSince);
        if (!inAdminRange(ts, from, to)) return false;
      }
      if (!q) return true;
      const fields: Record<string, string> = {
        PROVIDER: `${shortCode("PR", row.providerId)} ${row.providerId} ${row.userId ? shortCode("US", row.userId) : ""}`,
        SCORE: `${row.score} / 100`,
        ATTEMPTS: `${row.usedAttempts ?? 0} / 2`,
        DATE: row.lowScoreSince ?? "",
      };
      const keys = columns.length > 0 ? columns : Object.keys(fields);
      return keys.some((key) => normalizeSearchText(fields[key] ?? "").includes(q));
    });
  }, [query.data, queryText, columns, from, to, dateError]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedRows = rows.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const canApprove = Boolean(selected && (selected.remainingAttempts ?? 2) > 0);

  return (
    <>
      <AdminPageHeader
        breadcrumb={`${t(groupLabelKeyForSection(role, "score-reviews"))} / ${t(sectionLabelKey(role, "score-reviews"))}`}
        title={t(sectionLabelKey(role, "score-reviews"))}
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
            { key: "PROVIDER", label: t("reputation.provider") },
            { key: "SCORE", label: t("scoreReviews.score") },
            { key: "ATTEMPTS", label: t("scoreReviews.attempts") },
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
            t("reputation.provider"),
            t("scoreReviews.score"),
            t("scoreReviews.attempts"),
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
          {pagedRows.map((row) => {
            const code = shortCode("PR", row.providerId);
            const used = row.usedAttempts ?? 0;
            const left = row.remainingAttempts ?? Math.max(0, 2 - used);
            return (
              <tr
                key={row.providerId}
                className={shared.row}
                onClick={() => {
                  setActionError(null);
                  setNote("");
                  setSelected(row);
                }}
              >
                <td>
                  <div className={shared.primaryCell}>
                    <AdminAvatar name={code} />
                    <div className={shared.primaryText}>
                      <strong>{code}</strong>
                      <small>{row.userId ? shortCode("US", row.userId) : t("common.missing")}</small>
                    </div>
                  </div>
                </td>
                <td>{row.score} / 100</td>
                <td>{used} / 2</td>
                <td>
                  <AdminStatusBadge status={left > 0 ? "PENDING" : "EXHAUSTED"} />
                </td>
                <td>
                  <AdminDateCell value={row.lowScoreSince} />
                </td>
                <td className={shared.actionCell}>
                  <button
                    type="button"
                    className={shared.rowBtn}
                    aria-label={t("users.view", { name: code })}
                    onClick={(event) => {
                      event.stopPropagation();
                      setActionError(null);
                      setNote("");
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
        open={Boolean(selected) && !confirmDecision}
        onOpenChange={(open) => {
          if (!open) {
            setSelected(null);
            setActionError(null);
          }
        }}
        title={
          selected ? (
            <span className={shared.titleRow}>
              <span>{t(sectionLabelKey(role, "score-reviews"))} · {shortCode("PR", selected.providerId)}</span>
              <CopyIdButton value={selected.providerId} label={t("copyId")} copiedMessage={t("copiedId")} />
            </span>
          ) : ""
        }
        actions={
          selected && canApprove ? (
            <>
              <Button
                variant="secondary"
                disabled={selected.recovering}
                onClick={() => {
                  setNote("");
                  setActionError(null);
                  setConfirmDecision("REJECT");
                }}
              >
                {t("scoreReviews.rejectAction")}
              </Button>
              <Button
                variant="dark"
                onClick={() => {
                  setNote("");
                  setActionError(null);
                  setConfirmDecision("APPROVE");
                }}
              >
                {t("scoreReviews.approveAction")}
              </Button>
            </>
          ) : undefined
        }
      >
        {selected && (
          <div className={shared.summary}>
            {selected.recovering && <p role="alert">{t("scoreReviews.retryApproval")}</p>}
            <AdminStatusBadge status={(selected.remainingAttempts ?? 2) > 0 ? "PENDING" : "EXHAUSTED"} />
            <h2>{selected.score} / 100</h2>
            <div className={shared.pairs}>
              <AdminDetailPair
                label={t("providers.user")}
                value={selected.userId ? shortCode("US", selected.userId) : shortCode("PR", selected.providerId)}
              />
              <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(selected.lowScoreSince, locale)} />
              <AdminDetailPair label={t("scoreReviews.attempts")} value={`${selected.usedAttempts ?? 0} / 2`} />
              <AdminDetailPair label={t("scoreReviews.attemptsLeft")} value={String(selected.remainingAttempts ?? 2)} />
            </div>
          </div>
        )}
      </AdminModal>

      <AdminModal
        open={Boolean(selected && confirmDecision)}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmDecision(null);
            setSliderOpen(false);
            setActionError(null);
          }
        }}
        dismissible={!sliderOpen && !decideMutation.isPending}
        title={confirmDecision === "REJECT" ? t("scoreReviews.rejectAction") : t("scoreReviews.approveAction")}
        actions={
          selected && confirmDecision ? (
            <>
              <Button
                variant="secondary"
                disabled={decideMutation.isPending}
                onClick={() => setConfirmDecision(null)}
              >
                {t("common.cancel")}
              </Button>
              <SlideConfirm
                tone={confirmDecision === "REJECT" ? "danger" : "positive"}
                buttonVariant="dark"
                triggerLabel={t("common.confirm")}
                sliderLabel={confirmDecision === "REJECT" ? t("common.slideDanger") : t("common.slideConfirm")}
                loading={decideMutation.isPending}
                onOpenChange={setSliderOpen}
                onConfirm={() => decideMutation.mutateAsync({ row: selected, decision: confirmDecision })}
              />
            </>
          ) : undefined
        }
      >
        {selected && confirmDecision && (
          <div className={shared.stack}>
            <div className={shared.summary}>
              <AdminStatusBadge status="PENDING" />
              <h2>{shortCode("PR", selected.providerId)}</h2>
              <div className={shared.pairs}>
                <AdminDetailPair label={t("scoreReviews.score")} value={`${selected.score} / 100`} />
                {confirmDecision === "APPROVE" && (
                  <AdminDetailPair label={t("scoreReviews.targetScore")} value="5 / 100" />
                )}
                <AdminDetailPair label={t("scoreReviews.attempts")} value={`${selected.usedAttempts ?? 0} / 2`} />
                <AdminDetailPair label={t("scoreReviews.attemptsLeft")} value={String(selected.remainingAttempts ?? 2)} />
              </div>
            </div>
            <p style={{ margin: 0, fontSize: 13 }}>{t("scoreReviews.notice")}</p>
            <Textarea
              label={t("common.reason")}
              rows={3}
              maxLength={1000}
              value={note}
              placeholder={t("common.otherReasonPlaceholder")}
              onChange={(event) => setNote(event.target.value)}
            />
            {actionError && <p className={shared.inlineError} role="alert">{actionError}</p>}
          </div>
        )}
      </AdminModal>
    </>
  );
}
