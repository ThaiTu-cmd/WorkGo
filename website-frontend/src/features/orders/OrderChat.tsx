"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { AlertCircle, Check, CheckCheck, Download, MessageSquare, Paperclip, Pencil, Send, Trash2, Undo2, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SkeletonText } from "@/components/ui/Skeleton";
import { formatDateTime } from "@/lib/format";
import { ME, messageApi, messageErrorMessage } from "@/marketplace/api/messageApi";
import { useMessages } from "@/marketplace/hooks/useMessages";
import { type Order, type OrderRole, formatBytes } from "./api";
import styles from "./OrderChat.module.css";

// Kieu du lieu cua kho tin nhan (messageApi.js), chi phan trang nay dung.
type Attachment = { id: string; fileUrl: string; fileName: string; mimeType: string; sizeBytes: number };
type ChatMessage = {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  attachments?: Attachment[];
  createdAt: string;
  read: boolean;
  seen?: boolean;
  editedAt?: string | null;
  recalledAt?: string | null;
  pending?: boolean;
  failed?: boolean;
  clientMessageId?: string;
};
type Conversation = { id: string; status?: string; unreadCount: number; context?: { type: string; id: string } | null };
type Store = { userId: string | null; status: string; error: string | null; conversations: Conversation[]; messages: ChatMessage[]; hasOlder: Record<string, boolean> };
type SendResult = { ok: boolean; error?: string };

const LOCAL_ERROR_KEYS: Record<string, string> = {
  CHAT_FILE_INVALID: "fileInvalid",
  CHAT_UPLOAD_INCOMPLETE: "uploadIncomplete",
  CHAT_DOWNLOAD_INVALID: "invalidDownload",
  SESSION_CHANGED: "sessionChanged",
};
const FILE_TYPES = "image/png,image/jpeg,image/webp,application/pdf,application/zip,video/mp4";
const MAX_LENGTH = 5000;

/**
 * Tin nhan giua khach va nguoi ban, gan voi don nay (context ORDER).
 * Chua co cuoc tro chuyen thi chi tao khi gui tin dau tien.
 */
