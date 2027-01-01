"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { ChevronRight, PackageX } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton, SkeletonText } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { Tabs } from "@/components/ui/Tabs";
import RequireAuth from "@/components/layout/RequireAuth";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDateTime, formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { orderLabel } from "@/marketplace/utils/orderNumber";
import { type OrderDetail, type OrderRole, roleInOrder, useCancellation, useClientName, useOrderDispute, useInputs, useNow, useOrderDetail, useOrderHistory, useProviderName } from "./api";
import OrderActions from "./OrderActions";
import OrderStatusBadge, { ExecutionBadge } from "./OrderStatusBadge";
import OrderTimeline, { useStatusEvents, useWorkEvents } from "./OrderTimeline";
import RequirementsCard from "./RequirementsCard";
import OrderChat from "./OrderChat";
import { CancellationCard } from "./Cancellation";
import { DisputeCard } from "./Dispute";
import DeliveryCard from "./DeliveryCard";
import AgreementCard from "./AgreementCard";
import { DeadlineCard, LateCard } from "./DeadlineCards";
import IncidentCard, { useOnsiteIncident } from "./IncidentCard";
import LivePreviewCard from "./LivePreviewCard";
import RewardQuote from "./RewardQuote";
import { CashCard, CheckinCodeCard, EvidenceCard } from "./OnsiteCard";
import { NextStep } from "./OrdersPage";
import styles from "./OrderDetailPage.module.css";

/** /orders/[id]: dong thoi gian + thao tac ben trai, tom tat don ben phai (kieu trang don cua Fiverr). */
export default function OrderDetailPage({ orderId }: { orderId: string }) {
  return (
    <RequireAuth>
      <OrderDetailView key={orderId} orderId={orderId} />
    </RequireAuth>
  );
}

function OrderDetailView({ orderId }: { orderId: string }) {
  const t = useTranslations("orders");
  const locale = useLocale();
  const detail = useOrderDetail(orderId);

  if (detail.isPending) return <DetailSkeleton />;
  if (detail.isError) {
    const status = (detail.error as { status?: number })?.status;
    return (
      <div className={clsx("wg-container", styles.page)}>
        {status === 404 || status === 403 ? (
          <EmptyState
            icon={<PackageX size={28} strokeWidth={1.75} />}
            title={t("notFound")}
            description={t("notFoundText")}
            action={<Button asChild><Link href={localizedPagePath(locale, "orders")}>{t("backToOrders")}</Link></Button>}
          />
        ) : (
          <ApiErrorState error={detail.error} onRetry={() => detail.refetch()} retrying={detail.isFetching} />
        )}
      </div>
    );
  }
  return <OrderDetailBody detail={detail.data} />;
}

