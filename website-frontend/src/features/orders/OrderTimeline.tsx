"use client";

import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { Ban, CheckCircle2, CircleDollarSign, ClipboardList, FileCheck2, Hourglass, MapPin, PackageCheck, PlayCircle } from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatDateTime } from "@/lib/format";
import type { HistoryEntry, Order, OrderStatus } from "./api";
import styles from "./OrderDetailPage.module.css";

export type TimelineEvent = {
  id: string;
  at: string;
  icon: ReactNode;
  tone?: "brand" | "success" | "danger" | "neutral";
  title: ReactNode;
  body?: ReactNode;
};

const ICON: Record<OrderStatus, ReactNode> = {
  PENDING_PROVIDER: <Hourglass size={16} />,
  PENDING_PAYMENT: <ClipboardList size={16} />,
  CONFIRMED: <CircleDollarSign size={16} />,
  IN_PROGRESS: <PlayCircle size={16} />,
  DELIVERED: <PackageCheck size={16} />,
  COMPLETED: <CheckCircle2 size={16} />,
  CANCELLED: <Ban size={16} />,
};
const TONE: Partial<Record<OrderStatus, TimelineEvent["tone"]>> = {
  COMPLETED: "success",
  CANCELLED: "danger",
  DELIVERED: "brand",
};

/** Su kien doi trang thai tu /history; khong co lich su thi dung cac moc thoi gian tren don. */
export function useStatusEvents(order: Order, history: HistoryEntry[] | undefined): TimelineEvent[] {
  const t = useTranslations("orders.event");
  const roleT = useTranslations("orders");
  const onsite = order.executionType === "ONSITE";
  const label = (s: OrderStatus, from?: OrderStatus | null) => {
    if (s === "IN_PROGRESS" && from === "DELIVERED") return t("REVISION");
    if (s === "IN_PROGRESS" && onsite) return t("CHECKED_IN");
    return t(s);
  };
  if (history && history.length > 0) {
    return history.map((h) => ({
      id: h.orderStatusHistoryId,
      at: h.createdAt,
      icon: h.fromStatus === "DELIVERED" && h.toStatus === "IN_PROGRESS" ? <FileCheck2 size={16} /> : onsite && h.toStatus === "IN_PROGRESS" ? <MapPin size={16} /> : ICON[h.toStatus],
      tone: TONE[h.toStatus] ?? "neutral",
      title: label(h.toStatus, h.fromStatus),
      body: h.roleName === "CLIENT" || h.roleName === "PROVIDER"
        ? roleT(h.roleName === "CLIENT" ? "byClient" : "byProvider")
        : h.roleName ? roleT("bySystem") : undefined,
    }));
  }
  const stamps: [OrderStatus, string | null | undefined][] = [
    ["PENDING_PAYMENT", order.placedAt || order.createdAt],
    ["CONFIRMED", order.confirmedAt],
    ["IN_PROGRESS", order.startedAt],
    ["DELIVERED", order.deliveredAt],
    ["COMPLETED", order.completedAt],
    ["CANCELLED", order.cancelledAt],
  ];
  return stamps.filter(([, at]) => !!at).map(([s, at]) => ({
    id: s, at: at!, icon: ICON[s], tone: TONE[s] ?? "neutral", title: label(s),
  }));
}

/** Dong thoi gian kieu Fiverr "Activity": moi nhat o duoi, gan o chat. */
export default function OrderTimeline({ events, loading }: { events: TimelineEvent[]; loading?: boolean }) {
  const locale = useLocale();
  const sorted = [...events].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  if (loading) {
    return (
      <ol className={styles.timeline} aria-busy="true">
        {Array.from({ length: 3 }, (_, i) => (
          <li key={i} className={styles.event}>
            <span className={styles.eventDot} />
            <div className={styles.eventBody}><Skeleton width={200} height={14} /><Skeleton width={120} height={12} /></div>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <ol className={styles.timeline}>
      {sorted.map((e) => (
        <li key={e.id} className={styles.event}>
          <span className={clsx(styles.eventDot, e.tone && styles[`tone_${e.tone}`])} aria-hidden="true">{e.icon}</span>
          <div className={styles.eventBody}>
            <div className={styles.eventHead}>
              <strong className={styles.eventTitle}>{e.title}</strong>
              <time className={styles.eventTime} dateTime={e.at}>{formatDateTime(e.at, locale)}</time>
            </div>
            {e.body && <div className={styles.eventText}>{e.body}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}
