"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { AlertTriangle, Check, CheckCircle2, Clock, FlaskConical, ShieldCheck, Wallet, XCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton, SkeletonText } from "@/components/ui/Skeleton";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import RequireAuth from "@/components/layout/RequireAuth";
import { markHomeIntent, useSiteNav } from "@/components/layout/SiteNav";
import WalletTopUpEmbed from "@/components/pages/payment/WalletTopUpEmbed";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDateTime, formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { orderApi, orderErrorMessage } from "@/marketplace/api/orderApi";
import { ORDER_PAYMENT_TIMEOUT_MINUTES, isPaymentWaiting, paymentApi, paymentErrorMessage } from "@/marketplace/api/paymentApi";
import OrderStatusBadge from "@/marketplace/pages/OrderDashboard/components/OrderStatusBadge";
import { CheckinCode } from "@/marketplace/pages/OrderDashboard/components/OrderFlowDialogs";
import { orderLabel } from "@/marketplace/utils/orderNumber";
import checkoutStyles from "@/features/checkout/CheckoutPage.module.css";
import styles from "./OrderPayPage.module.css";

// Cong thanh toan chi dua trinh duyet ve; tien duoc xac nhan qua IPN nen hoi lai mot luc.
const POLL_INTERVAL_MS = 3000;
const POLL_LIMIT = 40;
// Ma check-in doc duoc sau khi order-service nhan tin tu payment-service mot chut.
const CODE_RETRY_MS = 2000;
const CODE_RETRY_LIMIT = 5;

type Order = {
  orderId: string;
  orderNumber?: string;
  orderStatus: string;
  paymentMethod?: string;
  executionType?: string;
  title?: string;
  totalAmount: number | string;
  platformFee?: number | string | null;
  createdAt?: string;
  placedAt?: string;
};
type Payment = {
  paymentId: string;
  paymentCode?: string;
  orderId?: string;
  status: string;
  gateway?: string;
  amount: number | string;
  paidAt?: string;
  expiresAt?: string;
  paymentUrl?: string;
  failureMessage?: string;
};

const unwrap = <T,>(res: unknown): T | null => ((res as { result?: T })?.result ?? (res as T) ?? null);
const errorText = (err: unknown, fallback: string, toMessage: (e: unknown) => string) =>
  (err as { status?: number })?.status ? toMessage(err) : fallback;

const orderKey = (orderId: string) => ["order", "detail", orderId] as const;
const fetchOrder = async (orderId: string) => unwrap<{ order?: Order }>(await orderApi.getOrder(orderId))?.order ?? null;

/** /orders/[id]/pay (tra don bang vi) va /payments/[id] (theo doi mot giao dich cong). */
export default function OrderPayPage({ orderId, paymentId, topUpId, gatewayResult }: {
  orderId?: string;
  paymentId?: string;
  topUpId?: string;
  gatewayResult?: string;
}) {
  return (
    <RequireAuth>
      {paymentId
        ? <PaymentStatusView key={paymentId} paymentId={paymentId} gatewayResult={gatewayResult} />
        : <PayOrderView key={`${orderId}:${topUpId ?? ""}`} orderId={orderId!} topUpId={topUpId} />}
    </RequireAuth>
  );
}

function Stepper({ done }: { done: boolean }) {
  const t = useTranslations("checkout");
  return (
    <ol className={checkoutStyles.stepper} aria-label={t("steps")}>
      <li className={checkoutStyles.stepDone}><span className={checkoutStyles.stepDot}><Check size={14} /></span>{t("stepDetails")}</li>
      <li className={checkoutStyles.stepLine} aria-hidden="true" />
      <li className={checkoutStyles.stepDone}><span className={checkoutStyles.stepDot}><Check size={14} /></span>{t("stepConfirm")}</li>
      <li className={checkoutStyles.stepLine} aria-hidden="true" />
      <li className={done ? checkoutStyles.stepDone : checkoutStyles.stepActive} aria-current="step">
        <span className={checkoutStyles.stepDot}>{done ? <Check size={14} /> : 3}</span>{t("stepPay")}
      </li>
    </ol>
  );
}

