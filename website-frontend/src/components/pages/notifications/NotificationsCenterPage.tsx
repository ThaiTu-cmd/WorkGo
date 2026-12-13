"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { notificationApi, notificationTarget } from "@/marketplace/api/notificationApi";
import { useAuthToken, useMessages } from "@/components/shell/backend";

type Item = { id: string; title: string; content: string; createdAt: string; readAt: string | null; referenceType: string; referenceId: string | null };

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
      setReload(value => value + 1);
      if (item) {
        const target = notificationTarget(item);
        if (target) window.dispatchEvent(new CustomEvent("workgo-navigate", { detail: target }));
      }
    } catch (err) { setError((err as Error)?.message || t("error")); }
    finally { setBusy(false); }
  };
  return <main style={{ maxWidth: 800, margin: "40px auto", padding: 20 }}>
    <h1>{t("title")}</h1>
    <div role="tablist" style={{ display: "flex", gap: 12 }}>
      <button type="button" role="tab" aria-selected={!unreadOnly} onClick={() => { setUnreadOnly(false); setPage(0); }}>{t("all")}</button>
      <button type="button" role="tab" aria-selected={unreadOnly} onClick={() => { setUnreadOnly(true); setPage(0); }}>{t("unread")}</button>
    </div>
    <button type="button" disabled={busy} onClick={() => void read()}>{t("readAll")}</button>
    {error && <p role="alert">{error}</p>}
    {!items.length && <p>{t("empty")}</p>}
    <ul style={{ display: "grid", gap: 12, padding: 0, listStyle: "none" }}>
      {items.map(item => <li key={item.id} style={{ border: "1px solid #ccc", padding: 12 }}>
        <button type="button" disabled={busy} onClick={() => void read(item)} style={{ textAlign: "left", width: "100%" }}>
          <strong>{item.title}</strong> {!item.readAt && <span>●</span>}
          <p>{item.content}</p><small>{new Date(item.createdAt).toLocaleString()}</small>
        </button>
      </li>)}
    </ul>
    <div style={{ display: "flex", gap: 12 }}>
      <button type="button" disabled={page === 0} onClick={() => setPage(value => value - 1)}>{t("previous")}</button>
      <span>{page + 1}/{Math.max(1, pages)}</span>
      <button type="button" disabled={page + 1 >= pages} onClick={() => setPage(value => value + 1)}>{t("next")}</button>
    </div>
  </main>;
}
