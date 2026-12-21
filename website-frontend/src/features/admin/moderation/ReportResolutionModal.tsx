"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { apiErrorMessage } from "@/lib/api/errors";
import adminApi from "@/marketplace/api/adminApi";
import { useAdmin } from "../AdminShell";
import { shortCode } from "../adminFilter";
import { formatAdminTimestamp } from "../components/AdminDateCell";
import { AdminDetailPair } from "../components/AdminDetailPair";
import { AdminModal } from "../components/AdminModal";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { CopyIdButton } from "../components/CopyIdButton";
import { SlideConfirm } from "../components/SlideConfirm";
import shared from "../components/AdminShared.module.css";

export type ReportRow = {
  reportId: string;
  reporterId: string;
  targetType: string;
  targetId: string;
  reason: string;
  description?: string | null;
  evidenceUrl?: string | null;
  status: string;
  resolutionNote?: string | null;
  version: number;
  createdAt?: string | null;
};

type ReportAction = "HIDE" | "REMOVE" | "REQUEST_EDIT" | "WARN" | "DISMISS";
const ACTIONS: readonly ReportAction[] = ["HIDE", "REMOVE", "REQUEST_EDIT", "WARN", "DISMISS"];

type Props = {
  report: ReportRow | null;
  onClose: () => void;
};

