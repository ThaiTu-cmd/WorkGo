"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, ChevronRight, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { decodeToken, useAuthToken, useMessages } from "@/components/shell/backend";
import { useToast } from "@/components/ui/Toast";
import { notificationApi, isUnread, notificationTarget, notificationText } from "@/marketplace/api/notificationApi";
import { useSiteNav } from "@/components/layout/SiteNav";
import { CHANGED_EVENT } from "@/features/notifications/api";
import styles from "./NotificationBell.module.css";

type NotificationItem = { id: string; type?: string; title: string; content: string; readAt: string | null; createdAt: string; referenceType: string; referenceId: string | null };

type NotificationBellProps = { className?: string; onViewAll?: () => void };

export default function NotificationBell(props: NotificationBellProps) {
  const token = useAuthToken();
  const userId = decodeToken(token)?.userId ?? token;
  return token ? <Inbox key={String(userId)} {...props} /> : null;
}

function Inbox({ className = "", onViewAll }: NotificationBellProps) {
  const t = useTranslations("notifications");
  const toast = useToast();
  useMessages(); // Share the chat socket, including notification subscription.
  const { navigate } = useSiteNav();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const version = useRef(0);
  const reading = useRef(false);
  const lastFocusRefresh = useRef(0);
  const seenIds = useRef<Set<string>>(new Set());
  const load = useCallback(async () => {
    if (reading.current) return;
    const request = ++version.current;
    try {
      const inbox = await notificationApi.getInbox();
      if (!alive.current || request !== version.current) return;
      seenIds.current = new Set(inbox.items.map((item: NotificationItem) => item.id));
      setItems(inbox.items); setUnreadCount(inbox.unreadCount); setError(false);
    } catch { if (alive.current && request === version.current) setError(true); }
    finally { if (alive.current && request === version.current) setLoading(false); }
  }, []);
  useEffect(() => {
    alive.current = true;
    const refresh = (event?: Event) => {
      const item = (event as CustomEvent<NotificationItem> | undefined)?.detail;
      if (item?.id) {
        const isNew = !seenIds.current.has(item.id);
        seenIds.current.add(item.id);
        setItems((prev) => [item, ...prev.filter((row) => row.id !== item.id)].slice(0, 15));
        if (isNew && isUnread(item)) setUnreadCount((count) => count + 1);
        if (isNew && item.title) {
          const text = notificationText(item, t);
          toast.show({ tone: "info", title: text.title, message: text.content || text.title });
        }
      }
      void load();
    };
    // Doc o trang /notifications: tai lai so chua doc. Tu doc o day thi load() ben duoi lo.
    const changed = (event: Event) => {
      if ((event as CustomEvent<{ source?: string }>).detail?.source !== "bell") void load();
    };
    const onActive = () => {
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastFocusRefresh.current < 2000) return;
      lastFocusRefresh.current = now;
      void load();
    };
    queueMicrotask(refresh);
    const timer = setInterval(refresh, 30000);
    window.addEventListener("workgo-notification", refresh);
    window.addEventListener(CHANGED_EVENT, changed);
    window.addEventListener("focus", onActive);
    document.addEventListener("visibilitychange", onActive);
    return () => {
      alive.current = false; clearInterval(timer);
      window.removeEventListener("workgo-notification", refresh);
      window.removeEventListener(CHANGED_EVENT, changed);
      window.removeEventListener("focus", onActive);
      document.removeEventListener("visibilitychange", onActive);
    };
  }, [load, t, toast]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("mousedown", outside); window.addEventListener("keydown", escape);
    return () => { window.removeEventListener("mousedown", outside); window.removeEventListener("keydown", escape); };
  }, [open]);
  const read = async (item?: NotificationItem) => {
    if (reading.current) return;
    reading.current = true; setBusy(true); version.current++;
    try {
      if (item) { if (isUnread(item)) await notificationApi.markRead(item.id); }
      else await notificationApi.readAll();
      if (!alive.current) return;
      reading.current = false;
      await load();
      window.dispatchEvent(new CustomEvent(CHANGED_EVENT, { detail: { source: "bell" } }));
      if (!alive.current) return;
      if (item) {
        const target = notificationTarget(item) as { page: string; params?: Record<string, string> } | null;
        if (target) { navigate(target.page, target.params); setOpen(false); }
      }
    } catch { if (alive.current) setError(true); }
    finally { reading.current = false; if (alive.current) setBusy(false); }
  };
  return (
    <div className={`${styles.root} ${className}`} ref={root}>
      <button
        type="button"
        className={styles.bellBtn}
        aria-label={t("title")}
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          void load();
        }}
      >
        <Bell size={20} aria-hidden="true" />
        {unreadCount > 0 && (
          <span className={styles.unreadBadge}>{unreadCount > 99 ? "99+" : unreadCount}</span>
        )}
      </button>
      {open && (
        <section className={styles.popover} aria-label={t("title")}>
          <div className={styles.header}>
            <h2 className={styles.title}>{t("title")}</h2>
            <button
              type="button"
              className={styles.readAllBtn}
              disabled={busy || !unreadCount}
              onClick={() => void read()}
            >
              <CheckCheck size={14} aria-hidden="true" />
              <span>{t("readAll")}</span>
            </button>
          </div>
          {error && (
            <div className={styles.errorBox} role="alert">
              <span>{t("error")}</span>
              <button type="button" className={styles.retryBtn} onClick={() => void load()}>
                {t("retry")}
              </button>
            </div>
          )}
          <div className={styles.list}>
            {loading ? (
              <div className={styles.stateBox}>
                <Loader2 size={20} className={styles.spin} aria-label={t("loading")} />
              </div>
            ) : !error && !items.length ? (
              <p className={styles.stateBox}>{t("empty")}</p>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void read(item)}
                  className={`${styles.itemBtn} ${isUnread(item) ? styles.itemUnread : ""}`}
                >
                  <span className={styles.itemTitle}>{notificationText(item, t).title}</span>
                  <p className={styles.itemContent}>{notificationText(item, t).content}</p>
                </button>
              ))
            )}
          </div>
          <div className={styles.footer}>
            <button
              type="button"
              className={styles.viewAllBtn}
              onClick={() => {
                setOpen(false);
                onViewAll?.();
                navigate("notifications");
              }}
            >
              {t("viewAll")}
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
