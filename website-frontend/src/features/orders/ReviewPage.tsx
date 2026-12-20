"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { ChevronRight, Clock, Lock, PackageX, Star } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Field";
import { Skeleton, SkeletonText } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import RequireAuth from "@/components/layout/RequireAuth";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDateTime } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { trustApi } from "@/marketplace/api/trustApi";
import { orderLabel } from "@/marketplace/utils/orderNumber";
import {
  type OrderDetail, type OrderRole, type Review, roleInOrder, useClientName, useOrderDetail, useProviderName,
  useNow, useRefreshOrder, useReviewStatus,
} from "./api";
import styles from "./ReviewPage.module.css";

const COMMENT_MAX = 2000;
const TRUST_ERRORS = [5003, 5004, 5005, 5007];

/** /orders/[id]/review: danh gia hai chieu, an cho toi khi ca hai ben gui hoac het han. */
export default function ReviewPage({ orderId }: { orderId: string }) {
  return (
    <RequireAuth>
      <ReviewView key={orderId} orderId={orderId} />
    </RequireAuth>
  );
}

function ReviewView({ orderId }: { orderId: string }) {
  const t = useTranslations("orders.review");
  const locale = useLocale();
  const detail = useOrderDetail(orderId);
  const completed = detail.data?.order.orderStatus === "COMPLETED";
  const status = useReviewStatus(orderId, completed);
  const now = useNow();

  if (detail.isPending || (completed && status.isPending)) return <ReviewSkeleton />;
  const back = <Button asChild variant="secondary"><Link href={localizedPagePath(locale, "orders", { orderId })}>{t("backToOrder")}</Link></Button>;
  if (detail.isError) {
    const code = (detail.error as { status?: number })?.status;
    return (
      <div className={clsx("wg-container", styles.page)}>
        {code === 404 || code === 403 ? (
          <EmptyState icon={<PackageX size={28} strokeWidth={1.75} />} title={t("notFound")} description={t("notFoundText")} />
        ) : (
          <ApiErrorState error={detail.error} onRetry={() => detail.refetch()} retrying={detail.isFetching} />
        )}
      </div>
    );
  }
  const d = detail.data;
  const role = roleInOrder(d.order);
  return (
    <div className={clsx("wg-container", styles.page)}>
      <nav className={styles.crumbs} aria-label={t("breadcrumb")}>
        <Link href={`${localizedPagePath(locale, "orders")}${role === "PROVIDER" ? "?role=selling" : ""}`}>{t("orders")}</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <Link href={localizedPagePath(locale, "orders", { orderId })}>{orderLabel(d.order)}</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <span aria-current="page">{t("crumb")}</span>
      </nav>
      <div className={styles.column}>
        <OrderStrip detail={d} role={role} />
        {!completed ? (
          <EmptyState icon={<Clock size={28} strokeWidth={1.75} />} title={t("notYet")} description={t("notYetText")} action={back} />
        ) : status.isError ? (
          <ApiErrorState error={status.error} onRetry={() => status.refetch()} retrying={status.isFetching} />
        ) : status.data?.myReviewSubmitted ? (
          <Submitted status={status.data} role={role} back={back} />
        ) : status.data?.reviewWindowExpiresAt && now > 0 && Date.parse(status.data.reviewWindowExpiresAt) < now ? (
          <EmptyState icon={<Lock size={28} strokeWidth={1.75} />} title={t("expired")} description={t("expiredText")} action={back} />
        ) : (
          <ReviewForm detail={d} role={role} expiresAt={status.data?.reviewWindowExpiresAt} otherReviewed={!!status.data?.otherPartyReviewed} />
        )}
      </div>
    </div>
  );
}

function useCounterpart(detail: OrderDetail, role: OrderRole) {
  const fromSnapshot = detail.snapshot?.providerSnapshot?.businessName;
  const provider = useProviderName(role === "CLIENT" && !fromSnapshot ? detail.order.providerId : undefined);
  const client = useClientName(role === "PROVIDER" ? detail.order.clientId : undefined);
  return role === "CLIENT" ? fromSnapshot || provider.data : client.data;
}

function OrderStrip({ detail, role }: { detail: OrderDetail; role: OrderRole }) {
  const t = useTranslations("orders.review");
  const locale = useLocale();
  const who = useCounterpart(detail, role);
  return (
    <Card padding="md" className={styles.strip}>
      <div className={styles.stripText}>
        <span className={styles.eyebrow}>{t(role === "CLIENT" ? "aboutSeller" : "aboutBuyer")}</span>
        <strong className={styles.who}>{who || t(role === "CLIENT" ? "sellerFallback" : "buyerFallback")}</strong>
        <span className={styles.muted}>{detail.order.title}</span>
      </div>
      {detail.order.completedAt && <span className={styles.muted}>{t("completedOn", { p0: formatDateTime(detail.order.completedAt, locale) })}</span>}
    </Card>
  );
}

function Stars({ value, size = 18 }: { value: number; size?: number }) {
  return (
    <span className={styles.starsRead} aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} className={n <= value ? styles.starOn : styles.starOff} />)}
    </span>
  );
}

