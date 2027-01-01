"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { useSiteNav } from "@/components/layout/SiteNav";
import { orderApi, orderErrorMessage } from "@/marketplace/api/orderApi";
import { type Execution, type Order, type OrderRole, canRequestAgain, cancelMode, ACTIVE_DISPUTE, useCancellation, useOrderDispute, useRefreshOrder, useReviewStatus } from "./api";
import { DisputeDialog } from "./Dispute";
import { CancelDialog } from "./Cancellation";
import { useLateness } from "./DeadlineCards";
import ConfirmModal from "./ConfirmModal";
import { DeliverDialog, RevisionDialog } from "./DigitalDialogs";
import { CheckinDialog } from "./OnsiteDialogs";
import styles from "./OrderDetailPage.module.css";

// Thao tac theo vai + trang thai. "run" = goi thang API sau khi xac nhan; "go" = sang trang khac;
// "dialog" = mo hop thoai rieng (giao bai, yeu cau sua, check-in, huy...).
export type ActionId =
  | "acceptOrder" | "pay" | "acceptDigital" | "acceptOnsite" | "acceptOnsiteCash"
  | "deliver" | "revision" | "checkin" | "completeOnsite"
  | "review" | "dispute" | "cancel";
export type DialogId = "deliver" | "revision" | "checkin" | "cancel" | "dispute";

type RunAction = { kind: "run"; id: ActionId; call: (orderId: string) => Promise<unknown>; confirm?: boolean; primary?: boolean };
type GoAction = { kind: "go"; id: ActionId; primary?: boolean; label?: string };
type DialogAction = { kind: "dialog"; id: DialogId; primary?: boolean; label?: string };
type Action = RunAction | GoAction | DialogAction;

const DISPUTE_WINDOW_MS = 14 * 86_400_000;

/** hasCancellation / hasDispute: da co thi khong hien nut tuong ung (moi don chi mot cai dang mo). */
export function actionsFor(order: Order, role: OrderRole, now: number, hasCancellation = false, hasDispute = false, reviewed = false, lateHours = 0): Action[] {
  const review: GoAction = reviewed ? { kind: "go", id: "review", label: "seeReview" } : { kind: "go", id: "review", primary: true };
  const s = order.orderStatus;
  const digital = order.executionType === "DIGITAL";
  const onsite = order.executionType === "ONSITE";
  const cash = order.paymentMethod === "CASH";
  const list: Action[] = [];
  if (role === "PROVIDER") {
    if (s === "PENDING_PROVIDER") list.push({ kind: "run", id: "acceptOrder", call: orderApi.acceptOrder, primary: true });
    if (s === "COMPLETED") list.push(review);
    if (s === "IN_PROGRESS" && digital) list.push({ kind: "dialog", id: "deliver", primary: true });
    if (s === "CONFIRMED" && onsite) list.push({ kind: "dialog", id: "checkin", primary: true });
    if (s === "IN_PROGRESS" && onsite) list.push({ kind: "run", id: "completeOnsite", call: orderApi.completeOnsite, confirm: true, primary: true });
  } else {
    if (s === "PENDING_PAYMENT" && !cash) list.push({ kind: "go", id: "pay", primary: true });
    if (s === "DELIVERED" && digital) list.push({ kind: "run", id: "acceptDigital", call: orderApi.acceptDigital, confirm: true, primary: true });
    if (s === "DELIVERED" && digital) list.push({ kind: "dialog", id: "revision" });
    if (s === "DELIVERED" && onsite) list.push({ kind: "run", id: cash ? "acceptOnsiteCash" : "acceptOnsite", call: orderApi.acceptOnsite, confirm: true, primary: true });
    if (s === "COMPLETED") list.push(review);
  }
  const recent = s !== "COMPLETED" || !order.completedAt || !now || now - Date.parse(order.completedAt) <= DISPUTE_WINDOW_MS;
  if ((s === "IN_PROGRESS" || s === "DELIVERED" || s === "COMPLETED") && recent && !hasDispute) list.push({ kind: "dialog", id: "dispute" });
  const mode = cancelMode(order, role, lateHours);
  if (mode && (!hasCancellation || mode === "late")) {
    const reject = role === "PROVIDER" && s === "PENDING_PROVIDER";
    list.push({ kind: "dialog", id: "cancel", label: reject ? "rejectOrder" : mode === "request" ? "cancelRequest" : "cancelNow" });
  }
  return list;
}

