"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { BadgeCheck, Bell, Briefcase, CheckCheck, ChevronRight, Layers, Package, Scale, ShieldAlert, Star, Wallet, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import RequireAuth from "@/components/layout/RequireAuth";
import { useSiteNav } from "@/components/layout/SiteNav";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { apiErrorMessage } from "@/lib/api/errors";
import { formatDate } from "@/lib/format";
import { useSession } from "@/lib/session";
import { useQueryClient } from "@tanstack/react-query";
import { useMessages } from "@/marketplace/hooks/useMessages";
import {
  CHANGED_EVENT, isUnread, notificationKeys, notificationTarget, notificationText, useMarkRead, useNotificationList, useReadAll, useUnreadCount,
  type NotificationItem,
} from "./api";
import styles from "./Notifications.module.css";

const ICONS: Record<string, LucideIcon> = {
  ORDER: Package, DELIVERY: Package, PAYMENT: Wallet, PAYOUT: Wallet,
  JOB: Briefcase, POST: Briefcase, APPLICATION: Briefcase, PROPOSAL: Briefcase,
  SERVICE: Layers, REVIEW: Star, DISPUTE: Scale, REPORT: ShieldAlert, SANCTION: ShieldAlert,
  SECURITY_SUPPORT: ShieldAlert, PROVIDER: BadgeCheck,
};

const VN_TZ = "Asia/Ho_Chi_Minh";
const dayKey = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-CA", { timeZone: VN_TZ });
};

/** /notifications: thong bao cua toi, nhom theo ngay; bam vao de doc va toi trang lien quan. */
export default function NotificationsPage() {
  return (
    <RequireAuth>
      <NotificationsContent />
    </RequireAuth>
  );
}

