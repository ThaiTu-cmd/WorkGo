"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Banknote, Camera, ImagePlus, KeyRound } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { SkeletonText } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { formatDateTime, formatVnd } from "@/lib/format";
import { orderApi, orderErrorMessage } from "@/marketplace/api/orderApi";
import { paymentApi } from "@/marketplace/api/paymentApi";
import {
  type Evidence, type EvidencePhase, type OnsiteExecution, type Order, type OrderRole, EVIDENCE_PHASES,
  unwrap, useCashReturn, useCheckinCode, useEvidence, useOrderImage, useRefreshOrder,
} from "./api";
import ConfirmModal from "./ConfirmModal";
import { EvidenceDialog } from "./OnsiteDialogs";
import styles from "./OrderFlow.module.css";

/** Khach: ma check-in dua nguoi ban khi ho den (chi khi don CONFIRMED). */
export function CheckinCodeCard({ order }: { order: Order }) {
  const t = useTranslations("orders.checkin");
  const code = useCheckinCode(order.orderId, true);
  return (
    <Card padding="lg" as="section" className={styles.card} aria-label={t("codeTitle")}>
      <h2 className={styles.cardTitle}><KeyRound size={18} aria-hidden="true" />{t("codeTitle")}</h2>
      {code.isPending ? (
        <SkeletonText lines={2} />
      ) : code.isError || !code.data ? (
        <p className={styles.muted}>{code.isError ? orderErrorMessage(code.error) : t("codeMissing")}</p>
      ) : (
        <>
          <div><span className={styles.code} aria-label={t("codeAria", { p0: code.data.split("").join(" ") })}>{code.data}</span></div>
          <p className={styles.muted}>{t("codeHelp")}</p>
        </>
      )}
    </Card>
  );
}

/** Anh bang chung theo giai doan. Nguoi ban them anh khi dang lam (IN_PROGRESS + IN_SERVICE). */
export function EvidenceCard({ order, role, onsite }: { order: Order; role: OrderRole; onsite?: OnsiteExecution | null }) {
  const t = useTranslations("orders.evidence");
  const evidence = useEvidence(order.orderId);
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<Evidence | null>(null);
  const canUpload = role === "PROVIDER" && order.orderStatus === "IN_PROGRESS" && onsite?.status === "IN_SERVICE";
  const items = evidence.data ?? [];
  const nextPhase: EvidencePhase = (["BEFORE", "DURING", "AFTER"] as const).find((p) => !items.some((e) => e.phase === p)) ?? "AFTER";
  const hasAfter = items.some((e) => e.phase === "AFTER");

  return (
    <Card padding="lg" as="section" className={styles.card} aria-label={t("title")}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}><Camera size={18} aria-hidden="true" />{t("title")}</h2>
        {canUpload && <Button size="sm" leftIcon={<ImagePlus size={14} />} onClick={() => setAdding(true)}>{t("add")}</Button>}
      </div>
      {canUpload && !hasAfter && <p className={styles.warn}>{t("afterNeeded")}</p>}
      {evidence.isPending ? (
        <SkeletonText lines={3} />
      ) : evidence.isError ? (
        <>
          <p className={styles.error} role="alert">{orderErrorMessage(evidence.error)}</p>
          <div><Button variant="secondary" size="sm" onClick={() => evidence.refetch()}>{t("retry")}</Button></div>
        </>
      ) : items.length === 0 ? (
        <p className={styles.muted}>{t(role === "PROVIDER" ? (canUpload ? "emptyProviderNow" : "emptyProvider") : "emptyClient")}</p>
      ) : (
        EVIDENCE_PHASES.filter((p) => items.some((e) => e.phase === p)).map((p) => (
          <div key={p} className={styles.fieldGroup}>
            <h3 className={styles.phaseTitle}>
              {t(`phases.${p}`)} <Badge size="sm">{items.filter((e) => e.phase === p).length}</Badge>
            </h3>
            <ul className={styles.photos}>
              {items.filter((e) => e.phase === p).map((e) => (
                <EvidenceTile key={e.workEvidenceId} orderId={order.orderId} evidence={e} onOpen={() => setViewing(e)} />
              ))}
            </ul>
          </div>
        ))
      )}
      <EvidenceDialog order={order} open={adding} onOpenChange={setAdding} defaultPhase={nextPhase} />
      {viewing && <EvidenceLightbox orderId={order.orderId} evidence={viewing} onClose={() => setViewing(null)} />}
    </Card>
  );
}

