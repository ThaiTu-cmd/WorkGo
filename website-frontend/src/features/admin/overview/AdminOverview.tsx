"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { Button } from "@/components/ui/Button";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { formatVnd } from "@/lib/format";
import { useAdmin } from "../AdminShell";
import { adminHref } from "../adminPolicy";
import { formatAdminTimestamp } from "../components/AdminDateCell";
import { useAdminStats } from "../useAdminStats";
import { useAdminQueue } from "../useAdminQueue";
import { ActionQueueCard } from "./ActionQueueCard";
import { OrderStatusDonut } from "./OrderStatusDonut";
import styles from "./AdminOverview.module.css";

const HEALTH_SERVICES = [
  { key: "identity", label: "Identity" },
  { key: "catalog", label: "Catalog" },
  { key: "job", label: "Job" },
  { key: "order", label: "Order" },
  { key: "payment", label: "Payment" },
  { key: "trust", label: "Trust" },
] as const;

export default function AdminOverview() {
  const t = useTranslations("admin");
  const locale = useLocale();
  const { role, sessionKey } = useAdmin();
  const stats = useAdminStats(role, sessionKey);
  const queue = useAdminQueue(role, sessionKey);

  const numFmt = useMemo(
    () => new Intl.NumberFormat(locale === "en" ? "en-US" : "vi-VN"),
    [locale],
  );

  const titleText = t(role === "SUPER_ADMIN" ? "overview.system" : "overview.operations");

  const handleRefresh = () => {
    void stats.refetch();
    void queue.refetch();
  };

  if (stats.isPending) {
    return (
      <>
        <div className={styles.heading}>
          <h1>{titleText}</h1>
        </div>
        <LoadingState />
      </>
    );
  }

  if (stats.isError || !stats.data) {
    return (
      <>
        <div className={styles.heading}>
          <h1>{titleText}</h1>
        </div>
        <ErrorState onRetry={handleRefresh} />
      </>
    );
  }

  const { identity, order, payment, trust, activeFeeVersions, serviceHealth, unavailable, refreshedAt } = stats.data;
  const heading = (
    <div className={styles.heading}>
      <div>
        <h1>{titleText}</h1>
        <p className={styles.fresh}>
          {t("overview.updated", { time: formatAdminTimestamp(refreshedAt, locale) })}
        </p>
      </div>
      <Button
        variant="dark"
        loading={stats.isFetching || queue.isFetching}
        onClick={handleRefresh}
      >
        {t("overview.refresh")}
      </Button>
    </div>
  );

  const partialWarning = unavailable ? (
    <div className={styles.warningBanner} role="alert">
      <span>{t("overview.unavailable")}</span>
      <Button variant="secondary" size="sm" onClick={handleRefresh}>
        {t("overview.refresh")}
      </Button>
    </div>
  ) : null;

  if (role === "SUPER_ADMIN") {
    const onlineCount = HEALTH_SERVICES.filter((svc) => serviceHealth[svc.key] === "online").length;
    const superCards = [
      {
        label: t("overview.security"),
        value: identity.escalatedSecuritySupport ?? 0,
        href: adminHref(locale, "support"),
      },
      {
        label: t("overview.accounts"),
        value: identity.operationsAdminCount ?? 0,
        href: adminHref(locale, "users"),
      },
      {
        label: t("overview.fees"),
        value: activeFeeVersions,
        href: adminHref(locale, "fee-policies"),
      },
    ];

    return (
      <>
        {heading}
        {partialWarning}
        <div className={clsx(styles.metrics, styles.superMetrics)}>
          {superCards.map((card) => (
            <Link key={card.href} href={card.href} className={styles.metric}>
              <span className={styles.metricStrong}>{card.label}</span>
              <b className={styles.metricValue}>{numFmt.format(card.value)}</b>
            </Link>
          ))}
        </div>

        <ActionQueueCard role={role} items={queue.data ?? []} loading={queue.isPending} />

        <section className={styles.card}>
          <div className={styles.sectionTitle}>
            <h2>{t("overview.systemHealth")}</h2>
            <span className={styles.currencyTag}>
              {onlineCount} / {HEALTH_SERVICES.length}
            </span>
          </div>
          <div className={styles.health}>
            {HEALTH_SERVICES.map((service) => {
              const state = serviceHealth[service.key];
              const stateLabel =
                state === "online"
                  ? t("overview.online")
                  : state === "forbidden"
                    ? t("overview.forbidden")
                    : t("overview.offline");
              return (
                <div key={service.key} className={styles.healthItem}>
                  <span>{service.label}</span>
                  <span
                    className={clsx(
                      styles.healthDot,
                      state === "offline" && styles.healthOffline,
                      state === "forbidden" && styles.healthForbidden,
                    )}
                  >
                    {stateLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </>
    );
  }

  const openDisputes = trust.openDisputes ?? 0;
  const underReviewDisputes = trust.underReviewDisputes ?? 0;
  const pendingProviderPeople = identity.pendingProviderPeople ?? identity.pendingProviders ?? 0;
  const requestedPayouts = payment.requestedPayoutCount ?? 0;
  const pendingReports = trust.pendingReports ?? 0;

  const opsCards = [
    {
      label: t("overview.disputes"),
      value: openDisputes + underReviewDisputes,
      meta: t("overview.disputeDetail", { open: openDisputes, review: underReviewDisputes }),
      href: adminHref(locale, "order-support"),
    },
    {
      label: t("overview.providersQueue"),
      value: pendingProviderPeople,
      meta: t("pendingPeople", { count: pendingProviderPeople }),
      href: adminHref(locale, "providers"),
    },
    {
      label: t("overview.payouts"),
      value: requestedPayouts,
      meta: t("overview.payoutDetail", { count: requestedPayouts }),
      href: adminHref(locale, "payouts"),
    },
    {
      label: t("overview.reports"),
      value: pendingReports,
      meta: t("overview.reportsDetail"),
      href: adminHref(locale, "reports"),
    },
  ];

  const financeItems = [
    { label: t("overview.holding"), amount: payment.holdingEscrowAmount ?? 0, href: adminHref(locale, "escrow") },
    { label: t("overview.frozen"), amount: payment.frozenEscrowAmount ?? 0, href: adminHref(locale, "escrow") },
    { label: t("overview.collected"), amount: payment.collectedPlatformFeeAmount ?? 0, href: adminHref(locale, "fees") },
    { label: t("overview.outstanding"), amount: payment.outstandingFeeAmount ?? 0, href: adminHref(locale, "fees") },
  ];

  return (
    <>
      {heading}
      {partialWarning}

      <div className={styles.metrics}>
        {opsCards.map((card) => (
          <Link key={card.href} href={card.href} className={styles.metric}>
            <span className={styles.metricStrong}>{card.label}</span>
            <b className={styles.metricValue}>{numFmt.format(card.value)}</b>
            <small className={styles.metricMeta}>{card.meta}</small>
          </Link>
        ))}
      </div>

      <div className={styles.middle}>
        <ActionQueueCard role={role} items={queue.data ?? []} loading={queue.isPending} />
        <OrderStatusDonut
          total={order.totalOrders ?? 0}
          completed={order.completedOrders ?? 0}
          inProgress={order.inProgressOrders ?? 0}
          delivered={order.deliveredOrders ?? 0}
        />
      </div>

      <section className={styles.card}>
        <div className={styles.sectionTitle}>
          <h2>{t("overview.financial")}</h2>
          <span className={styles.currencyTag}>VND</span>
        </div>
        <div className={styles.finance}>
          {financeItems.map((item) => (
            <Link key={item.label} href={item.href} className={styles.financeItem}>
              <small>{item.label}</small>
              <strong>{formatVnd(item.amount, locale)}</strong>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