export function ReportResolutionModal({ report, onClose }: Props) {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { sessionKey } = useAdmin();

  const [resolveOpen, setResolveOpen] = useState(false);
  const [action, setAction] = useState<ReportAction>("HIDE");
  const [note, setNote] = useState("");
  const [sliderOpen, setSliderOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [targetPreview, setTargetPreview] = useState<string | null>(null);

  const resolveMutation = useMutation({
    mutationFn: (target: ReportRow) =>
      adminApi.resolveReport(target.reportId, {
        action,
        expectedReportVersion: target.version,
        reason: note.trim() || undefined,
        evidenceRefs: target.evidenceUrl ? [target.evidenceUrl] : undefined,
      }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("reports.resolved") });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "mod-reports"] });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "stats"] });
      setResolveOpen(false);
      setNote("");
      setActionError(null);
      setSliderOpen(false);
      onClose();
    },
    onError: (error) => setActionError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const openOriginalTarget = async () => {
    if (!report) return;
    try {
      let res: unknown = null;
      if (report.targetType === "REVIEW") res = await adminApi.getModerationReview(report.targetId);
      else if (report.targetType === "JOB") res = await adminApi.getModerationJob(report.targetId);
      else if (report.targetType === "SERVICE") res = await adminApi.getModerationService(report.targetId);
      const result = (res as { result?: Record<string, unknown> } | null)?.result;
      setTargetPreview(
        result
          ? String(result.title ?? result.comment ?? JSON.stringify(result).slice(0, 400))
          : t("common.missing"),
      );
    } catch {
      setTargetPreview(t("common.missing"));
    }
  };

  const canResolve = Boolean(report && report.status !== "RESOLVED" && report.status !== "REJECTED");
  const isDanger = action !== "DISMISS";

  const resetAll = () => {
    setResolveOpen(false);
    setSliderOpen(false);
    setActionError(null);
    setTargetPreview(null);
    setNote("");
    onClose();
  };

  return (
    <>
      <AdminModal
        open={Boolean(report) && !resolveOpen}
        onOpenChange={(open) => {
          if (!open) resetAll();
        }}
        title={
          report ? (
            <span className={shared.titleRow}>
              <span>{t("sections.reports")} · {shortCode("RP", report.reportId)}</span>
              <CopyIdButton value={report.reportId} label={t("copyId")} copiedMessage={t("copiedId")} />
            </span>
          ) : ""
        }
        actions={
          report && canResolve ? (
            <Button
              variant="dark"
              onClick={() => {
                setActionError(null);
                setResolveOpen(true);
              }}
            >
              {report.status === "PENDING" ? t("reports.takeAndResolve") : t("reports.resolve")}
            </Button>
          ) : undefined
        }
      >
        {report && (
          <div className={shared.stack}>
            <div className={shared.summary}>
              <AdminStatusBadge status={report.status} />
              <h2>{report.reason}</h2>
              <div className={shared.pairs}>
                <AdminDetailPair label={t("reports.reporter")} value={shortCode("US", report.reporterId)} />
                <AdminDetailPair
                  label={t("reports.target")}
                  value={`${report.targetType} · ${shortCode("TG", report.targetId)}`}
                />
                <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(report.createdAt, locale)} />
                {report.resolutionNote && (
                  <AdminDetailPair label={t("reports.outcome")} value={report.resolutionNote} />
                )}
              </div>
            </div>

            {report.description && <p className={shared.excerpt}>{report.description}</p>}

            <details className={shared.detailsBox}>
              <summary>{t("reports.evidence")}</summary>
              <div className={shared.stack}>
                {report.evidenceUrl && (
                  <a className={shared.inlineLink} href={report.evidenceUrl} target="_blank" rel="noreferrer">
                    {report.evidenceUrl}
                  </a>
                )}
                <button type="button" className={shared.inlineLink} onClick={() => void openOriginalTarget()}>
                  {t("reports.target")}: {shortCode("TG", report.targetId)}
                </button>
                {targetPreview && <p className={shared.excerpt}>{targetPreview}</p>}
              </div>
            </details>
          </div>
        )}
      </AdminModal>

      <AdminModal
        open={Boolean(report && resolveOpen)}
        onOpenChange={(open) => {
          if (!open) {
            setResolveOpen(false);
            setSliderOpen(false);
            setActionError(null);
          }
        }}
        dismissible={!sliderOpen && !resolveMutation.isPending}
        title={report ? `${t("reports.resolve")} · ${shortCode("RP", report.reportId)}` : ""}
        actions={
          report ? (
            <>
              <Button
                variant="secondary"
                disabled={resolveMutation.isPending}
                onClick={() => setResolveOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <SlideConfirm
                tone={isDanger ? "danger" : "positive"}
                buttonVariant="dark"
                triggerLabel={t("common.confirm")}
                sliderLabel={isDanger ? t("common.slideDanger") : t("common.slideConfirm")}
                loading={resolveMutation.isPending}
                onOpenChange={setSliderOpen}
                onConfirm={() => resolveMutation.mutateAsync(report)}
              />
            </>
          ) : undefined
        }
      >
        {report && (
          <div className={shared.stack}>
            <div className={shared.summary}>
              <AdminStatusBadge status={report.status} />
              <h2>{report.reason}</h2>
              <div className={shared.pairs}>
                <AdminDetailPair
                  label={t("reports.target")}
                  value={`${report.targetType} · ${shortCode("TG", report.targetId)}`}
                />
              </div>
            </div>

            <fieldset style={{ border: 0, margin: 0, padding: 0, display: "grid", gap: 8 }}>
              <legend style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>{t("reports.outcome")}</legend>
              {ACTIONS.map((item) => (
                <label key={item} className={shared.checkboxRow}>
                  <input
                    type="radio"
                    name="report-action"
                    value={item}
                    checked={action === item}
                    onChange={() => setAction(item)}
                  />
                  <span>{t(`reports.actions.${item}` as "reports.actions.HIDE")}</span>
                </label>
              ))}
            </fieldset>

            <Textarea
              label={t("common.note")}
              rows={2}
              maxLength={1000}
              value={note}
              placeholder={t("common.otherReasonPlaceholder")}
              onChange={(event) => setNote(event.target.value)}
            />

            <p className={shared.notice}>{t("reports.reporterThanks")}</p>
            {actionError && <p className={shared.inlineError} role="alert">{actionError}</p>}
          </div>
        )}
      </AdminModal>
    </>
  );
}