function useEvidenceSrc(orderId: string, e: Evidence) {
  const img = useOrderImage(orderId, e.storedFileId);
  if (e.storedFileId) return img.data;
  return /^https?:\/\//i.test(e.fileUrl ?? "") ? e.fileUrl! : undefined;
}

function EvidenceTile({ orderId, evidence: e, onOpen }: { orderId: string; evidence: Evidence; onOpen: () => void }) {
  const t = useTranslations("orders.evidence");
  const locale = useLocale();
  const src = useEvidenceSrc(orderId, e);
  const when = formatDateTime(e.capturedAt || e.createdAt, locale);
  return (
    <li className={styles.photo}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- object URL tu API co token
        <img src={src} alt="" loading="lazy" />
      ) : (
        <span className={styles.photoEmpty}><Camera size={22} aria-hidden="true" /></span>
      )}
      <button type="button" className={styles.photoBtn} aria-label={t("open", { p0: t(`phases.${e.phase}`), p1: when })} onClick={onOpen} />
      <span className={styles.photoMeta}>{when}</span>
    </li>
  );
}

function EvidenceLightbox({ orderId, evidence: e, onClose }: { orderId: string; evidence: Evidence; onClose: () => void }) {
  const t = useTranslations("orders.evidence");
  const locale = useLocale();
  const src = useEvidenceSrc(orderId, e);
  const geo = e.latitude != null && e.longitude != null ? `${e.latitude.toFixed(5)}, ${e.longitude.toFixed(5)}` : null;
  return (
    <Modal open onOpenChange={(v) => !v && onClose()} size="lg" title={t(`phases.${e.phase}`)} description={formatDateTime(e.capturedAt || e.createdAt, locale)}>
      <div className={styles.form}>
        {/* eslint-disable-next-line @next/next/no-img-element -- object URL tu API co token */}
        {src ? <img className={styles.lightbox} src={src} alt={t("photoAlt", { p0: t(`phases.${e.phase}`) })} /> : <SkeletonText lines={4} />}
        <p className={styles.muted}>{geo ? t("takenAt", { p0: geo }) : t("noLocation")}</p>
      </div>
    </Modal>
  );
}

