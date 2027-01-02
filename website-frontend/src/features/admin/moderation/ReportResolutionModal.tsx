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
  moderationStatus?: string | null;
  resolutionNote?: string | null;
  version: number;
  createdAt?: string | null;
};

type ReportEvidenceFile = { id: string; originalName?: string | null; size?: number | null };

type ReportAction = "HIDE" | "REMOVE" | "REQUEST_EDIT" | "WARN" | "DISMISS";
const TARGET_MUTATION_TYPES = new Set(["REVIEW", "SERVICE", "POST", "JOB"]);

function allowedActionsFor(targetType?: string): readonly ReportAction[] {
  const normalized = String(targetType ?? "").toUpperCase();
  if (TARGET_MUTATION_TYPES.has(normalized)) {
    return ["HIDE", "REMOVE", "REQUEST_EDIT", "WARN", "DISMISS"];
  }
  return ["WARN", "REQUEST_EDIT", "DISMISS"];
}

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
  const [action, setAction] = useState<ReportAction>("DISMISS");
  const [note, setNote] = useState("");
  const [sliderOpen, setSliderOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [targetPreview, setTargetPreview] = useState<string | null>(null);
  const [targetVersion, setTargetVersion] = useState<number | null>(null);
  const [evidenceFiles, setEvidenceFiles] = useState<ReportEvidenceFile[] | null>(null);

  const availableActions = allowedActionsFor(report?.targetType);
  const activeAction: ReportAction = availableActions.includes(action) ? action : availableActions[0];

  const loadOriginalTarget = async (target: ReportRow) => {
    const normalized = target.targetType.toUpperCase();
    const handled = normalized === "REVIEW" || normalized === "JOB" || normalized === "POST" || normalized === "SERVICE" || normalized === "MESSAGE";
    try {
      let res: unknown = null;
      if (normalized === "REVIEW") res = await adminApi.getModerationReview(target.targetId);
      else if (normalized === "JOB" || normalized === "POST") res = await adminApi.getModerationJob(target.targetId);
      else if (normalized === "SERVICE") res = await adminApi.getModerationService(target.targetId);
      else if (normalized === "MESSAGE") res = await adminApi.getModerationMessage(target.targetId);
      const result = (res as { result?: Record<string, unknown> } | null)?.result;
      if (result) {
        const ver =
          typeof result.moderationVersion === "number"
            ? result.moderationVersion
            : typeof result.version === "number"
              ? result.version
              : null;
        setTargetVersion(ver);
        if (normalized === "MESSAGE") {
          const atts = Array.isArray(result.attachments)
            ? (result.attachments as Array<{ fileName?: unknown }>).map((a) => (typeof a?.fileName === "string" ? a.fileName : "")).filter(Boolean)
            : [];
          const parts = [typeof result.content === "string" ? result.content.trim() : "", ...atts].filter(Boolean);
          setTargetPreview(parts.length ? parts.join("\n") : t("common.missing"));
        } else {
          setTargetPreview(String(result.title ?? result.comment ?? JSON.stringify(result).slice(0, 400)));
        }
      } else {
        setTargetVersion(null);
        setTargetPreview(handled ? t("common.missing") : null);
      }
    } catch {
      setTargetVersion(null);
      setTargetPreview(handled ? t("common.missing") : null);
    }
  };

  const loadEvidenceFiles = async (reportId: string) => {
    try {
      const res = await adminApi.listReportEvidence(reportId);
      const list = (res as { result?: ReportEvidenceFile[] })?.result;
      setEvidenceFiles(Array.isArray(list) ? list : []);
    } catch {
      setEvidenceFiles(null);
    }
  };

  const resolveMutation = useMutation({
    mutationFn: (target: ReportRow) =>
      adminApi.resolveReport(target.reportId, {
        action: activeAction,
        expectedReportVersion: target.version,
        expectedTargetVersion:
          (activeAction === "HIDE" || activeAction === "REMOVE") && targetVersion !== null
            ? targetVersion
            : undefined,
        reason: note.trim() || undefined,
        evidenceRefs: target.evidenceUrl ? [target.evidenceUrl] : undefined,
      }),
    onSuccess: async (response) => {
      const queued = response?.result?.report?.status === "REVIEWING";
      toast.show({ tone: "success", message: t(queued ? "reports.queued" : "reports.resolved") });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "mod-reports"] });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "stats"] });
      setResolveOpen(false);
      setNote("");
      setActionError(null);
      setSliderOpen(false);
      setTargetVersion(null);
      setTargetPreview(null);
      setEvidenceFiles(null);
      onClose();
    },
    onError: (error) => setActionError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const openOriginalTarget = async () => {
    if (!report) return;
    await loadOriginalTarget(report);
  };

  const canResolve = Boolean(report && report.moderationStatus !== "PENDING" && report.status !== "RESOLVED" && report.status !== "REJECTED");
  const isDanger = activeAction !== "DISMISS";

  const resetAll = () => {
    setResolveOpen(false);
    setSliderOpen(false);
    setActionError(null);
    setTargetPreview(null);
    setTargetVersion(null);
    setEvidenceFiles(null);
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
                setAction(allowedActionsFor(report.targetType)[0]);
                setResolveOpen(true);
                void loadOriginalTarget(report);
                void loadEvidenceFiles(report.reportId);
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
              {report.moderationStatus === "FAILED" && <p role="alert">{t("reports.moderationFailed")}</p>}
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
                onConfirm={() => resolveMutation.mutate(report)}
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

            <ReportEvidence report={report} preview={targetPreview} files={evidenceFiles} />

            <fieldset style={{ border: 0, margin: 0, padding: 0, display: "grid", gap: 8 }}>
              <legend style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>{t("reports.outcome")}</legend>
              {availableActions.map((item) => (
                <label key={item} className={shared.checkboxRow}>
                  <input
                    type="radio"
                    name="report-action"
                    value={item}
                    checked={activeAction === item}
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

/** Dan chung vi pham trong modal xu ly: mo ta cua nguoi bao cao, trich doan noi dung bi bao cao, link/file dinh kem. */
function ReportEvidence({ report, preview, files }: { report: ReportRow; preview: string | null; files: ReportEvidenceFile[] | null }) {
  const t = useTranslations("admin");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState(false);

  const download = async (file: ReportEvidenceFile) => {
    setDownloadingId(file.id);
    setDownloadError(false);
    try {
      const blob = (await adminApi.downloadReportEvidence(file.id)) as unknown as Blob;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.originalName || "evidence";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setDownloadError(true);
    } finally {
      setDownloadingId(null);
    }
  };

  const hasAny = Boolean(report.description || report.evidenceUrl || preview || (files && files.length > 0));

  return (
    <section className={shared.detailsBox} aria-label={t("reports.evidence")}>
      <div className={shared.stack}>
        <strong>{t("reports.evidence")}</strong>
        {report.description && <p className={shared.excerpt}>{report.description}</p>}
        {preview && (
          <>
            <span>{t("reports.excerpt")}: {shortCode("TG", report.targetId)}</span>
            <p className={shared.excerpt}>{preview}</p>
          </>
        )}
        {report.evidenceUrl && (
          <a className={shared.inlineLink} href={report.evidenceUrl} target="_blank" rel="noreferrer">
            {report.evidenceUrl}
          </a>
        )}
        {(files ?? []).map((file) => (
          <button
            key={file.id}
            type="button"
            className={shared.inlineLink}
            disabled={downloadingId === file.id}
            onClick={() => void download(file)}
          >
            {t("reports.downloadEvidence", { p0: file.originalName || file.id })}
          </button>
        ))}
        {downloadError && <p className={shared.inlineError} role="alert">{t("reports.evidenceDownloadFailed")}</p>}
        {!hasAny && <p>{t("reports.evidenceEmpty")}</p>}
      </div>
    </section>
  );
}