export default function OrderChat({ order, role, counterpart }: { order: Order; role: OrderRole; counterpart?: string | null }) {
  const t = useTranslations("orders.chat");
  const chatT = useTranslations("communication");
  const locale = useLocale();
  const store = useMessages() as unknown as Store;
  const conversation = store.conversations.find((c) => c.context?.type === "order" && c.context.id === order.orderId);
  const [openedId, setOpenedId] = useState<string | null>(null);
  const conversationId = conversation?.id ?? openedId;
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLOListElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  // communication-service dong chat khi don ket thuc (COMPLETED / CANCELLED).
  const ended = order.orderStatus === "COMPLETED" || order.orderStatus === "CANCELLED";
  const closed = ended || (!!conversation?.status && conversation.status !== "ACTIVE");

  const errorText = (err: unknown) => {
    const code = (err as { code?: string })?.code;
    return code && LOCAL_ERROR_KEYS[code] ? chatT(LOCAL_ERROR_KEYS[code]) : messageErrorMessage(err);
  };

  const thread = store.messages
    .filter((m) => m.conversationId === conversationId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const unread = conversation?.unreadCount ?? 0;

  // Giu cuoc tro chuyen moi trong luc the dang hien; danh dau da doc tin cua ben kia.
  useEffect(() => (conversationId ? messageApi.watchConversation(conversationId) : undefined), [conversationId]);
  const hasUnreadLoaded = thread.some((m) => m.senderId !== ME && !m.read);
  useEffect(() => {
    if (conversationId && (unread > 0 || hasUnreadLoaded)) messageApi.markRead(conversationId);
  }, [conversationId, unread, hasUnreadLoaded]);

  // Cuon xuong tin moi nhat khi co tin moi.
  const lastId = thread.at(-1)?.id;
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastId]);

  const send = useMutation({
    meta: { silent: true },
    mutationFn: async () => {
      let id = conversationId;
      if (!id) {
        id = (await messageApi.openConversation({
          ...(role === "CLIENT" ? { providerId: order.providerId } : { participantId: order.clientId }),
          participantName: counterpart ?? null,
          participantRole: role === "CLIENT" ? "PROVIDER" : "CLIENT",
          context: { type: "order", id: order.orderId, title: order.title },
        })) as string;
        setOpenedId(id);
      }
      const attachments = [];
      for (const f of files) attachments.push(await messageApi.uploadAttachment(id, f));
      const res = (await messageApi.sendMessage(id, text.trim(), { attachments })) as SendResult;
      if (!res.ok) throw Object.assign(new Error(res.error), { shown: true });
    },
    onMutate: () => setError(""),
    onSuccess: () => {
      setText("");
      setFiles([]);
    },
    onError: (err) => setError((err as { shown?: boolean }).shown ? (err as Error).message : errorText(err)),
  });

  const canSend = !send.isPending && !closed && (text.trim().length > 0 || files.length > 0);
  const loading = store.status === "loading" || store.status === "idle";

  return (
    <Card padding="lg" as="section" className={styles.card} aria-label={t("title")}>
      <div className={styles.head}>
        <h2 className={styles.title}><MessageSquare size={18} aria-hidden="true" />{t("title")}</h2>
        {counterpart && <span className={styles.with}>{t("with", { p0: counterpart })}</span>}
        {unread > 0 && <Badge tone="brand" size="sm">{t("unread", { p0: unread })}</Badge>}
      </div>

      {loading && !conversationId ? (
        <SkeletonText lines={3} />
      ) : store.status === "error" && !conversationId ? (
        <div className={styles.empty}>
          <p className={styles.error} role="alert">{store.error}</p>
          <div><Button variant="secondary" size="sm" onClick={() => messageApi.reload()}>{t("retry")}</Button></div>
        </div>
      ) : thread.length === 0 ? (
        <p className={styles.empty}>{t(closed ? "emptyEnded" : role === "CLIENT" ? "emptyClient" : "emptyProvider")}</p>
      ) : (
        <>
          {conversationId && store.hasOlder[conversationId] && (
            <div className={styles.older}>
              <Button variant="ghost" size="sm" onClick={() => messageApi.loadOlder(conversationId)}>{t("older")}</Button>
            </div>
          )}
          <ol ref={listRef} className={styles.thread} aria-live="polite">
            {thread.map((m) => (
              <Bubble key={m.id} message={m} locale={locale} readOnly={closed} onError={(e) => setError(errorText(e))} />
            ))}
          </ol>
        </>
      )}

      {closed ? (
        <p className={styles.note}>{t("closed")}</p>
      ) : (
        <form
          className={styles.composer}
          onSubmit={(e) => { e.preventDefault(); if (canSend) send.mutate(); }}
        >
          {files.length > 0 && (
            <ul className={styles.files}>
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className={styles.fileChip}>
                  <Paperclip size={12} aria-hidden="true" />
                  <span>{f.name}</span>
                  <button type="button" aria-label={t("removeFile", { p0: f.name })} disabled={send.isPending} onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}>
                    <X size={12} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <textarea
            aria-label={t("placeholder")}
            className={styles.input}
            rows={2}
            maxLength={MAX_LENGTH}
            value={text}
            placeholder={t("placeholder")}
            disabled={send.isPending}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (canSend) send.mutate();
              }
            }}
          />
          <div className={styles.bar}>
            <Button type="button" variant="ghost" size="sm" leftIcon={<Paperclip size={14} />} disabled={send.isPending} onClick={() => fileInput.current?.click()}>
              {t("attach")}
            </Button>
            <span className={styles.hint}>{t("enterHint")}</span>
            <Button type="submit" size="sm" leftIcon={<Send size={14} />} loading={send.isPending} disabled={!canSend}>{t("send")}</Button>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept={FILE_TYPES}
            multiple
            hidden
            onChange={(e) => { const picked = Array.from(e.target.files ?? []); e.target.value = ""; setFiles((prev) => [...prev, ...picked].slice(0, 5)); }}
          />
          {error && <p className={styles.error} role="alert">{error}</p>}
        </form>
      )}
    </Card>
  );
}