/** Don tien mat: nguoi ban xac nhan so tien da nhan, khach ghi so tien da tra, va bien nhan tra lai tien (neu huy). */
export function CashCard({ order, role, onsite }: { order: Order; role: OrderRole; onsite?: OnsiteExecution | null }) {
  const t = useTranslations("orders.cash");
  const locale = useLocale();
  const toast = useToast();
  const refresh = useRefreshOrder(order.orderId);
  const total = Number(order.totalAmount ?? 0);
  const [amount, setAmount] = useState(String(total || ""));
  const [confirming, setConfirming] = useState(false);
  const active = ["IN_PROGRESS", "DELIVERED"].includes(order.orderStatus)
    || (order.orderStatus === "COMPLETED" && order.paymentStatus === "CASH_ON_SITE");
  const providerMay = role === "PROVIDER" && active && !onsite?.cashReceivedAt;
  const clientMay = role === "CLIENT" && active && !onsite?.clientCashPaidAt;
  const cashReturn = useCashReturn(order.orderId, order.orderStatus === "CANCELLED");
  const value = Number(amount);
  const valid = /^\d+$/.test(amount.trim()) && Number.isSafeInteger(value) && value <= total;

  const record = useMutation({
    meta: { silent: true },
    mutationFn: () => (role === "PROVIDER" ? orderApi.confirmCashReceived(order.orderId, value) : orderApi.recordCashPaid(order.orderId, value)),
    onSuccess: async () => {
      setConfirming(false);
      toast.show({ tone: "success", message: t(role === "PROVIDER" ? "receivedDone" : "paidDone") });
      await refresh();
    },
  });

  const returned = useMutation({
    meta: { silent: true },
    mutationFn: async () => {
      const r = cashReturn.data!;
      const res = unwrap<{ decisionId?: string; status?: string; cashReturnDue?: number }>(await paymentApi.confirmCashReturn(r.decisionId, r.cashReturnDue));
      if (res?.decisionId !== r.decisionId || res?.status !== "COMPLETED") throw new Error(t("returnMismatch"));
    },
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("returnDone") });
      await cashReturn.refetch();
    },
  });

  const short = onsite?.actualReceivedAmount != null && Number(onsite.actualReceivedAmount) < total && !onsite.cashReceivedAt;

  return (
    <Card padding="lg" as="section" className={styles.card} aria-label={t("title")}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}><Banknote size={18} aria-hidden="true" />{t("title")}</h2>
        <Badge tone={onsite?.cashReceivedAt ? "success" : "neutral"} size="sm">{t(onsite?.cashReceivedAt ? "stateReceived" : "stateWaiting")}</Badge>
      </div>
      <p className={styles.muted}>{t(role === "PROVIDER" ? "helpProvider" : "helpClient", { p0: formatVnd(total, locale) })}</p>
      <dl className={styles.summaryBox}>
        <div><dt>{t("due")}</dt><dd>{formatVnd(total, locale)}</dd></div>
        <div>
          <dt>{t("clientSays")}</dt>
          <dd>{onsite?.clientCashPaidAmount != null ? formatVnd(onsite.clientCashPaidAmount, locale) : t("notRecorded")}</dd>
        </div>
        <div>
          <dt>{t("providerSays")}</dt>
          <dd>
            {onsite?.actualReceivedAmount != null ? formatVnd(onsite.actualReceivedAmount, locale) : t("notRecorded")}
            {onsite?.cashReceivedAt ? ` · ${formatDateTime(onsite.cashReceivedAt, locale)}` : ""}
          </dd>
        </div>
      </dl>
      {short && <p className={styles.warn}>{t("short")}</p>}

      {(providerMay || clientMay) && (
        <form className={styles.inset} onSubmit={(e) => { e.preventDefault(); if (valid) { record.reset(); setConfirming(true); } }}>
          <div className={styles.form}>
            <Input
              label={t(role === "PROVIDER" ? "receivedLabel" : "paidLabel")}
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
              hint={t("amountHint", { p0: formatVnd(total, locale) })}
              error={amount && !valid ? t("amountInvalid", { p0: formatVnd(total, locale) }) : undefined}
            />
            <div className={styles.formActions}>
              <Button type="submit" disabled={!valid}>{t(role === "PROVIDER" ? "recordReceived" : "recordPaid")}</Button>
            </div>
          </div>
        </form>
      )}

      {cashReturn.data && (
        <div className={styles.inset}>
          <p className={styles.muted}>{t("returnSummary", { p0: formatVnd(cashReturn.data.cashReturnDue, locale), p1: formatVnd(cashReturn.data.feeAmount, locale) })}</p>
          <p className={styles.muted}>{t(cashReturn.data.status === "COMPLETED" ? "returnCompleted" : "returnAwaiting")}</p>
          {role === "CLIENT" && cashReturn.data.status === "AWAITING_CASH_RETURN" && (
            <div className={styles.formActions}>
              <Button loading={returned.isPending} onClick={() => returned.mutate()}>{t("confirmReturn")}</Button>
            </div>
          )}
          {returned.isError && <p className={styles.error} role="alert">{returned.error instanceof Error && !("code" in returned.error) ? returned.error.message : orderErrorMessage(returned.error)}</p>}
        </div>
      )}
      {cashReturn.isError && <p className={styles.error} role="alert">{orderErrorMessage(cashReturn.error)}</p>}

      <ConfirmModal
        open={confirming}
        onOpenChange={(v) => !record.isPending && setConfirming(v)}
        title={t(role === "PROVIDER" ? "confirmReceivedTitle" : "confirmPaidTitle")}
        description={t(role === "PROVIDER" ? "confirmReceivedText" : "confirmPaidText", { p0: formatVnd(value, locale) })}
        confirmLabel={t(role === "PROVIDER" ? "recordReceived" : "recordPaid")}
        busy={record.isPending}
        error={record.isError ? orderErrorMessage(record.error) : undefined}
        onConfirm={() => record.mutate()}
      />
    </Card>
  );
}