/** Khung ket qua o giua trang (thanh cong / that bai / dang cho). */
function ResultCard({ icon, tone, title, children, actions }: {
  icon: ReactNode;
  tone: "success" | "danger" | "warning" | "neutral";
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <Card padding="lg" className={styles.result} aria-live="polite" role={tone === "danger" ? "alert" : undefined}>
      <span className={clsx(styles.resultIcon, styles[tone])}>{icon}</span>
      <h1 className={styles.resultTitle}>{title}</h1>
      {children}
      {actions && <div className={styles.actions}>{actions}</div>}
    </Card>
  );
}

function useOrderLinks() {
  const { navigate } = useSiteNav();
  return {
    viewOrders: (orderId?: string) => navigate("orders", orderId ? { orderId } : {}),
    goHome: () => { markHomeIntent(); navigate("home"); },
  };
}

// ---------- orderId: tra don PENDING_PAYMENT bang so du vi ----------
function PayOrderView({ orderId, topUpId }: { orderId: string; topUpId?: string }) {
  const tr = useTranslations("misc");
  const walletT = useTranslations("orderWallet");
  const t = useTranslations("payOrder");
  const locale = useLocale();
  const qc = useQueryClient();
  const { viewOrders } = useOrderLinks();
  const [payError, setPayError] = useState("");

  const order = useQuery({ queryKey: orderKey(orderId), queryFn: () => fetchOrder(orderId) });
  // Escrow nguon WALLET = vi da giu tien, chi cho order-service cap nhat trang thai.
  const escrow = useQuery({
    queryKey: ["payment", "escrow", orderId],
    queryFn: async () => unwrap<{ fundingSource?: string }>(await paymentApi.getEscrow(orderId)),
    retry: false,
    meta: { silent: true },
  });
  const wallet = useQuery({
    queryKey: ["payment", "wallet"],
    queryFn: async () => {
      const w = unwrap<{ balance?: number | string }>(await paymentApi.getWallet());
      return w?.balance == null ? null : Number(w.balance);
    },
    refetchOnWindowFocus: true, // nap tien o tab khac roi quay lai
    meta: { silent: true },
  });

  const pay = useMutation({
    meta: { silent: true },
    mutationFn: async () => {
      const res = unwrap<{ escrowAccountId?: string }>(await paymentApi.payOrderWithWallet(orderId));
      if (!res?.escrowAccountId) throw new Error("no escrow");
      return res;
    },
    onSuccess: async () => {
      setPayError("");
      qc.setQueryData(["payment", "escrow", orderId], { fundingSource: "WALLET" });
      window.dispatchEvent(new Event("workgo-orders-changed"));
      await Promise.all([order.refetch(), wallet.refetch()]);
    },
    onError: (err: unknown) => {
      if (Number((err as { code?: unknown })?.code) === 3402) {
        setPayError(walletT("insufficient"));
        void wallet.refetch();
      } else {
        setPayError(errorText(err, tr("m1303"), paymentErrorMessage));
      }
    },
  });

  if (order.isPending) return <PaySkeleton />;
  if (order.isError || !order.data) {
    return (
      <div className={clsx("wg-container", checkoutStyles.page)}>
        {order.isError
          ? <ApiErrorState error={order.error} onRetry={() => order.refetch()} retrying={order.isFetching} />
          : <ResultCard icon={<XCircle size={32} />} tone="danger" title={t("notFound")} actions={<Button variant="secondary" onClick={() => viewOrders()}>{tr("m475")}</Button>} />}
      </div>
    );
  }

  const o = order.data;
  const charged = escrow.data?.fundingSource === "WALLET";
  const total = Number(o.totalAmount) || 0;

  if (charged || o.orderStatus !== "PENDING_PAYMENT" || o.paymentMethod === "CASH") {
    const syncing = charged && o.orderStatus === "PENDING_PAYMENT";
    return (
      <div className={clsx("wg-container", checkoutStyles.page)}>
        <Stepper done={charged} />
        <ResultCard
          icon={charged ? <CheckCircle2 size={32} /> : <ShieldCheck size={32} />}
          tone={charged ? "success" : "neutral"}
          title={charged ? tr("m1721") : <span title={o.orderNumber}>{orderLabel(o)}</span>}
          actions={<Button onClick={() => viewOrders(orderId)}>{tr("m475")}</Button>}
        >
          {charged && <p className={styles.text}>{tr("m1722", { p0: formatVnd(total, locale) })}</p>}
          <div className={styles.orderLine}>
            <span title={o.orderNumber}>{orderLabel(o)}</span>
            <OrderStatusBadge status={o.orderStatus} />
          </div>
          {!charged && <p className={styles.text}>{tr("m1719")}</p>}
          {syncing && <p className={styles.note}>{walletT("syncing")}</p>}
          {charged && o.executionType === "ONSITE" && <CheckinBox orderId={orderId} />}
        </ResultCard>
      </div>
    );
  }

  const balance = wallet.data ?? null;
  const needsTopUp = balance !== null && balance < total;
  const startedAt = o.createdAt || o.placedAt;
  const deadline = startedAt ? Date.parse(startedAt) + ORDER_PAYMENT_TIMEOUT_MINUTES * 60_000 : null;

  return (
    <div className={clsx("wg-container", checkoutStyles.page)}>
      <Stepper done={false} />
      <h1 className={checkoutStyles.title}>{tr("m1713")}</h1>

      <div className={checkoutStyles.layout}>
        <div className={checkoutStyles.main}>
          <Card padding="lg" as="section" className={checkoutStyles.card}>
            <h2 className={checkoutStyles.cardTitle}>{walletT("method")}</h2>
            <div className={clsx(checkoutStyles.option, checkoutStyles.selected, styles.walletRow)}>
              <span className={styles.walletIcon} aria-hidden="true"><Wallet size={20} /></span>
              <span className={checkoutStyles.optionText}>
                <strong>{walletT("WALLET")}</strong>
                {wallet.isPending ? (
                  <Skeleton width={160} height={14} />
                ) : balance !== null ? (
                  <small className={clsx(checkoutStyles.muted, needsTopUp && styles.short)}>{walletT("balance", { p0: formatVnd(balance, locale) })}</small>
                ) : (
                  <small className={checkoutStyles.muted}>{t("balanceUnknown")}</small>
                )}
              </span>
              {balance !== null && !needsTopUp && <span className={styles.enough}><Check size={14} />{t("enough")}</span>}
            </div>
            {needsTopUp && <p className={checkoutStyles.warn}>{t("topUpNeeded", { p0: formatVnd(total - balance, locale) })}</p>}
          </Card>

          {(needsTopUp || topUpId) && (
            <WalletTopUpEmbed
              requiredAmount={total}
              currentBalance={balance ?? undefined}
              initialTopUpId={topUpId}
              onTrackTopUp={(id) => {
                // Giu topUpId tren URL de F5 / quay lai tu cong nap van theo doi tiep.
                const url = new URL(window.location.href);
                if (id) url.searchParams.set("topUpId", id);
                else url.searchParams.delete("topUpId");
                window.history.replaceState(window.history.state, "", url);
              }}
              onSuccess={() => {
                void wallet.refetch().then((r) => { if (r.data != null && r.data >= total) setPayError(""); });
              }}
            />
          )}
        </div>

        <aside className={checkoutStyles.aside} aria-label={tr("m1713")}>
          <Card padding="lg" className={checkoutStyles.summary}>
            <h2 className={checkoutStyles.cardTitle}>{t("summary")}</h2>
            <dl className={checkoutStyles.rows}>
              <div><dt>{tr("m1714")}</dt><dd title={o.orderNumber}>{orderLabel(o)}</dd></div>
              {o.title && <div className={checkoutStyles.rowMuted}><dt>{tr("m84")}</dt><dd className={styles.wrap}>{o.title}</dd></div>}
              {o.platformFee != null && <div className={checkoutStyles.rowMuted}><dt>{walletT("fee")}</dt><dd>{formatVnd(o.platformFee, locale)}</dd></div>}
            </dl>
            {deadline && (
              <p className={styles.deadline}>
                <Clock size={16} aria-hidden="true" />
                <span><strong>{tr("m1716")}: {formatDateTime(deadline, locale)}</strong><br />{tr("m1717")}</span>
              </p>
            )}
            <div className={checkoutStyles.total}>
              <span>{tr("m1715")}</span>
              <strong>{formatVnd(total, locale)}</strong>
            </div>
            {payError && <p className={checkoutStyles.error} role="alert">{payError}</p>}
            <Button size="lg" fullWidth loading={pay.isPending} disabled={needsTopUp} onClick={() => { setPayError(""); pay.mutate(); }}>
              {tr("m1718", { p0: formatVnd(total, locale) })}
            </Button>
            <p className={checkoutStyles.escrow}><ShieldCheck size={18} aria-hidden="true" /><span>{t("escrowNote")}</span></p>
          </Card>
        </aside>
      </div>
    </div>
  );
}