function Bubble({ message: m, locale, onError, readOnly = false }: { message: ChatMessage; locale: string; onError: (err: unknown) => void; readOnly?: boolean }) {
  const t = useTranslations("orders.chat");
  const mine = m.senderId === ME;
  const recalled = Boolean(m.recalledAt);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(m.text);
  const [confirmAction, setConfirmAction] = useState<"recall" | "delete" | null>(null);
  const resend = useMutation({ meta: { silent: true }, mutationFn: () => messageApi.resendMessage(m) });
  const edit = useMutation({
    meta: { silent: true },
    mutationFn: () => messageApi.editMessage(m.id, draft.trim()),
    onSuccess: () => setEditing(false),
    onError,
  });
  const recall = useMutation({
    meta: { silent: true },
    mutationFn: () => messageApi.recallMessage(m.id),
    onSuccess: () => setConfirmAction(null),
    onError,
  });
  const del = useMutation({
    meta: { silent: true },
    mutationFn: () => messageApi.deleteMessageForMe(m.id),
    onError,
  });
  const busy = edit.isPending || recall.isPending || del.isPending;
  const canAct = mine && !readOnly && !m.pending && !m.failed && !recalled && !editing;
  const save = () => {
    if (draft.trim() && draft.trim() !== m.text && !edit.isPending) edit.mutate();
  };
  return (
    <li className={clsx(styles.msg, mine ? styles.mine : styles.theirs)}>
      <div className={clsx(styles.bubble, m.failed && styles.failed)}>
        {recalled ? (
          <p className={styles.recalledText}>{t("recalled")}</p>
        ) : editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <textarea
              autoFocus
              aria-label={t("edit")}
              className={styles.editInput}
              rows={2}
              maxLength={5000}
              value={draft}
              disabled={edit.isPending}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  save();
                }
              }}
            />
            <div className={styles.editActions}>
              <button type="button" className={styles.editBtn} disabled={edit.isPending} onClick={() => { setEditing(false); setDraft(m.text); }}>{t("cancelEdit")}</button>
              <button type="submit" className={styles.editBtn} disabled={edit.isPending || !draft.trim() || draft.trim() === m.text}>{t("saveEdit")}</button>
            </div>
          </form>
        ) : (
          <>
            {m.text && <p className={styles.text}>{m.text}</p>}
            {(m.attachments ?? []).map((a) => (
              <AttachmentRow key={a.id} conversationId={m.conversationId} attachment={a} onError={onError} />
            ))}
          </>
        )}
      </div>
      <span className={styles.meta}>
        {formatDateTime(m.createdAt, locale)}
        {mine && !m.failed && (m.pending ? ` · ${t("sending")}` : m.seen ? <CheckCheck size={12} aria-label={t("seen")} /> : <Check size={12} aria-label={t("sent")} />)}
        {m.editedAt && !recalled && <span>({t("edited")})</span>}
        {m.failed && (
          <>
            <AlertCircle size={12} aria-hidden="true" /> {t("failed")}
            <button type="button" className={styles.linkBtn} disabled={resend.isPending} onClick={() => resend.mutate()}>{t("resend")}</button>
          </>
        )}
        {canAct && confirmAction ? (
          <>
            <span>{confirmAction === "recall" ? t("recallConfirm") : t("deleteConfirm")}</span>
            <button
              type="button"
              className={styles.linkBtn}
              disabled={busy}
              onClick={() => (confirmAction === "recall" ? recall.mutate() : del.mutate())}
            >
              {t("confirmAction")}
            </button>
            <button type="button" className={styles.linkBtn} disabled={busy} onClick={() => setConfirmAction(null)}>{t("cancelEdit")}</button>
          </>
        ) : canAct ? (
          <>
            <button type="button" className={styles.msgAction} disabled={busy} onClick={() => { setDraft(m.text); setEditing(true); }} aria-label={t("edit")} title={t("edit")}><Pencil size={13} aria-hidden="true" /></button>
            <button type="button" className={styles.msgAction} disabled={busy} onClick={() => setConfirmAction("recall")} aria-label={t("recall")} title={t("recall")}><Undo2 size={13} aria-hidden="true" /></button>
            <button type="button" className={styles.msgAction} disabled={busy} onClick={() => setConfirmAction("delete")} aria-label={t("deleteForMe")} title={t("deleteForMe")}><Trash2 size={13} aria-hidden="true" /></button>
          </>
        ) : null}
      </span>
    </li>
  );
}

export function AttachmentRow({ conversationId, attachment: a, onError }: { conversationId: string; attachment: Attachment; onError: (err: unknown) => void }) {
  const t = useTranslations("orders.chat");
  const dl = useMutation({
    meta: { silent: true },
    mutationFn: async () => {
      const blob = (await messageApi.downloadAttachment(conversationId, a)) as unknown as Blob;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = a.fileName || "file";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    onError,
  });
  return (
    <button type="button" className={styles.attachment} disabled={dl.isPending} onClick={() => dl.mutate()} aria-label={t("download", { p0: a.fileName })}>
      <Download size={14} aria-hidden="true" />
      <span className={styles.attachName}>{a.fileName}</span>
      <small>{formatBytes(a.sizeBytes)}</small>
    </button>
  );
}
