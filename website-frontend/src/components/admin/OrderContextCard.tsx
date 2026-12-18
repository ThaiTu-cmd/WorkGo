"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { adminApi } from "@/components/shell/backend";
import { ActorBadge, AdminTable, ListState, StatusBadge, cx, formatDate, formatMoney, useAdminArray, useAdminList } from "./ui";
import styles from "./admin.module.css";

type OrderDetail = {
  order: { orderId: string; orderNumber?: string; title?: string; clientId: string; providerId: string;
    orderStatus: string; executionType: string; paymentMethod?: string; paymentStatus?: string;
    totalAmount?: number; platformFee?: number; providerNetAmount?: number; currency: string };
  snapshot?: { serviceSnapshot?: { title: string }; packageSnapshot?: { name: string; description?: string };
    pricingSnapshot?: { platformFee?: number; providerNetAmount?: number; feePolicyVersionNo?: number; currency?: string } };
  items?: { orderItemId: string; name: string; quantity: number; amount: number }[];
  inputChecklist?: { requirements?: string; submittedAt?: string; acceptedAt?: string; responseDueAt?: string;
    missingReason?: string; providerConfirmedAt?: string; clientConfirmedAt?: string; escalatedAt?: string };
  deliveries?: { deliveryPackageId: string; versionNo: number; message?: string; status: string; deliveredAt?: string;
    files?: { deliveryFileId: string; fileName: string }[] }[];
  revisionRequests?: { revisionRequestId: string; reason: string; status: string; requestedAt?: string; providerResponse?: string }[];
  workEvidences?: { workEvidenceId: string; phase: string; uploadedBy?: string; capturedAt?: string; createdAt?: string }[];
  latestTimer?: { startedAt?: string; dueAt?: string; pausedAt?: string; acceptedAt?: string; remainingSeconds: number;
    extensionReason?: string; activePauses?: Record<string, string> };
};

type Escrow = { escrowAccountId: string; orderId: string; heldAmount: number; status: string; currency: string };
type History = { orderStatusHistoryId: string; fromStatus?: string; toStatus: string; roleName: string; actorId?: string; createdAt: string };

function OrderHistory({ orderId }: { orderId: string }) {
  const t = useTranslations("adminOperations");
  const locale = useLocale();
  const history = useAdminList<History>(page => adminApi.getOrderHistory(orderId, page), orderId);
  return <AdminTable list={history} headers={[t("transition"), t("actor"), t("createdAt")]}>
    {history.items.map(event => <tr key={event.orderStatusHistoryId}>
      <td>{event.fromStatus ?? "—"} → {event.toStatus}</td>
      <td>{event.roleName} <ActorBadge id={event.actorId} /></td><td>{formatDate(event.createdAt, locale)}</td>
    </tr>)}
  </AdminTable>;
}

const tabs = ["orderOverview", "orderInputs", "orderTimer", "history"] as const;

