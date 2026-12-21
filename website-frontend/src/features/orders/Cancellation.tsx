"use client";

import { useState } from "react";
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
import { formatDateTime, formatVnd } from "@/lib/format";
import { orderApi, orderErrorMessage } from "@/marketplace/api/orderApi";
import { type Cancellation, type Order, type OrderRole, cancelMode, unwrap, useRefreshOrder } from "./api";
import ConfirmModal from "./ConfirmModal";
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

/** Huy don (chua tra tien) hoac gui yeu cau huy cho ben kia (don da xac nhan). */
export function CancelDialog({ order, role, open, onOpenChange }: { order: Order; role: OrderRole; open: boolean; onOpenChange: (v: boolean) => void }) {
  return open ? <CancelDialogBody order={order} role={role} onOpenChange={onOpenChange} /> : null;
}

function CancelDialogBody({ order, role, onOpenChange }: { order: Order; role: OrderRole; onOpenChange: (v: boolean) => void }) {
  const t = useTranslations("orders.cancel");
  const toast = useToast();
  const refresh = useRefreshOrder(order.orderId);
  const mode = cancelMode(order, role) ?? "request";
  const reject = role === "PROVIDER" && order.orderStatus === "PENDING_PROVIDER";
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  const [agree, setAgree] = useState(false);
  const noteRequired = mode === "request" || reason === "OTHER";
  const noteOk = !noteRequired || note.trim().length >= NOTE_MIN;

  const send = useMutation({
    meta: { silent: true },
    mutationFn: async () => unwrap<Cancellation>(await orderApi.cancelOrder(order.orderId, { reasonCode: reason, note: note.trim() || undefined })),
    onSuccess: async (res) => {
      toast.show({ tone: "success", message: t(reject ? "doneRejected" : res?.status === "AUTO_APPROVED" ? "doneCancelled" : "doneRequested") });
      onOpenChange(false);
      await refresh();
    },
  });

  return (
    <Modal
      open
      onOpenChange={(v) => !send.isPending && onOpenChange(v)}
      dismissible={!send.isPending}
      title={t(reject ? "titleReject" : mode === "immediate" ? "titleNow" : "titleRequest")}
      description={t(reject ? "helpReject" : mode === "immediate" ? "helpNow" : role === "CLIENT" ? "helpRequestClient" : "helpRequestProvider")}
      footer={
        <>
          <Button variant="secondary" disabled={send.isPending} onClick={() => onOpenChange(false)}>{t("back")}</Button>
          <Button
            variant="danger"
            loading={send.isPending}
            disabled={!reason || !agree}
            onClick={() => { setTouched(true); if (noteOk) send.mutate(); }}
          >
            {t(reject ? "submitReject" : mode === "immediate" ? "submitNow" : "submitRequest")}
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
        {mode === "request" && <p className={styles.warn}>{t(role === "CLIENT" && order.orderStatus !== "CONFIRMED" ? "feeNoteStarted" : "feeNote")}</p>}
        <label className={styles.check}>
          <input type="checkbox" checked={agree} disabled={send.isPending} onChange={(e) => setAgree(e.target.checked)} />
          {t(reject ? "confirmReject" : "confirm")}
        </label>
        {send.isError && <p className={styles.error} role="alert">{orderErrorMessage(send.error)}</p>}
      </div>
    </Modal>
  );
}

/** Trang thai yeu cau huy; ben kia dong y hoac tu choi khi con PENDING. */
export function CancellationCard({ order, role, cancellation: c }: { order: Order; role: OrderRole; cancellation: Cancellation }) {
  const t = useTranslations("orders.cancel");
  const locale = useLocale();
  const toast = useToast();
  const refresh = useRefreshOrder(order.orderId);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const mine = c.requestedByRole === role;
  const canAnswer = !mine && c.status === "PENDING";

  const respond = useMutation({
    meta: { silent: true },
    mutationFn: (accept: boolean) => orderApi.respondCancellation(order.orderId, { accept }),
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
        {c.projectedCancellationFee != null && c.projectedCancellationFee > 0 && (
          <div><dt>{t("projectedFee")}</dt><dd>{formatVnd(c.projectedCancellationFee, locale)}</dd></div>
        )}
        {c.refundPercent != null && <div><dt>{t("refund")}</dt><dd>{c.refundPercent}%</dd></div>}
      </dl>
      {c.note && <p className={styles.quote}>{c.note}</p>}
      <p className={styles.muted}>{t(`explain.${c.status}`)}</p>
      {canAnswer && (
        <div className={styles.formActions}>
          <Button variant="secondary" onClick={() => { respond.reset(); setAnswer(false); }}>{t("decline")}</Button>
          <Button variant="danger" onClick={() => { respond.reset(); setAnswer(true); }}>{t("accept")}</Button>
        </div>
      )}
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