// ---------- paymentId: theo doi giao dich cong cho toi khi xong ----------
function PaymentStatusView({ paymentId, gatewayResult }: { paymentId: string; gatewayResult?: string }) {
  const tr = useTranslations("misc");
  const locale = useLocale();
  const router = useRouter();
  const toast = useToast();
  const { viewOrders, goHome } = useOrderLinks();
  // So lan da hoi tinh tu lan bam "Kiem tra lai" gan nhat.
  const [pollBase, setPollBase] = useState(0);
  const qc = useQueryClient();
  const paymentKey = ["payment", "detail", paymentId] as const;
  const updateCount = () => qc.getQueryState(paymentKey)?.dataUpdateCount ?? 0;

  const payment = useQuery({
    queryKey: paymentKey,
    queryFn: async () => unwrap<Payment>(await paymentApi.getPayment(paymentId)),
    refetchInterval: (q) => {
      const p = q.state.data;
      const waiting = !!p && isPaymentWaiting(p) && p.gateway !== "MOCK";
      return waiting && q.state.dataUpdateCount - pollBase <= POLL_LIMIT ? POLL_INTERVAL_MS : false;
    },
    meta: { silent: true },
  });
  const simulate = useMutation({
    meta: { silent: true },
    mutationFn: (success: boolean) => paymentApi.simulateMockPayment(payment.data!.paymentCode, success),
    onSuccess: async () => {
      await payment.refetch();
      window.dispatchEvent(new Event("workgo-orders-changed"));
    },
    onError: (err) => toast.show({ tone: "danger", message: errorText(err, tr("m1303"), paymentErrorMessage) }),
  });

  const checkAgain = () => {
    setPollBase(updateCount());
    void payment.refetch();
  };
  const retryPay = (orderId?: string) => orderId && router.push(localizedPagePath(locale, "order-payment", { orderId }));
  const ordersBtn = (primary = false) => (
    <Button variant={primary ? "primary" : "secondary"} onClick={() => viewOrders(payment.data?.orderId)}>{tr("m475")}</Button>
  );

  if (payment.isPending) {
    return (
      <div className={clsx("wg-container", checkoutStyles.page)}>
        <ResultCard icon={<Spinner size={28} label="" />} tone="neutral" title={tr("m1725")} />
      </div>
    );
  }
  if (payment.isError || !payment.data) {
    return (
      <div className={clsx("wg-container", checkoutStyles.page)}>
        <ApiErrorState error={payment.error} onRetry={checkAgain} retrying={payment.isFetching} />
      </div>
    );
  }

  const p = payment.data;
  const amount = formatVnd(p.amount, locale);

  if (p.status === "SUCCEEDED") {
    return (
      <div className={clsx("wg-container", checkoutStyles.page)}>
        <Stepper done />
        <ResultCard
          icon={<CheckCircle2 size={32} />}
          tone="success"
          title={tr("m1721")}
          actions={<>{ordersBtn(true)}<Button variant="secondary" onClick={goHome}>{tr("m476")}</Button></>}
        >
          <p className={styles.text}>{tr("m1722", { p0: amount })}</p>
          <p className={styles.note}>{p.paymentCode} · {formatDateTime(p.paidAt, locale)}</p>
          {p.orderId && <PaidOrderInfo orderId={p.orderId} />}
        </ResultCard>
      </div>
    );
  }

  if (!isPaymentWaiting(p)) {
    const failed = p.status === "FAILED";
    return (
      <div className={clsx("wg-container", checkoutStyles.page)}>
        <ResultCard
          icon={<XCircle size={32} />}
          tone="danger"
          title={tr("m1723")}
          actions={<>{p.orderId && <Button onClick={() => retryPay(p.orderId)}>{tr("m1735")}</Button>}{ordersBtn()}</>}
        >
          <p className={styles.text}>{failed ? tr("m1724", { p0: p.paymentCode ?? "" }) : tr("m1731")}</p>
          {p.failureMessage && <p className={styles.note}>{p.failureMessage}</p>}
        </ResultCard>
      </div>
    );
  }

  const isMock = p.gateway === "MOCK";
  // dataUpdatedAt doi moi lan hoi xong nen trang ve lai va tinh lai timedOut.
  const timedOut = !isMock && payment.dataUpdatedAt > 0 && updateCount() - pollBase > POLL_LIMIT;
  return (
    <div className={clsx("wg-container", checkoutStyles.page)}>
      <Stepper done={false} />
      <ResultCard
        icon={isMock ? <FlaskConical size={32} /> : timedOut ? <AlertTriangle size={32} /> : <Spinner size={28} label="" />}
        tone={isMock || timedOut ? "warning" : "neutral"}
        title={isMock ? tr("m1727") : tr("m1725")}
        actions={isMock ? (
          <>
            <Button loading={simulate.isPending && simulate.variables === true} disabled={simulate.isPending} onClick={() => simulate.mutate(true)}>{tr("m1729")}</Button>
            <Button variant="secondary" loading={simulate.isPending && simulate.variables === false} disabled={simulate.isPending} onClick={() => simulate.mutate(false)}>{tr("m1730")}</Button>
          </>
        ) : (
          <>
            {timedOut && <Button onClick={checkAgain}>{tr("m1734")}</Button>}
            {!timedOut && p.paymentUrl && <Button asChild variant="secondary"><a href={p.paymentUrl}>{tr("m1712")}</a></Button>}
            {ordersBtn()}
          </>
        )}
      >
        {gatewayResult === "invalid" && <p className={checkoutStyles.warn}>{tr("m1732")}</p>}
        <p className={styles.text}>{isMock ? tr("m1728") : timedOut ? tr("m1733") : tr("m1726")}</p>
        <dl className={clsx(checkoutStyles.rows, styles.resultRows)}>
          <div><dt>{tr("m1715")}</dt><dd>{amount}</dd></div>
          <div className={checkoutStyles.rowMuted}><dt>{tr("m1738")}</dt><dd>{formatDateTime(p.expiresAt, locale)}</dd></div>
        </dl>
      </ResultCard>
    </div>
  );
}