export default function OrderActions({ order, role, execution, now }: { order: Order; role: OrderRole; execution?: Execution | null; now: number }) {
  const effectiveOrder = execution?.deliveredAt && !order.deliveredAt
    ? { ...order, deliveredAt: execution.deliveredAt }
    : order;
  const t = useTranslations("orders.action");
  const toast = useToast();
  const { navigate } = useSiteNav();
  const refresh = useRefreshOrder(order.orderId);
  const [confirming, setConfirming] = useState<RunAction | null>(null);
  const [dialog, setDialog] = useState<DialogId | null>(null);
  const cancellation = useCancellation(order.orderId);
  // Chua biet co yeu cau huy chua thi tam an nut huy.
  const dispute = useOrderDispute(order.orderId);
  const disputeOpen = dispute.data === undefined || (!!dispute.data && ACTIVE_DISPUTE.includes(dispute.data.status));
  const reviewStatus = useReviewStatus(order.orderId, order.orderStatus === "COMPLETED");
  const lateness = useLateness(order, role === "CLIENT" && order.executionType === "DIGITAL" && order.orderStatus === "IN_PROGRESS" && !effectiveOrder.deliveredAt);
  const lateHours = lateness.data?.responsibleLateHours ?? 0;
  const c = cancellation.data;
  const cancelUsed = c === undefined || (c !== null && !canRequestAgain(c, role));
  const actions = actionsFor(effectiveOrder, role, now, cancelUsed, disputeOpen, !!reviewStatus.data?.myReviewSubmitted, lateHours);

  const run = useMutation({
    meta: { silent: true },
    mutationFn: (a: RunAction) => a.call(order.orderId),
    onSuccess: async (_res, a) => {
      setConfirming(null);
      toast.show({ tone: "success", message: t(`${a.id}Done`) });
      await refresh();
    },
    onError: (err, a) => {
      if (!a.confirm) toast.show({ tone: "danger", message: orderErrorMessage(err) });
    },
  });

  const go = (a: GoAction) => {
    if (a.id === "pay") navigate("order-payment", { orderId: order.orderId });
    else if (a.id === "review") navigate("review-form", { orderId: order.orderId });
  };

  if (actions.length === 0) return null;
  return (
    <div className={styles.actions}>
      {actions.map((a) => (
        <Button
          key={a.id}
          variant={a.primary ? "dark" : a.id === "cancel" ? "ghost" : "secondary"}
          loading={run.isPending && run.variables?.id === a.id}
          disabled={run.isPending}
          onClick={() => {
            if (a.kind === "go") go(a);
            else if (a.kind === "dialog") setDialog(a.id);
            else if (a.confirm) { run.reset(); setConfirming(a); }
            else run.mutate(a);
          }}
        >
          {t(a.kind !== "run" && a.label ? a.label : a.id)}
        </Button>
      ))}
      <DeliverDialog order={order} open={dialog === "deliver"} onOpenChange={(v) => setDialog(v ? "deliver" : null)} />
      <RevisionDialog order={order} open={dialog === "revision"} onOpenChange={(v) => setDialog(v ? "revision" : null)} />
      <CheckinDialog order={order} open={dialog === "checkin"} onOpenChange={(v) => setDialog(v ? "checkin" : null)} />
      <CancelDialog order={effectiveOrder} role={role} lateHours={lateHours} open={dialog === "cancel"} onOpenChange={(v) => setDialog(v ? "cancel" : null)} />
      <DisputeDialog order={order} role={role} open={dialog === "dispute"} onOpenChange={(v) => setDialog(v ? "dispute" : null)} />
      {confirming && (
        <ConfirmModal
          open
          onOpenChange={(v) => !v && setConfirming(null)}
          title={t(`${confirming.id}Title`)}
          description={t(`${confirming.id}Text`)}
          confirmLabel={t(confirming.id)}
          busy={run.isPending}
          error={run.isError ? orderErrorMessage(run.error) : undefined}
          onConfirm={() => run.mutate(confirming)}
        />
      )}
    </div>
  );
}
