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
  status: string;
  externalReference?: string | null;
  manualConfirmation?: { id?: string; reference?: string; reason?: string } | null;
  failureReason?: string | null;
  createdAt?: string | null;
};

type ConfirmMode = "processing" | "paid-manually" | "failed" | null;

type Props = {
  payout: PayoutRow | null;
  onClose: () => void;
};

export function PayoutDetailModal({ payout, onClose }: Props) {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { sessionKey } = useAdmin();

  const [confirmMode, setConfirmMode] = useState<ConfirmMode>(null);
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [sliderOpen, setSliderOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const actionMutation = useMutation({
    mutationFn: ({ target, action }: { target: PayoutRow; action: "processing" | "paid-manually" | "failed" }) =>
      adminApi.markPayout(target.payoutId, action, {
        reason: reason.trim() || `PAYOUT_${action.toUpperCase()}`,
        externalReference: reference.trim() || undefined,
        manualConfirmationId: target.manualConfirmation?.id,
      }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("common.saved") });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "payouts"] });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "stats"] });
      setConfirmMode(null);
      setReference("");
      setReason("");
      setActionError(null);
      setSliderOpen(false);
      onClose();
    },
    onError: (error) => setActionError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const canProcess = Boolean(payout && payout.status === "REQUESTED");
  const canSettle = Boolean(payout && ["REQUESTED", "PROCESSING", "UNKNOWN"].includes(payout.status));

  const resetAll = () => {
    setConfirmMode(null);
    setReference("");
    setReason("");
    setActionError(null);
    setSliderOpen(false);
    onClose();
  };

  const confirmTitle =
    confirmMode === "paid-manually"
      ? t("finance.confirmPaid")
      : confirmMode === "failed"
        ? t("finance.markFailed")
        : confirmMode === "processing"
          ? t("finance.markProcessing")
          : "";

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
          payout && canSettle ? (
            <>
              {canProcess && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setReason("");
                    setActionError(null);
                    setConfirmMode("processing");
                  }}
                >
                  {t("finance.markProcessing")}
                </Button>
              )}
              <Button
                variant="secondary"
                onClick={() => {
                  setReason("");
                  setActionError(null);
                  setConfirmMode("failed");
                }}
              >
                {t("finance.markFailed")}
              </Button>
              <Button
                variant="dark"
                onClick={() => {
                  setReference(payout.externalReference ?? "");
                  setReason("");
                  setActionError(null);
                  setConfirmMode("paid-manually");
                }}
              >
                {t("finance.confirmPaid")}
              </Button>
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
                disabled={
                  (confirmMode === "paid-manually" && !reference.trim()) ||
                  (confirmMode === "failed" && !reason.trim())
                }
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

            {confirmMode === "paid-manually" && (
              <>
                <Input
                  label={t("finance.reference")}
                  required
                  maxLength={120}
                  value={reference}
                  placeholder="VCB-..."
                  onChange={(event) => setReference(event.target.value)}
                />
                <p style={{ margin: 0, fontSize: 13 }}>{t("finance.manualNotice")}</p>
              </>
            )}

            {confirmMode !== "processing" && (
              <Textarea
                label={t("common.reason")}
                required={confirmMode === "failed"}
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