function TimerDeadline({ timer }: { timer: NonNullable<OrderDetail["latestTimer"]> }) {
  const t = useTranslations("adminOperations");
  const locale = useLocale();
  const [now, setNow] = useState(Date.now);
  const active = Boolean(timer.dueAt && !timer.acceptedAt && !timer.pausedAt && !Object.keys(timer.activePauses ?? {}).length);
  useEffect(() => {
    if (!active) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [active]);
  const remaining = active && timer.dueAt ? Math.ceil((Date.parse(timer.dueAt) - now) / 1000) : timer.remainingSeconds;
  return <>
    <dt>{t("responseDueAt")}</dt><dd>{formatDate(timer.dueAt, locale)}</dd>
    <dt>{t("timerRemaining")}</dt><dd>{remaining < 0 ? t("timerOverdue", { seconds: -remaining }) : remaining}</dd>
  </>;
}

export default function OrderContextCard({ orderId }: { orderId: string }) {
  const t = useTranslations("adminOperations");
  const locale = useLocale();
  const [tab, setTab] = useState<typeof tabs[number]>("orderOverview");
  const detail = useAdminArray<OrderDetail>(async () => {
    const { result } = await adminApi.getOrder(orderId);
    if (result?.order?.orderId !== orderId) throw new Error(t("failedRequest"));
    return { result: [result] };
  }, orderId);
  const escrows = useAdminList<Escrow>(async page => {
    const { result } = await adminApi.listEscrows({ orderId, page });
    if (!Array.isArray(result?.content) || result.content.some((row: Escrow) => row.orderId !== orderId)) throw new Error(t("failedRequest"));
    return { result: { ...result, data: result.content } };
  }, orderId);
  const data = !detail.loading && !detail.error ? detail.items[0] : undefined;
  const order = data?.order;
  const pricing = data?.snapshot?.pricingSnapshot;
  const input = data?.inputChecklist;
  const timer = data?.latestTimer;
  const date = (value?: string) => formatDate(value, locale);

  return <section className={cx(styles.card, styles.cardPad, styles.stack)} aria-label={t("orderDetails")}>
    <h3>{t("orderDetails")} · {order?.orderNumber || orderId}</h3>
    <div className={styles.tabs}>{tabs.map(value => <button type="button" key={value}
      aria-pressed={tab === value} className={cx(styles.tab, tab === value && styles.tabActive)}
      onClick={() => setTab(value)}>{t(value)}</button>)}</div>
    {tab !== "history" && <ListState loading={detail.loading} error={detail.error} empty={!data} onRetry={detail.reload} />}
    {tab === "orderOverview" && <>
      {data && order && <>
        <h4>{data.snapshot?.serviceSnapshot?.title || order.title} · {data.snapshot?.packageSnapshot?.name ?? "—"}</h4>
        {data.snapshot?.packageSnapshot?.description && <p>{data.snapshot.packageSnapshot.description}</p>}
        <dl>
          <dt>{t("clientId")}</dt><dd><ActorBadge id={order.clientId} /></dd>
          <dt>{t("providerId")}</dt><dd><ActorBadge id={order.providerId} /></dd>
          <dt>{t("execution")}</dt><dd>{order.executionType} · {order.orderStatus}</dd>
          <dt>{t("payment")}</dt><dd>{order.paymentMethod ?? "—"} · {order.paymentStatus ?? "—"}</dd>
          <dt>{t("amount")}</dt><dd>{formatMoney(locale, order.totalAmount, order.currency)}</dd>
          <dt>{t("platformFee")}</dt><dd>{formatMoney(locale, pricing?.platformFee ?? order.platformFee, pricing?.currency ?? order.currency)}</dd>
          <dt>{t("providerNet")}</dt><dd>{formatMoney(locale, pricing?.providerNetAmount ?? order.providerNetAmount, pricing?.currency ?? order.currency)}</dd>
          {pricing?.feePolicyVersionNo != null && <><dt>{t("version")}</dt><dd>{pricing.feePolicyVersionNo}</dd></>}
        </dl>
        {Boolean(data.items?.length) && <ul>{data.items?.map(item => <li key={item.orderItemId}>{item.name} × {item.quantity} · {formatMoney(locale, item.amount, order.currency)}</li>)}</ul>}
      </>}
      <h4>{t("orderEscrow")}</h4>
      <AdminTable list={escrows} headers={[t("status"), t("amount")]}>
        {escrows.items.map(row => <tr key={row.escrowAccountId}><td><StatusBadge status={row.status} /></td><td>{formatMoney(locale, row.heldAmount, row.currency)}</td></tr>)}
      </AdminTable>
    </>}
    {tab === "orderInputs" && data && <>
      <h4>{t("orderChecklist")}</h4>
      {input ? <><p>{input.requirements} {input.missingReason}</p><dl>
        {(["providerConfirmedAt", "clientConfirmedAt", "submittedAt", "responseDueAt", "acceptedAt", "escalatedAt"] as const).map(field =>
          <div key={field}><dt>{t(field)}</dt><dd>{date(input[field])}</dd></div>)}
      </dl></> : <p>{t("empty")}</p>}
      <h4>{t("orderDeliveries")}</h4>
      {data.deliveries?.length ? <ul>{data.deliveries.map(row => <li key={row.deliveryPackageId}>
        {t("version")} {row.versionNo} · {row.status} · {date(row.deliveredAt)} · {row.message}
        {row.files?.map(file => <div key={file.deliveryFileId}>{file.fileName}</div>)}
      </li>)}</ul> : <p>{t("empty")}</p>}
      <h4>{t("orderRevisions")}</h4>
      {data.revisionRequests?.length ? <ul>{data.revisionRequests.map(row => <li key={row.revisionRequestId}>
        {row.status} · {date(row.requestedAt)} · {row.reason} {row.providerResponse}
      </li>)}</ul> : <p>{t("empty")}</p>}
      <h4>{t("orderEvidence")}</h4>
      {data.workEvidences?.length ? <ul>{data.workEvidences.map(row => <li key={row.workEvidenceId}>
        {row.phase} · {date(row.capturedAt ?? row.createdAt)} · <ActorBadge id={row.uploadedBy} />
      </li>)}</ul> : <p>{t("empty")}</p>}
    </>}
    {tab === "orderTimer" && data && (timer ? <dl>
      <dt>{t("timerStarted")}</dt><dd>{date(timer.startedAt)}</dd>
      <TimerDeadline timer={timer} />
      <dt>{t("timerPaused")}</dt><dd>{date(timer.pausedAt)} {Object.keys(timer.activePauses ?? {}).join(", ")}</dd>
      <dt>{t("acceptedAt")}</dt><dd>{date(timer.acceptedAt)}</dd>
      {timer.extensionReason && <><dt>{t("reason")}</dt><dd>{timer.extensionReason}</dd></>}
    </dl> : <p>{t("empty")}</p>)}
    {tab === "history" && <OrderHistory key={orderId} orderId={orderId} />}
  </section>;
}
