"use client";

import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { Ban } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatDateTime } from "@/lib/format";
import { newIdempotencyKey, orderApi, orderErrorMessage } from "@/marketplace/api/orderApi";
import { ACTIVE_DISPUTE, type Cancellation, type Order, type OrderRole, cancelMode, unwrap, useOrderDispute, useRefreshOrder } from "./api";
import {
  cancelAttemptSignature,
  clearCancelAttempt,
  getPendingCancelAttempt,
  isUncertainCancelError,
  markCancelAttemptUncertain,
  prepareCancelAttempt,
  reconcileCancelAttempt,
} from "./cancelAttemptStore";
import ConfirmModal from "./ConfirmModal";
import { DisputeDialog } from "./Dispute";
import styles from "./OrderFlow.module.css";

const REASONS: Record<OrderRole, string[]> = {
  CLIENT: ["CHANGED_MIND", "LATE", "QUALITY", "NO_CONTACT", "WRONG_ORDER", "OTHER"],
  PROVIDER: ["OVERLOADED", "OUT_OF_SCOPE", "MISSING_INFO", "OTHER"],
};
const NOTE_MIN = 20;
const NOTE_MAX = 500;

const TONE: Record<string, BadgeTone> = {
  PENDING: "warning",
  AWAITING_ADMIN_DECISION: "info",
  ACCEPTED: "success",
  AUTO_APPROVED: "success",
  DECISION_LINKED: "success",
  REJECTED: "neutral",
};

type DialogProps = { order: Order; role: OrderRole; lateHours?: number; onOpenChange: (v: boolean) => void };

/** Huy ngay (chua tra tien, hoac nguoi ban tre qua 24 gio) hoac gui yeu cau huy cho ben kia. */
export function CancelDialog({ open, ...props }: DialogProps & { open: boolean }) {
  return open ? <CancelDialogBody {...props} /> : null;
}

