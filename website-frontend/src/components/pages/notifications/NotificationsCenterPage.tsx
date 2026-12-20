"use client";

import { useEffect, useState } from "react";
import { Bell, CheckCheck, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { isUnread, notificationApi, notificationTarget, notificationText } from "@/marketplace/api/notificationApi";
import { useAuthToken, useMessages } from "@/components/shell/backend";
import styles from "./NotificationsCenterPage.module.css";

type Item = { id: string; type?: string; title: string; content: string; createdAt: string; readAt: string | null; referenceType: string; referenceId: string | null };

export default function NotificationsCenterPage() {
  const t = useTranslations("notifications");
  const token = useAuthToken();
  useMessages();
  const [items, setItems] = useState<Item[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!token) return;
    let alive = true;
    notificationApi.listNotifications({ unreadOnly, page, size: 20 }).then(response => {
      if (!alive) return;
      const data = response?.result;
      if (!Array.isArray(data?.data)) throw new Error(t("error"));
      setItems(data.data); setPages(data.totalPages ?? 0); setError("");
    }).catch(err => { if (alive) setError(err?.message || t("error")); });
    return () => { alive = false; };
  }, [token, unreadOnly, page, reload, t]);
  useEffect(() => {
    const handler = () => setReload(value => value + 1);
    window.addEventListener("workgo-notification", handler);
    return () => window.removeEventListener("workgo-notification", handler);
  }, []);
  const read = async (item?: Item) => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      if (item) { if (!item.readAt) await notificationApi.markRead(item.id); }
      else await notificationApi.readAll();
      window.dispatchEvent(new Event("workgo-notification"));
      if (item) {
        const target = notificationTarget(item);
        if (target) window.dispatchEvent(new CustomEvent("workgo-navigate", { detail: target }));
      }
    } catch (err) { setError((err as Error)?.message || t("error")); }
    finally { setBusy(false); }
  };
  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t("title")}</h1>
      <div className={styles.panel}>
        <div className={styles.toolbar}>
          <div className={styles.filters}>
            <button
              type="button"
              className={styles.filter}
              aria-pressed={!unreadOnly}
              onClick={() => { setUnreadOnly(false); setPage(0); }}
            >
              {t("all")}
            </button>
            <button
              type="button"
              className={styles.filter}
              aria-pressed={unreadOnly}
              onClick={() => { setUnreadOnly(true); setPage(0); }}
            >
              {t("unread")}
            </button>
          </div>
          <button type="button" className={styles.button} disabled={busy} onClick={() => void read()}>
            <CheckCheck size={16} aria-hidden="true" />
            {t("readAll")}
          </button>
        </div>
        {error && <p className={styles.error} role="alert">{error}</p>}
        {items.length > 0 ? (
          <ul className={styles.list}>
            {items.map(item => (
              <li key={item.id}>
                <button
                  type="button"
                  className={styles.item}
                  data-unread={isUnread(item)}
                  disabled={busy}
                  onClick={() => void read(item)}
                >
                  <span className={styles.itemTitle}>
                    {notificationText(item, t).title}
                    {isUnread(item) && (
                      <>
                        <span className={styles.unreadDot} aria-hidden="true" />
                        <span className="sr-only">{t("unread")}</span>
                      </>
                    )}
                  </span>
                  <span className={styles.itemContent}>{notificationText(item, t).content}</span>
                  <time className={styles.itemDate} dateTime={item.createdAt}>
                    {new Date(item.createdAt).toLocaleString()}
                  </time>
                </button>
              </li>
            ))}
          </ul>
        ) : !error && (
          <div className={styles.empty} role="status">
            <Bell size={24} aria-hidden="true" />
            <p>{t("empty")}</p>
          </div>
        )}
        <div className={styles.pagination}>
          <button type="button" className={styles.button} disabled={page === 0} onClick={() => setPage(value => value - 1)}>
            <ChevronLeft size={16} aria-hidden="true" />
            {t("previous")}
          </button>
          <span className={styles.pageCount}>{page + 1}/{Math.max(1, pages)}</span>
          <button type="button" className={styles.button} disabled={page + 1 >= pages} onClick={() => setPage(value => value + 1)}>
            {t("next")}
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </main>
  );
}