/** Sau khi tra xong: ma don + trang thai, don tai nha thi kem ma check-in. */
function PaidOrderInfo({ orderId }: { orderId: string }) {
  const order = useQuery({ queryKey: orderKey(orderId), queryFn: () => fetchOrder(orderId), meta: { silent: true } });
  if (!order.data) return null;
  return (
    <>
      <div className={styles.orderLine}>
        <span title={order.data.orderNumber}>{orderLabel(order.data)}</span>
        <OrderStatusBadge status={order.data.orderStatus} />
      </div>
      {order.data.executionType === "ONSITE" && <CheckinBox orderId={orderId} />}
    </>
  );
}

function CheckinBox({ orderId }: { orderId: string }) {
  const tr = useTranslations("misc");
  const code = useQuery({
    queryKey: ["order", "checkinCode", orderId],
    queryFn: async () => unwrap<{ checkinCode?: string }>(await orderApi.getCheckinCode(orderId))?.checkinCode ?? null,
    retry: CODE_RETRY_LIMIT - 1,
    retryDelay: CODE_RETRY_MS,
    meta: { silent: true },
  });
  return (
    <div className={styles.codeBox}>
      <strong>{tr("m835")}</strong>
      {code.data ? (
        <>
          <CheckinCode code={code.data} />
          <span className={styles.note}>{tr("m858")}</span>
        </>
      ) : (
        <span className={styles.note}>{code.isError ? orderErrorMessage({ code: 3020 }) : tr("m1737")}</span>
      )}
    </div>
  );
}

function PaySkeleton() {
  return (
    <div className={clsx("wg-container", checkoutStyles.page)} aria-busy="true">
      <Skeleton width={320} height={20} />
      <Skeleton width={260} height={32} />
      <div className={checkoutStyles.layout}>
        <div className={checkoutStyles.main}>
          <Skeleton height={120} radius="var(--radius-lg-ui)" />
          <SkeletonText lines={3} />
        </div>
        <Skeleton height={300} radius="var(--radius-lg-ui)" />
      </div>
    </div>
  );
}