function NotificationsContent() {
  const t = useTranslations("notifications");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const qc = useQueryClient();
  const { navigate } = useSiteNav();
  const { signedIn } = useSession();
  useMessages(); // dung chung socket chat: thong bao moi den qua day

  const unreadOnly = sp.get("tab") === "unread";
  const list = useNotificationList(unreadOnly, signedIn);
  const unread = useUnreadCount(signedIn);
  const markRead = useMarkRead();
  const readAll = useReadAll();

  // Thong bao moi (socket) hoac doc tu cho khac (chuong tren header): tai lai.
  useEffect(() => {
    const refresh = (e: Event) => {
      if ((e as CustomEvent<{ source?: string }>).detail?.source === "page") return;
      void qc.invalidateQueries({ queryKey: notificationKeys.all });
    };
    window.addEventListener("workgo-notification", refresh);
    window.addEventListener(CHANGED_EVENT, refresh);
    return () => {
      window.removeEventListener("workgo-notification", refresh);
      window.removeEventListener(CHANGED_EVENT, refresh);
    };
  }, [qc]);

  const items = useMemo(() => {
    const seen = new Set<string>();
    const out: NotificationItem[] = [];
    for (const page of list.data?.pages ?? []) {
      for (const item of page.items) {
        if (!seen.has(item.id)) { seen.add(item.id); out.push(item); }
      }
    }
    return out;
  }, [list.data]);

  // "Hom nay / Hom qua" tinh mot lan khi mo trang.
  const [days] = useState(() => ({ today: dayKey(new Date().toISOString()), yesterday: dayKey(new Date(Date.now() - 86_400_000).toISOString()) }));
  const groups = useMemo(() => {
    const { today, yesterday } = days;
    const map = new Map<string, { key: string; label: string; rows: NotificationItem[] }>();
    for (const item of items) {
      const key = dayKey(item.createdAt) || "unknown";
      let g = map.get(key);
      if (!g) {
        g = { key, label: key === today ? t("today") : key === yesterday ? t("yesterday") : formatDate(item.createdAt, locale), rows: [] };
        map.set(key, g);
      }
      g.rows.push(item);
    }
    return [...map.values()];
  }, [items, days, locale, t]);

  const setTab = (value: string) => router.replace(value === "unread" ? `${pathname}?tab=unread` : pathname);

  const open = (item: NotificationItem) => {
    if (isUnread(item)) {
      markRead.mutate(item.id, { onError: (err) => toast.show({ tone: "danger", message: apiErrorMessage(err, (k) => tErr(k)) }) });
    }
    const target = notificationTarget(item) as { page: string; params?: Record<string, string> } | null;
    if (target) navigate(target.page, target.params);
  };

  const unreadCount = unread.data ?? 0;
  const timeFmt = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "vi-VN", { hour: "2-digit", minute: "2-digit", timeZone: VN_TZ });

  return (
    <div className={clsx("wg-container", styles.page)}>
      <div className={styles.column}>
        <header className={styles.head}>
          <h1 className={styles.title}>{t("title")}</h1>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<CheckCheck size={16} />}
            loading={readAll.isPending}
            disabled={unreadCount === 0}
            onClick={() => readAll.mutate(undefined, { onError: () => toast.show({ tone: "danger", message: t("error") }) })}
          >
            {t("readAll")}
          </Button>
        </header>

        <Tabs
          ariaLabel={t("title")}
          value={unreadOnly ? "unread" : "all"}
          onValueChange={setTab}
          items={[
            { value: "all", label: t("all") },
            { value: "unread", label: t("unread"), count: unreadCount > 0 ? unreadCount : undefined },
          ]}
        />

        {list.isPending ? (
          <ul className={styles.list} aria-busy="true">
            {Array.from({ length: 5 }, (_, i) => (
              <li key={i} className={styles.skeletonRow}>
                <Skeleton circle width={40} height={40} />
                <span className={styles.body}><Skeleton width="45%" height={14} /><Skeleton width="85%" height={12} /></span>
              </li>
            ))}
          </ul>
        ) : list.isError && items.length === 0 ? (
          <ApiErrorState error={list.error} onRetry={() => void list.refetch()} retrying={list.isRefetching} size="inline" />
        ) : items.length === 0 ? (
          <EmptyState
            size="inline"
            icon={<Bell size={28} strokeWidth={1.75} />}
            title={unreadOnly ? t("emptyUnreadTitle") : t("emptyTitle")}
            description={unreadOnly ? t("emptyUnreadText") : t("emptyText")}
            action={unreadOnly ? <Button variant="secondary" onClick={() => setTab("all")}>{t("showAll")}</Button> : undefined}
          />
        ) : (
          <>
            {groups.map((g) => (
              <section key={g.key} className={styles.group} aria-label={g.label}>
                <h2 className={styles.groupLabel}>{g.label}</h2>
                <ul className={styles.list}>
                  {g.rows.map((item) => {
                    const Icon = (item.referenceType && ICONS[item.referenceType]) || Bell;
                    const target = notificationTarget(item);
                    const fresh = isUnread(item);
                    const text = notificationText(item, t);
                    return (
                      <li key={item.id}>
                        <button type="button" className={clsx(styles.row, fresh && styles.rowUnread)} onClick={() => open(item)}>
                          <span className={styles.icon} aria-hidden="true"><Icon size={18} /></span>
                          <span className={styles.body}>
                            <span className={styles.rowTop}>
                              <strong className={styles.rowTitle}>{text.title}</strong>
                              <time className={styles.time} dateTime={item.createdAt}>
                                {Number.isNaN(new Date(item.createdAt).getTime()) ? "" : timeFmt.format(new Date(item.createdAt))}
                              </time>
                            </span>
                            <span className={styles.content}>{text.content}</span>
                          </span>
                          {fresh && (<><span className={styles.dot} aria-hidden="true" /><span className="sr-only">{t("unread")}</span></>)}
                          {target && <ChevronRight size={16} className={styles.chevron} aria-hidden="true" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
            {list.isFetchNextPageError && (
              <p className={styles.moreError} role="alert">{t("error")}</p>
            )}
            {list.hasNextPage && (
              <Button variant="secondary" className={styles.more} loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
                {t("loadMore")}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
