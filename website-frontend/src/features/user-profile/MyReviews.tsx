"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import RequireAuth from "@/components/layout/RequireAuth";
import { Button, EmptyState, Skeleton } from "@/components/ui";
import { useMyOrders, type Order, type OrderRole } from "@/features/orders/api";
import { result, type Page } from "@/features/settings/api";
import { Pagination } from "@/features/settings/shared";
import styles from "@/features/settings/Settings.module.css";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDate } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { trustApi } from "@/marketplace/api/trustApi";

type Review = {
  reviewId: string;
  orderId: string;
  rating: number;
  comment?: string;
  createdAt?: string;
  isPublished: boolean;
};

export default function MyReviews() {
  const t = useTranslations("myReviewsPage");
  return <div className={`wg-container ${styles.page}`}><h1>{t("title")}</h1><RequireAuth><Reviews /></RequireAuth></div>;
}

function Reviews() {
  const t = useTranslations("myReviewsPage");
  const [tab, setTab] = useState<"written" | "waiting">("written");
  return (
    <div className={`${styles.content} ${styles.stack}`}>
      <div className={styles.filters}>
        {(["written", "waiting"] as const).map(value => (
          <Button key={value} variant={tab === value ? "dark" : "secondary"} aria-pressed={tab === value} onClick={() => setTab(value)}>{t(value)}</Button>
        ))}
      </div>
      {tab === "written" ? <WrittenReviews /> : <WaitingReviews />}
    </div>
  );
}

function WrittenReviews() {
  const t = useTranslations("myReviewsPage");
  const customer = useTranslations("customerPage");
  const locale = useLocale();
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: ["reviews", "written", page],
    queryFn: async () => result<Page<Review>>(await trustApi.getMyReviews({ page, size: 10 })),
  });
  if (query.isPending) return <Skeleton height={150} />;
  if (query.isError) return <ApiErrorState error={query.error} onRetry={() => query.refetch()} retrying={query.isFetching} />;
  return <>
    {!query.data.data.length && <EmptyState title={t("noneWritten")} />}
    <div>
      {query.data.data.map(review => (
        <article className={styles.item} key={review.reviewId}>
          <div className={styles.details}>
            <Link className={styles.link} href={localizedPagePath(locale, "orders", { orderId: review.orderId })}>{t("order", { number: review.orderId })}</Link>
            <strong>{customer("rating", { value: review.rating })}</strong>
            {review.comment && <p>{review.comment}</p>}
          </div>
          <small>{[formatDate(review.createdAt, locale), !review.isPublished && t("private")].filter(Boolean).join(" · ")}</small>
        </article>
      ))}
    </div>
    <Pagination page={page} total={query.data.totalPages} onChange={setPage} />
  </>;
}

function WaitingReviews() {
  const t = useTranslations("myReviewsPage");
  const { isProvider } = useSession();
  const [role, setRole] = useState<OrderRole>("CLIENT");
  return <>
    {isProvider && <div className={styles.filters}>
      {(["CLIENT", "PROVIDER"] as const).map(value => (
        <Button key={value} variant={role === value ? "dark" : "secondary"} aria-pressed={role === value} onClick={() => setRole(value)}>{t(value === "CLIENT" ? "buyer" : "seller")}</Button>
      ))}
    </div>}
    <ReviewableOrders key={role} role={role} />
  </>;
}

function ReviewableOrders({ role }: { role: OrderRole }) {
  const t = useTranslations("myReviewsPage");
  const [page, setPage] = useState(0);
  const query = useMyOrders(role, page, "COMPLETED");
  const orders = query.data?.orders ?? [];
  const status = useQuery({
    queryKey: ["reviews", "waiting", role, page, orders.map(order => order.orderId)],
    enabled: Boolean(query.data && !query.isPlaceholderData),
    staleTime: 0,
    queryFn: async () => {
      const settled = await Promise.allSettled(orders.map(async order => ({
        order,
        status: result<{ myReviewSubmitted: boolean; reviewWindowExpiresAt?: string }>(await trustApi.getOrderReviewStatus(order.orderId)),
      })));
      const waiting: Order[] = [];
      let failedCount = 0;
      for (const entry of settled) {
        if (entry.status === "rejected") {
          failedCount++;
          continue;
        }
        const { order, status: reviewStatus } = entry.value;
        if (!reviewStatus.myReviewSubmitted && (!reviewStatus.reviewWindowExpiresAt || Date.parse(reviewStatus.reviewWindowExpiresAt) > Date.now())) {
          waiting.push(order);
        }
      }
      return { waiting, failedCount };
    },
  });
  if (query.isError) return <ApiErrorState error={query.error} onRetry={() => query.refetch()} retrying={query.isFetching} />;
  if (status.isError) return <ApiErrorState error={status.error} onRetry={() => status.refetch()} retrying={status.isFetching} />;
  if (!query.data || query.isPlaceholderData || !status.data) return <Skeleton height={150} />;
  const { waiting, failedCount } = status.data;
  return <>
    {failedCount > 0 && (
      <div className={styles.row} role="alert">
        <p className={styles.error}>{t("partialError", { count: failedCount })}</p>
        <Button variant="secondary" size="sm" loading={status.isFetching} onClick={() => status.refetch()}>{t("retry")}</Button>
      </div>
    )}
    {waiting.length ? <div>{waiting.map(order => <OrderRow key={order.orderId} order={order} />)}</div>
      : failedCount === 0 && <EmptyState title={t("noneWaiting")} />}
    <Pagination page={page} total={query.data.totalPages} onChange={setPage} />
  </>;
}

function OrderRow({ order }: { order: Order }) {
  const locale = useLocale();
  const t = useTranslations("myReviewsPage");
  return <article className={styles.item}>
    <div className={styles.details}>
      <h3>{order.title || t("order", { number: order.orderNumber || order.orderId })}</h3>
      <p>{t("completed")} · {formatDate(order.completedAt, locale)}</p>
    </div>
    <Link className={styles.link} href={localizedPagePath(locale, "review-form", { orderId: order.orderId })}>{t("write")}</Link>
  </article>;
}
