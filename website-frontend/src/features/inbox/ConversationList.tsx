"use client";

import { useState, type Ref } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { ExternalLink, MessagesSquare, Search, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatDate } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { ME, messageApi } from "@/marketplace/api/messageApi";
import { avatarColor, contextTitle, initialOf, type ConversationRow, type MessageStore } from "./types";
import styles from "./Inbox.module.css";

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** Gio neu la hom nay, con lai la ngay. */
function listTime(iso: string, locale: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return sameDay(d, new Date())
    ? new Intl.DateTimeFormat(locale === "en" ? "en-US" : "vi-VN", { hour: "2-digit", minute: "2-digit" }).format(d)
    : formatDate(iso, locale);
}

export default function ConversationList({ rows, store, activeId, onSelect, titleRef, compact = false, onClose }: {
  rows: ConversationRow[];
  store: MessageStore;
  activeId: string | null;
  onSelect: (id: string) => void;
  titleRef?: Ref<HTMLHeadingElement>;
  /** Bong bong chat: bo tieu de lon, them nut mo trang day du + dong panel. */
  compact?: boolean;
  onClose?: () => void;
}) {
  const t = useTranslations("inbox");
  const bubbleT = useTranslations("chatBubble");
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const q = query.trim().toLowerCase();
  const visible = rows.filter(
    (c) =>
      (!unreadOnly || c.unreadCount > 0) &&
      (!q || c.name.toLowerCase().includes(q) || contextTitle(c.context, (k) => t(`ctx_${k}`)).toLowerCase().includes(q) || c.last?.text.toLowerCase().includes(q)),
  );
  const loading = store.status === "idle" || store.status === "loading";

  return (
    <aside className={clsx(styles.listPane, compact && styles.compactList)} aria-label={t("listLabel")}>
      <div className={clsx(styles.listHead, compact && styles.compactHead)}>
        {compact ? (
          <div className={styles.headRow}>
            <h2 className={styles.headTitle}>{t("title")}</h2>
            <div className={styles.headActions}>
              <Button asChild variant="ghost" size="sm">
                <Link href={localizedPagePath(locale, "messages")} aria-label={bubbleT("openFullPage")} title={bubbleT("openFullPage")}><ExternalLink size={18} /></Link>
              </Button>
              {onClose && (
                <Button type="button" variant="ghost" size="sm" onClick={onClose} aria-label={bubbleT("close")} title={bubbleT("close")}><X size={18} /></Button>
              )}
            </div>
          </div>
        ) : (
          <h1 className={styles.listTitle} ref={titleRef} tabIndex={-1}>{t("title")}</h1>
        )}
        <Input type="search" leftIcon={<Search size={16} />} placeholder={t("search")} aria-label={t("search")} value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className={styles.filters} role="group" aria-label={t("filter")}>
          <button type="button" className={styles.chip} aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>{t("all")}</button>
          <button type="button" className={styles.chip} aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>{t("unread")}</button>
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <ul className={styles.list} aria-busy="true">
          {Array.from({ length: 5 }, (_, i) => (
            <li key={i} className={styles.row}><Skeleton circle width={40} height={40} /><span className={styles.rowBody}><Skeleton width="60%" height={14} /><Skeleton width="90%" height={12} /></span></li>
          ))}
        </ul>
      ) : store.status === "error" && rows.length === 0 ? (
        <div className={styles.listState} role="alert">
          <p>{t("loadFailed")}</p>
          <Button variant="secondary" size="sm" onClick={() => messageApi.reload()}>{t("retry")}</Button>
        </div>
      ) : visible.length === 0 ? (
        <div className={styles.listState}>
          <MessagesSquare size={28} strokeWidth={1.5} aria-hidden="true" />
          <p>{rows.length === 0 ? t("emptyList") : t("noMatch")}</p>
        </div>
      ) : (
        <ul className={styles.list}>
          {visible.map((c) => {
            const last = c.last;
            const preview = last
              ? last.recalledAt
                ? t("recalled")
                : `${last.senderId === ME ? `${t("you")} ` : ""}${last.text || (last.attachments?.length ? t("attachment") : "")}`
              : c.hasMessages ? "" : t("noMessagesYet");
            const time = last?.createdAt ?? c.lastMessageAt;
            return (
              <li key={c.id}>
                <button type="button" className={clsx(styles.row, c.id === activeId && styles.rowActive)} aria-current={c.id === activeId ? "true" : undefined} onClick={() => onSelect(c.id)}>
                  <span className={styles.avatar} style={{ background: avatarColor(c.participantId) }} aria-hidden="true">{initialOf(c.name)}</span>
                  <span className={styles.rowBody}>
                    <span className={styles.rowTop}>
                      <strong className={styles.rowName}>{c.name}</strong>
                      {time && <time className={styles.rowTime} dateTime={time}>{listTime(time, locale)}</time>}
                    </span>
                    {c.context && <span className={styles.rowCtx}>{contextTitle(c.context, (k) => t(`ctx_${k}`))}</span>}
                    <span className={styles.rowBottom}>
                      <span className={clsx(styles.preview, c.unreadCount > 0 && styles.previewUnread)}>{preview}</span>
                      {c.unreadCount > 0 && <span className={styles.count} aria-label={t("unreadCount", { count: c.unreadCount })}>{c.unreadCount}</span>}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {store.hasMoreConversations && (
        <Button
          variant="secondary"
          size="sm"
          className={styles.more}
          loading={loadingMore}
          onClick={() => { setLoadingMore(true); messageApi.loadMoreConversations().catch(() => {}).finally(() => setLoadingMore(false)); }}
        >
          {t("loadMore")}
        </Button>
      )}
    </aside>
  );
}