function ReviewForm({ detail, role, expiresAt, otherReviewed }: { detail: OrderDetail; role: OrderRole; expiresAt?: string | null; otherReviewed: boolean }) {
  const t = useTranslations("orders.review");
  const locale = useLocale();
  const toast = useToast();
  const refresh = useRefreshOrder(detail.order.orderId);
  const who = useCounterpart(detail, role);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");

  const send = useMutation({
    meta: { silent: true },
    mutationFn: () => trustApi.submitReview({ orderId: detail.order.orderId, rating, comment: comment.trim() || undefined }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("done") });
      await refresh();
    },
  });
  const code = Number((send.error as { code?: unknown } | null)?.code);
  const shown = hover || rating;

  return (
    <Card padding="lg">
      <form className={styles.card} onSubmit={(e) => { e.preventDefault(); if (rating) send.mutate(); }}>
      <div>
        <h1 className={styles.title}>{t(role === "CLIENT" ? "titleClient" : "titleProvider", { p0: who || t(role === "CLIENT" ? "theSeller" : "theBuyer") })}</h1>
        <p className={styles.muted}>{t("blind")}{otherReviewed ? ` ${t("otherDone")}` : ""}</p>
      </div>
      <fieldset className={styles.fieldset}>
        <legend className={styles.label}>{t("rating")}</legend>
        <div className={styles.starsPick} onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={styles.starBtn} onMouseEnter={() => setHover(n)}>
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} disabled={send.isPending} />
              <Star size={32} className={n <= shown ? styles.starOn : styles.starOff} aria-hidden="true" />
              <span className={styles.srOnly}>{t("starsLabel", { p0: n })}</span>
            </label>
          ))}
          <span className={styles.ratingText} aria-live="polite">{shown ? t(`scale.${shown}`) : t("pick")}</span>
        </div>
      </fieldset>
      <Textarea
        label={t("comment")}
        rows={5}
        maxLength={COMMENT_MAX}
        value={comment}
        placeholder={t(role === "CLIENT" ? "commentPlaceholderClient" : "commentPlaceholderProvider")}
        hint={t("commentHint", { p0: comment.length, p1: COMMENT_MAX })}
        onChange={(e) => setComment(e.target.value)}
      />
      {expiresAt && <p className={styles.muted}>{t("deadline", { p0: formatDateTime(expiresAt, locale) })}</p>}
      {send.isError && (
        <p className={styles.error} role="alert">
          {TRUST_ERRORS.includes(code) ? t(`errors.${code}`) : (send.error as Error)?.message || t("failed")}
        </p>
      )}
      <div className={styles.actions}>
        <Button type="submit" loading={send.isPending} disabled={!rating}>{t("submit")}</Button>
      </div>
      </form>
    </Card>
  );
}

function ReviewBlock({ title, review }: { title: string; review: Review }) {
  const locale = useLocale();
  const t = useTranslations("orders.review");
  return (
    <div className={styles.review}>
      <div className={styles.reviewHead}>
        <strong>{title}</strong>
        <Stars value={review.rating} />
        <span className={styles.srOnly}>{t("starsLabel", { p0: review.rating })}</span>
        <span className={styles.muted}>{formatDateTime(review.createdAt, locale)}</span>
      </div>
      {review.comment ? <p className={styles.comment}>{review.comment}</p> : <p className={styles.muted}>{t("noComment")}</p>}
    </div>
  );
}

function Submitted({ status, role, back }: { status: NonNullable<ReturnType<typeof useReviewStatus>["data"]>; role: OrderRole; back: React.ReactNode }) {
  const t = useTranslations("orders.review");
  const locale = useLocale();
  return (
    <Card padding="lg" className={styles.card}>
      <div className={styles.reviewHead}>
        <h1 className={styles.title}>{t("thanks")}</h1>
        <Badge tone={status.isPublished ? "success" : "info"} size="sm">{t(status.isPublished ? "published" : "hidden")}</Badge>
      </div>
      <p className={styles.muted}>
        {status.isPublished
          ? t("publishedText")
          : status.otherPartyReviewed
            ? t("hiddenBoth")
            : t("hiddenWaiting", { p0: status.reviewWindowExpiresAt ? formatDateTime(status.reviewWindowExpiresAt, locale) : "—" })}
      </p>
      {status.myReview && <ReviewBlock title={t("yours")} review={status.myReview} />}
      {status.isPublished && status.otherPartyReview && (
        <ReviewBlock title={t(role === "CLIENT" ? "fromSeller" : "fromBuyer")} review={status.otherPartyReview} />
      )}
      <div className={styles.actions}>{back}</div>
    </Card>
  );
}

function ReviewSkeleton() {
  return (
    <div className={clsx("wg-container", styles.page)} aria-busy="true">
      <Skeleton width={220} height={14} />
      <div className={styles.column}>
        <Card padding="md"><SkeletonText lines={2} /></Card>
        <Card padding="lg"><SkeletonText lines={6} /></Card>
      </div>
    </div>
  );
}
