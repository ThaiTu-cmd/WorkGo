"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { formatVnd } from "@/lib/format";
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
import {
  parseSourceEvidenceJson,
  readSourceEvidenceFile,
  type SourceEvidenceMap,
} from "./sourceEvidence";
import shared from "../components/AdminShared.module.css";

export type PayoutRow = {
  payoutId: string;
  payoutCode?: string | null;
  userId?: string | null;
  amount: number;
  currency?: string;
  bankCode?: string | null;
  accountNumber?: string | null;
  accountName?: string | null;
  verifiedBeneficiaryId?: string | null;
  status: string;
  externalReference?: string | null;
  manualConfirmation?: {
    id?: string;
    proposedBy?: string;
    reference?: string;
    reason?: string;
  } | null;
  failureReason?: string | null;
  createdAt?: string | null;
};

type ConfirmMode = "processing" | "paid" | "paid-manually" | "failed" | "unknown" | null;

type Props = {
  payout: PayoutRow | null;
  onClose: () => void;
};

export function PayoutDetailModal({ payout, onClose }: Props) {
  const t = useTranslations("admin");
  const tOps = useTranslations("adminOperations");
  const tUi = useTranslations("ui");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { actorId, sessionKey } = useAdmin();

  const [confirmMode, setConfirmMode] = useState<ConfirmMode>(null);
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [evidenceText, setEvidenceText] = useState("");
  const [evidenceMap, setEvidenceMap] = useState<SourceEvidenceMap | null>(null);
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  const [sliderOpen, setSliderOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const pendingApproval =
    payout?.manualConfirmation?.id && payout.manualConfirmation.proposedBy !== actorId
      ? payout.manualConfirmation
      : null;

  const actionMutation = useMutation({
    mutationFn: ({
      target,
      action,
    }: {
      target: PayoutRow;
      action: "processing" | "paid" | "paid-manually" | "failed" | "unknown";
    }) => {
      const payload: {
        reason: string;
        externalReference?: string;
        sourceEvidence?: SourceEvidenceMap;
        manualConfirmationId?: string;
      } = {
        reason: reason.trim() || `PAYOUT_${action.toUpperCase()}`,
      };
      if (action === "paid" || action === "failed") {
        payload.externalReference = reference.trim();
        payload.sourceEvidence = evidenceMap ?? undefined;
      } else if (action === "paid-manually") {
        payload.externalReference = (pendingApproval?.reference || reference).trim();
        if (pendingApproval?.id) {
          payload.manualConfirmationId = pendingApproval.id;
        }
      }
      return adminApi.markPayout(target.payoutId, action, payload);
    },
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("common.saved") });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "payouts"] });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "stats"] });
      setConfirmMode(null);
      setReference("");
      setReason("");
      setEvidenceText("");
      setEvidenceMap(null);
      setEvidenceError(null);
      setActionError(null);
      setSliderOpen(false);
      onClose();
    },
    onError: (error) => setActionError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const canProcess = Boolean(payout && payout.status === "REQUESTED");
  const canFail = Boolean(payout && ["REQUESTED", "PROCESSING", "UNKNOWN"].includes(payout.status));
  const canPayVerified = Boolean(payout && ["PROCESSING", "UNKNOWN"].includes(payout.status));
  const canPayManual = Boolean(
    payout && ["PROCESSING", "UNKNOWN"].includes(payout.status) && payout.verifiedBeneficiaryId,
  );
  const canMarkUnknown = Boolean(payout && payout.status === "PROCESSING");

  const resetEvidence = () => {
    setEvidenceText("");
    setEvidenceMap(null);
    setEvidenceError(null);
  };

  const resetAll = () => {
    setConfirmMode(null);
    setReference("");
    setReason("");
    resetEvidence();
    setActionError(null);
    setSliderOpen(false);
    onClose();
  };

  const openConfirm = (mode: Exclude<ConfirmMode, null>, initialRef = "") => {
    setReference(initialRef);
    setReason("");
    resetEvidence();
    setActionError(null);
    setConfirmMode(mode);
  };

  const confirmTitle =
    confirmMode === "paid-manually"
      ? pendingApproval
        ? tOps("manualPayoutApprove")
        : t("finance.confirmPaid")
      : confirmMode === "paid"
        ? tOps("paid")
        : confirmMode === "failed"
          ? t("finance.markFailed")
          : confirmMode === "processing"
            ? t("finance.markProcessing")
            : confirmMode === "unknown"
              ? tOps("unknown")
              : "";

  const requiresSourceEvidence = confirmMode === "failed" || confirmMode === "paid";
  const requiresReference = requiresSourceEvidence || confirmMode === "paid-manually";
  const effectiveReference = confirmMode === "paid-manually" && pendingApproval?.reference
    ? pendingApproval.reference
    : reference;

  const confirmDisabled =
    (requiresReference && !effectiveReference.trim()) ||
    (requiresSourceEvidence && !evidenceMap) ||
    ((confirmMode === "failed" || confirmMode === "paid" || confirmMode === "unknown") && !reason.trim());

  return (
    <>
      <AdminModal
        open={Boolean(payout) && !confirmMode}
        onOpenChange={(open) => {
          if (!open) resetAll();
        }}
        title={
          payout ? (
            <span className={shared.titleRow}>
              <span>{t("sections.payouts")} · {payout.payoutCode || shortCode("PO", payout.payoutId)}</span>
              <CopyIdButton value={payout.payoutId} label={t("copyId")} copiedMessage={t("copiedId")} />
            </span>
          ) : ""
        }
        actions={
          payout && (canProcess || canFail || canPayVerified || canPayManual || canMarkUnknown) ? (
            <>
              {canProcess && (
                <Button variant="secondary" onClick={() => openConfirm("processing")}>
                  {t("finance.markProcessing")}
                </Button>
              )}
              {canMarkUnknown && (
                <Button variant="secondary" onClick={() => openConfirm("unknown")}>
                  {tOps("unknown")}
                </Button>
              )}
              {canFail && (
                <Button variant="secondary" onClick={() => openConfirm("failed", payout.externalReference ?? "")}>
                  {t("finance.markFailed")}
                </Button>
              )}
              {canPayVerified && (
                <Button variant="secondary" onClick={() => openConfirm("paid", payout.externalReference ?? "")}>
                  {tOps("paid")}
                </Button>
              )}
              {canPayManual && (
                <Button
                  variant="dark"
                  onClick={() =>
                    openConfirm(
                      "paid-manually",
                      pendingApproval?.reference ?? payout.manualConfirmation?.reference ?? payout.externalReference ?? "",
                    )
                  }
                >
                  {pendingApproval ? tOps("manualPayoutApprove") : t("finance.confirmPaid")}
                </Button>
              )}
            </>
          ) : undefined
        }
      >
        {payout && (
          <div className={shared.summary}>
            <AdminStatusBadge status={payout.status} />
            <h2>{payout.bankCode || payout.payoutCode || shortCode("PO", payout.payoutId)}</h2>
            <div className={shared.pairs}>
              <AdminDetailPair label={t("finance.amount")} value={formatVnd(payout.amount, locale)} />
              <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(payout.createdAt, locale)} />
              <AdminDetailPair label={t("finance.bank")} value={payout.bankCode || t("common.missing")} />
              <AdminDetailPair label={t("finance.accountNumber")} value={payout.accountNumber || t("common.missing")} />
              <AdminDetailPair label={t("finance.accountName")} value={payout.accountName || t("common.missing")} />
              {payout.externalReference && (
                <AdminDetailPair label={t("finance.reference")} value={payout.externalReference} />
              )}
              {payout.failureReason && <AdminDetailPair label={t("common.note")} value={payout.failureReason} />}
            </div>
          </div>
        )}
      </AdminModal>

      <AdminModal
        open={Boolean(payout && confirmMode)}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmMode(null);
            setSliderOpen(false);
            setActionError(null);
          }
        }}
        dismissible={!sliderOpen && !actionMutation.isPending}
        title={confirmTitle}
        actions={
          payout && confirmMode ? (
            <>
              <Button
                variant="secondary"
                disabled={actionMutation.isPending}
                onClick={() => setConfirmMode(null)}
              >
                {t("common.cancel")}
              </Button>
              <SlideConfirm
                tone={confirmMode === "failed" ? "danger" : "positive"}
                buttonVariant="dark"
                triggerLabel={t("common.confirm")}
                sliderLabel={confirmMode === "failed" ? t("common.slideDanger") : t("common.slideConfirm")}
                disabled={confirmDisabled}
                loading={actionMutation.isPending}
                onOpenChange={setSliderOpen}
                onConfirm={() => actionMutation.mutateAsync({ target: payout, action: confirmMode })}
              />
            </>
          ) : undefined
        }
      >
        {payout && confirmMode && (
          <div className={shared.stack}>
            <div className={shared.summary}>
              <AdminStatusBadge status={payout.status} />
              <div className={shared.pairs}>
                <AdminDetailPair label={t("finance.bank")} value={payout.bankCode || t("common.missing")} />
                <AdminDetailPair label={t("finance.accountNumber")} value={payout.accountNumber || t("common.missing")} />
                <AdminDetailPair label={t("finance.accountName")} value={payout.accountName || t("common.missing")} />
                <AdminDetailPair label={t("finance.amount")} value={formatVnd(payout.amount, locale)} />
                <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(payout.createdAt, locale)} />
              </div>
            </div>

            {requiresReference && (
              <>
                <Input
                  label={t("finance.reference")}
                  required
                  maxLength={255}
                  readOnly={confirmMode === "paid-manually" && Boolean(pendingApproval?.reference)}
                  value={effectiveReference}
                  placeholder="VCB-..."
                  onChange={(event) => setReference(event.target.value)}
                />
                {confirmMode === "paid-manually" && (
                  <p style={{ margin: 0, fontSize: 13 }}>
                    {pendingApproval ? tOps("manualPayoutApprovalInstructions") : t("finance.manualNotice")}
                  </p>
                )}
              </>
            )}

            {requiresSourceEvidence && (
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
                        setEvidenceError(tErr("3707"));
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
                  placeholder='{"merchant":"...","kind":"PAYOUT","signature":"..."}'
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
                    setEvidenceError(parsed ? null : tErr("3707"));
                  }}
                />
                {evidenceError && <p className={shared.inlineError} role="alert">{evidenceError}</p>}
              </div>
            )}

            {confirmMode !== "processing" && (
              <Textarea
                label={t("common.reason")}
                required={confirmMode === "failed" || confirmMode === "paid" || confirmMode === "unknown"}
                rows={2}
                maxLength={1000}
                value={reason}
                placeholder={t("common.otherReasonPlaceholder")}
                onChange={(event) => setReason(event.target.value)}
              />
            )}

            {actionError && <p className={shared.inlineError} role="alert">{actionError}</p>}
          </div>
        )}
      </AdminModal>
    </>
  );
}