function OrderDetailBody({ detail: original }: { detail: OrderDetail }) {
  const t = useTranslations("orders");
  const locale = useLocale();
  const now = useNow();
  const { order } = original;
  const onsite = order.executionType === "ONSITE";
  const dispute = useOrderDispute(order.orderId);
  const incidentEnabled = onsite && (["CONFIRMED", "IN_PROGRESS", "DELIVERED"].includes(order.orderStatus) || Boolean(dispute.data));
  const incident = useOnsiteIncident(order, incidentEnabled);
  const appointment = incident.data;
  const execution = appointment?.effectiveScheduledStart ? {
    ...original.execution,
    onsite: {
      ...original.execution?.onsite,
      scheduledStart: appointment.effectiveScheduledStart,
      scheduledEnd: appointment.effectiveScheduledEnd,
    },
  } : original.execution;
  const detail = { ...original, execution };
  const role = roleInOrder(order);
  const history = useOrderHistory(order.orderId);
  const digital = order.executionType === "DIGITAL";
  const cash = order.paymentMethod === "CASH";
  const working = ["IN_PROGRESS", "DELIVERED"].includes(order.orderStatus);
  const cashOpen = cash && (working || (order.orderStatus === "COMPLETED" && order.paymentStatus === "CASH_ON_SITE"));
  const work = useWorkEvents(order);
  const statusEvents = useStatusEvents(order, history.data, work.hasDeliveries);
  const inputs = useInputs(order.orderId);
  const cancellation = useCancellation(order.orderId);
  // Buoc dau vao chua xong thi dua the len dau tab Hoat dong de khong ai bo sot.
  const inputsPending = ["PENDING_PAYMENT", "CONFIRMED"].includes(order.orderStatus) && !inputs.data?.acceptedAt;
  const [tab, setTab] = useState("activity");
  // Ten ben kia (cache dung chung voi the Tom tat).
  const providerFromSnapshot = detail.snapshot?.providerSnapshot?.businessName;
  const providerName = useProviderName(role === "CLIENT" && !providerFromSnapshot ? order.providerId : undefined);
  const clientName = useClientName(role === "PROVIDER" ? order.clientId : undefined);
  const counterpart = role === "CLIENT" ? providerFromSnapshot || providerName.data : clientName.data;

  return (
    <div className={clsx("wg-container", styles.page)}>
      <nav className={styles.crumbs} aria-label={t("breadcrumb")}>
        <Link href={`${localizedPagePath(locale, "orders")}${role === "PROVIDER" ? "?role=selling" : ""}`}>{t("title")}</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <span aria-current="page" title={order.orderNumber}>{orderLabel(order)}</span>
      </nav>

      <header className={styles.head}>
        <div className={styles.headText}>
          <h1 className={styles.title}>{order.title || t("untitled")}</h1>
          <p className={styles.headMeta}>
            <OrderStatusBadge status={order.orderStatus} size="md" cash={order.paymentMethod === "CASH"} />
            <ExecutionBadge type={order.executionType} />
            <span>{t("placedOn", { p0: formatDateTime(order.placedAt || order.createdAt, locale) })}</span>
          </p>
        </div>
      </header>

      <div className={styles.layout}>
        <div className={styles.main}>
          <Card padding="lg" as="section" className={styles.nextCard} aria-label={t("nextStepLabel")}>
            <div className={styles.nextText}>
              <span className={styles.nextEyebrow}>{t(role === "CLIENT" ? "youAreBuyer" : "youAreSeller")}</span>
              <NextStep order={order} role={role} now={now} />
            </div>
            <OrderActions order={order} role={role} execution={execution} now={now} />
          </Card>

          <Tabs
            ariaLabel={t("sections")}
            value={tab}
            onValueChange={setTab}
            items={[
              { value: "activity", label: t("tabActivity") },
              { value: "requirements", label: t("tabRequirements") },
              ...(digital ? [{ value: "delivery", label: t("tabDelivery") }] : []),
              ...(onsite ? [{ value: "evidence", label: t("tabEvidence") }] : []),
              { value: "details", label: t("tabDetails") },
            ]}
            panels={{
              activity: (
                <div className={styles.stack}>
                  {dispute.data && <DisputeCard orderId={order.orderId} role={role} dispute={dispute.data} />}
                  {cancellation.data && (cancellation.data.status !== "AUTO_APPROVED" || cancellation.data.expiresAt || !!cancellation.data.refundPercent) && (
                    <CancellationCard order={execution?.deliveredAt && !order.deliveredAt ? { ...order, deliveredAt: execution.deliveredAt } : order} role={role} cancellation={cancellation.data} />
                  )}
                  {inputsPending && order.orderStatus !== "CANCELLED" && <RequirementsCard order={order} role={role} />}
                  {digital && working && <LateCard order={order} role={role} />}
                  {digital && order.orderStatus === "DELIVERED" && <LivePreviewCard order={order} />}
                  {digital && working && <DeliveryCard order={order} role={role} />}
                  {onsite && role === "CLIENT" && order.orderStatus === "CONFIRMED" && inputs.data?.acceptedAt && <CheckinCodeCard order={order} />}
                  {onsite && cashOpen && <CashCard order={order} role={role} onsite={execution?.onsite} />}
                  {incidentEnabled && <IncidentCard order={order} role={role} address={execution?.onsite?.addressSnapshot || detail.snapshot?.executionSnapshot?.address} />}
                  {onsite && working && <EvidenceCard order={order} role={role} onsite={execution?.onsite} />}
                  <AgreementCard order={order} role={role} />
                  <Card padding="lg" as="section" className={styles.section} aria-label={t("tabActivity")}>
                    <OrderTimeline events={[...statusEvents, ...work.events]} loading={history.isPending} />
                  </Card>
                  <OrderChat order={order} role={role} counterpart={counterpart} />
                </div>
              ),
              requirements: <RequirementsCard order={order} role={role} />,
              ...(digital ? { delivery: <DeliveryCard order={order} role={role} /> } : {}),
              ...(onsite ? {
                evidence: (
                  <div className={styles.stack}>
                    <EvidenceCard order={order} role={role} onsite={execution?.onsite} />
                    {cash && <CashCard order={order} role={role} onsite={execution?.onsite} />}
                  </div>
                ),
              } : {}),
              details: <DetailsPanel detail={detail} role={role} />,
            }}
          />
        </div>

        <aside className={styles.side}>
          {working && <DeadlineCard order={order} role={role} deadlineAt={execution?.digital?.deadlineAt} />}
          <SummaryCard detail={detail} role={role} />
        </aside>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function SummaryCard({ detail, role }: { detail: OrderDetail; role: OrderRole }) {
  const t = useTranslations("orders");
  const copy = useTranslations("orderTools");
  const locale = useLocale();
  const { order, snapshot, execution } = detail;
  const providerFromSnapshot = snapshot?.providerSnapshot?.businessName;
  const provider = useProviderName(role === "CLIENT" && !providerFromSnapshot ? order.providerId : undefined);
  const client = useClientName(role === "PROVIDER" ? order.clientId : undefined);
  const counterpart = role === "CLIENT" ? providerFromSnapshot || provider.data : client.data;
  const digital = execution?.digital;
  const onsite = execution?.onsite;

  return (
    <Card padding="lg" className={styles.summary}>
      <h2 className={styles.summaryTitle}>{t("summary")}</h2>
      {order.serviceId && (
        <Link className={styles.svcLink} href={localizedPagePath(locale, "detail", { serviceId: order.serviceId })}>
          {snapshot?.serviceSnapshot?.title || order.title}
        </Link>
      )}
      <dl className={styles.rows}>
        <Row label={t(role === "CLIENT" ? "colSeller" : "colBuyer")}>
          {role === "CLIENT" && order.providerId ? (
            <Link href={localizedPagePath(locale, "provider-profile", { providerId: order.providerId })}>{counterpart || t("unknownSeller")}</Link>
          ) : role === "PROVIDER" && order.clientId ? (
            <Link href={localizedPagePath(locale, "client-profile", { userId: order.clientId })}>{counterpart || t("unknownBuyer")}</Link>
          ) : counterpart || t(role === "CLIENT" ? "unknownSeller" : "unknownBuyer")}
        </Row>
        <Row label={t("orderNumber")}><span title={order.orderNumber}>{orderLabel(order)}</span></Row>
        <Row label={t("paymentMethod")}>{t(`method.${order.paymentMethod === "CASH" ? "CASH" : "WALLET"}`)}</Row>
        {digital?.deadlineAt && <Row label={t("dueDate")}>{formatDateTime(digital.deadlineAt, locale)}</Row>}
        {digital && digital.revisionLimit != null && (
          <Row label={t("revisions")}>{t("revisionsUsed", { p0: digital.revisionsUsed ?? 0, p1: digital.revisionLimit })}</Row>
        )}
        {onsite?.scheduledStart && <Row label={t("schedule")}>{formatDateTime(onsite.scheduledStart, locale)}</Row>}
      </dl>
      <dl className={clsx(styles.rows, styles.money)}>
        <Row label={t("subtotal")}>{formatVnd(order.subtotal, locale)}</Row>
        {role === "PROVIDER" && <Row label={t("platformFee")}>−{formatVnd(order.platformFee, locale)}</Row>}
        <Row label={copy("estimate")}><RewardQuote orderId={order.orderId} /></Row>
        <div className={clsx(styles.row, styles.total)}>
          <dt>{t(role === "CLIENT" ? "colTotal" : "colEarning")}</dt>
          <dd>{formatVnd(role === "CLIENT" ? order.totalAmount : order.providerNetAmount, locale)}</dd>
        </div>
      </dl>
    </Card>
  );
}

function DetailsPanel({ detail, role }: { detail: OrderDetail; role: OrderRole }) {
  const t = useTranslations("orders");
  const locale = useLocale();
  const { order, items, snapshot, execution } = detail;
  const requirements = Object.entries(snapshot?.requirementValues ?? {}).filter(([, v]) => v !== null && v !== "");
  const onsite = execution?.onsite;
  const address = onsite?.addressSnapshot || snapshot?.executionSnapshot?.address;

  return (
    <div className={styles.stack}>
      <Card padding="lg" as="section" className={styles.section}>
        <h2 className={styles.sectionTitle}>{t("items")}</h2>
        <ul className={styles.items}>
          {items.map((it) => (
            <li key={it.orderItemId}>
              <span>{it.name}{it.quantity > 1 ? ` × ${it.quantity}` : ""}</span>
              {role === "CLIENT" && <span>{formatVnd(it.amount, locale)}</span>}
            </li>
          ))}
        </ul>
        {snapshot?.serviceSnapshot?.description && <p className={styles.desc}>{snapshot.serviceSnapshot.description}</p>}
      </Card>

      {order.executionType === "ONSITE" && (address || onsite?.scheduledStart) && (
        <Card padding="lg" as="section" className={styles.section}>
          <h2 className={styles.sectionTitle}>{t("onsiteInfo")}</h2>
          <dl className={styles.rows}>
            {address && <Row label={t("address")}>{address}</Row>}
            {onsite?.scheduledStart && (
              <Row label={t("schedule")}>
                {formatDateTime(onsite.scheduledStart, locale)}
                {onsite.scheduledEnd ? ` – ${formatDateTime(onsite.scheduledEnd, locale)}` : ""}
              </Row>
            )}
          </dl>
        </Card>
      )}

      {requirements.length > 0 && (
        <Card padding="lg" as="section" className={styles.section}>
          <h2 className={styles.sectionTitle}>{t("requirements")}</h2>
          <dl className={styles.reqList}>
            {requirements.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{typeof v === "string" ? v : JSON.stringify(v)}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className={clsx("wg-container", styles.page)} aria-busy="true">
      <Skeleton width={180} height={14} />
      <Skeleton width="60%" height={32} />
      <div className={styles.layout}>
        <div className={styles.main}>
          <Card padding="lg"><SkeletonText lines={2} /></Card>
          <Card padding="lg"><SkeletonText lines={5} /></Card>
        </div>
        <aside className={styles.side}><Card padding="lg"><SkeletonText lines={6} /></Card></aside>
      </div>
    </div>
  );
}