function CancelDialogBody({ order, role, lateHours, onOpenChange }: DialogProps) {
  const t = useTranslations("orders.cancel");
  const toast = useToast();
  const refresh = useRefreshOrder(order.orderId);
  const mode = cancelMode(order, role, lateHours) ?? "request";
  const reject = role === "PROVIDER" && order.orderStatus === "PENDING_PROVIDER";
  const pending = getPendingCancelAttempt(order.orderId, role);
  const [reason, setReason] = useState(pending?.reasonCode ?? "");
  const [note, setNote] = useState(pending?.note ?? "");
  const [touched, setTouched] = useState(false);
  const [agree, setAgree] = useState(false);
  const noteRequired = mode === "request" || reason === "OTHER";
  const noteOk = !noteRequired || note.trim().length >= NOTE_MIN;

  useEffect(() => {
    if (pending?.uncertain) {
      void refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = useMutation({
    meta: { silent: true },
    mutationFn: async () => {
      const trimmedNote = note.trim() || undefined;
      const sig = cancelAttemptSignature(order.orderId, reason, trimmedNote);
      const reconciliation = await reconcileCancelAttempt(
        order.orderId,
        role,
        sig,
        async () => unwrap<Cancellation>(await orderApi.getCancellation(order.orderId)),
      );
      if (reconciliation.status === "reconciled-exists") {
        return { reconciled: true as const, data: reconciliation.cancellation as Cancellation };
      }
      const attempt = prepareCancelAttempt(order.orderId, role, reason, trimmedNote, newIdempotencyKey);
      try {
        const res = unwrap<Cancellation>(
          await orderApi.cancelOrder(order.orderId, { reasonCode: reason, note: trimmedNote }, attempt.key),
        );
        clearCancelAttempt(order.orderId, role, attempt.key);
        return { reconciled: false as const, data: res };
      } catch (err) {
        if (isUncertainCancelError(err)) {
          markCancelAttemptUncertain(order.orderId, role, attempt.key);
          void refresh();
        } else {
          clearCancelAttempt(order.orderId, role, attempt.key);
        }
        throw err;
      }
    },
    onSuccess: async ({ reconciled, data: res }) => {
      if (!reconciled) {
        toast.show({
          tone: "success",
          message: t(reject ? "doneRejected" : res?.status === "AUTO_APPROVED" || res?.status === "ACCEPTED" ? "doneCancelled" : "doneRequested"),
        });
      }
      onOpenChange(false);
      await refresh();
    },
  });

  return (
    <Modal
      open
      onOpenChange={(v) => !send.isPending && onOpenChange(v)}
      dismissible={!send.isPending}
      title={t(reject ? "titleReject" : mode === "request" ? "titleRequest" : "titleNow")}
      description={t(reject ? "helpReject" : mode === "immediate" ? "helpNow" : mode === "late" ? "helpLate" : order.paymentMethod === "CASH" ? "helpRequestCash" : role === "CLIENT" ? "helpRequestClient" : "helpRequestProvider")}
      footer={
        <>
          <Button variant="secondary" disabled={send.isPending} onClick={() => onOpenChange(false)}>{t("back")}</Button>
          <Button
            variant="danger"
            loading={send.isPending}
            disabled={!reason || !agree}
            onClick={() => { setTouched(true); if (noteOk) send.mutate(); }}
          >
            {t(reject ? "submitReject" : mode === "request" ? "submitRequest" : "submitNow")}
          </Button>
        </>
      }
    >
      <div className={styles.form}>
        <fieldset className={styles.fieldset}>
          <legend className={styles.fieldLabel}>{t("reason")}</legend>
          <div className={styles.choices}>
            {REASONS[role].map((code) => (
              <label key={code} className={clsx(styles.choice, reason === code && styles.choiceOn)}>
                <input type="radio" name="cancel-reason" value={code} checked={reason === code} disabled={send.isPending} onChange={() => setReason(code)} />
                <span>{t(`reasons.${code}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Textarea
          label={t(noteRequired ? "noteRequired" : "noteOptional")}
          rows={4}
          maxLength={NOTE_MAX}
          value={note}
          placeholder={t("notePlaceholder")}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => setTouched(true)}
          hint={t("noteCount", { p0: note.trim().length, p1: NOTE_MAX })}
          error={touched && !noteOk ? t("noteTooShort", { p0: NOTE_MIN }) : undefined}
        />
        {mode === "request" && <p className={styles.warn}>{t("requestNote")}</p>}
        <label className={styles.check}>
          <input type="checkbox" checked={agree} disabled={send.isPending} onChange={(e) => setAgree(e.target.checked)} />
          {t(reject ? "confirmReject" : "confirm")}
        </label>
        {send.isError && <p className={styles.error} role="alert">{orderErrorMessage(send.error)}</p>}
      </div>
    </Modal>
  );
}

/** Vi sao yeu cau ket thuc: may tu huy, khach huy vi tre, hay khep lai vi da giao bai. */
function outcome(c: Cancellation) {
  if (c.status === "AUTO_APPROVED") return c.expiresAt ? "TIMEOUT" : "LATE";
  if (c.status === "REJECTED" && !c.respondedBy && !c.decisionId) return "DELIVERED";
  return c.status;
}

/** Trang thai yeu cau huy; ben kia dong y hoac tu choi khi con PENDING. */
export function CancellationCard({ order, role, cancellation: c }: { order: Order; role: OrderRole; cancellation: Cancellation }) {
  const t = useTranslations("orders.cancel");
  const locale = useLocale();
  const toast = useToast();
  const refresh = useRefreshOrder(order.orderId);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const mine = c.requestedByRole === role;
  const dispute = useOrderDispute(order.orderId);
  const [disputing, setDisputing] = useState(false);
  const beforeDelivery = (order.orderStatus === "CONFIRMED" || order.orderStatus === "IN_PROGRESS") && !order.deliveredAt;
  const running = order.orderStatus === "CONFIRMED" || order.orderStatus === "IN_PROGRESS" || order.orderStatus === "DELIVERED";
  const canAnswer = !mine && c.status === "PENDING" && beforeDelivery;
  const canConfirm = c.status === "AWAITING_ADMIN_DECISION" && !!c.counterpartAgreed && running;
  const canDispute = c.status === "REJECTED" && running && dispute.data !== undefined
    && !(dispute.data && ACTIVE_DISPUTE.includes(dispute.data.status));

  const respond = useMutation({
    meta: { silent: true },
    mutationFn: (accept: boolean) => orderApi.respondCancellation(order.orderId, {
      accept,
      ...(c.attemptId ? { expectedAttemptId: c.attemptId } : {}),
    }),
    onSuccess: async (_r, accept) => {
      setAnswer(null);
      toast.show({ tone: "success", message: t(accept ? "acceptedDone" : "declinedDone") });
      await refresh();
    },
  });

  return (
    <Card padding="lg" as="section" className={styles.card} aria-label={t("cardTitle")}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}><Ban size={18} aria-hidden="true" />{t("cardTitle")}</h2>
        <Badge tone={TONE[c.status] ?? "neutral"} size="sm">{t(`status.${c.status}`)}</Badge>
      </div>
      <p className={styles.muted}>
        {t(mine ? "byYou" : c.requestedByRole === "CLIENT" ? "byClient" : "byProvider", { p0: formatDateTime(c.createdAt, locale) })}
      </p>
      <dl className={styles.summaryBox}>
        <div><dt>{t("reason")}</dt><dd>{t.has(`reasons.${c.reasonCode}`) ? t(`reasons.${c.reasonCode}`) : c.reasonCode}</dd></div>
        {c.status === "PENDING" && c.expiresAt && <div><dt>{t("answerBy")}</dt><dd>{formatDateTime(c.expiresAt, locale)}</dd></div>}
        {!!c.refundPercent && <div><dt>{t("refund")}</dt><dd>{c.refundPercent}%</dd></div>}
      </dl>
      {c.note && <p className={styles.quote}>{c.note}</p>}
      <p className={styles.muted}>{t(`explain.${outcome(c)}`)}</p>
      {canAnswer && (
        <div className={styles.formActions}>
          <Button variant="secondary" onClick={() => { respond.reset(); setAnswer(false); }}>{t("decline")}</Button>
          <Button variant="danger" onClick={() => { respond.reset(); setAnswer(true); }}>{t("accept")}</Button>
        </div>
      )}
      {canConfirm && (
        <div className={styles.formActions}>
          <Button variant="danger" onClick={() => { respond.reset(); setAnswer(true); }}>{t("confirmCancel")}</Button>
        </div>
      )}
      {canDispute && (
        <div className={styles.formActions}>
          <Button variant="secondary" onClick={() => setDisputing(true)}>{t("openDispute")}</Button>
        </div>
      )}
      <DisputeDialog order={order} role={role} open={disputing} onOpenChange={setDisputing} />
      <ConfirmModal
        open={answer !== null}
        onOpenChange={(v) => !respond.isPending && !v && setAnswer(null)}
        title={t(answer ? "acceptTitle" : "declineTitle")}
        description={t(answer ? "acceptText" : "declineText")}
        confirmLabel={t(answer ? "accept" : "decline")}
        variant={answer ? "danger" : "primary"}
        busy={respond.isPending}
        error={respond.isError ? orderErrorMessage(respond.error) : undefined}
        onConfirm={() => answer !== null && respond.mutate(answer)}
      />
    </Card>
  );
}
