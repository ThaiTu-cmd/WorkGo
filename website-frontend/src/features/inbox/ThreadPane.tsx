"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { AlertCircle, ArrowLeft, Check, CheckCheck, ExternalLink, Paperclip, Send, ShieldAlert, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { AttachmentRow } from "@/features/orders/OrderChat";
import { formatDate, formatDateTime } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { ME, messageApi, messageErrorMessage } from "@/marketplace/api/messageApi";
import { trustApi } from "@/marketplace/api/trustApi";
import { avatarColor, contextTitle, initialOf, type ChatMessage, type ConversationRow } from "./types";
import chat from "@/features/orders/OrderChat.module.css";
import styles from "./Inbox.module.css";

const FILE_TYPES = "image/png,image/jpeg,image/webp,application/pdf,application/zip,video/mp4";
const MAX_LENGTH = 5000;
const MAX_FILES = 5;
const REPORT_MIN = 20;
const REPORT_MAX = 150;
const LOCAL_ERROR_KEYS: Record<string, string> = {
  CHAT_FILE_INVALID: "fileInvalid",
  CHAT_UPLOAD_INCOMPLETE: "uploadIncomplete",
  CHAT_DOWNLOAD_INVALID: "invalidDownload",
  SESSION_CHANGED: "sessionChanged",
};

export default function ThreadPane({ conversation: c, messages, hasOlder, backHref }: {
  conversation: ConversationRow;
  messages: ChatMessage[];
  hasOlder: boolean;
  backHref: string;
}) {
  const t = useTranslations("inbox");
  const chatT = useTranslations("orders.chat");
  const commT = useTranslations("communication");
  const roleT = useTranslations("chatFormat");
  const locale = useLocale();
  const toast = useToast();
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [reporting, setReporting] = useState<ChatMessage | null>(null);
  const [now] = useState(() => Date.now());
  const scroller = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const id = c.id;
  const closed = c.status !== "ACTIVE";

  const errorText = (err: unknown) => {
    const code = (err as { code?: string })?.code;
    return code && LOCAL_ERROR_KEYS[code] ? commT(LOCAL_ERROR_KEYS[code]) : messageErrorMessage(err);
  };

  // Giu cuoc tro chuyen dang xem luon moi; danh dau da doc tin cua ben kia.
  useEffect(() => messageApi.watchConversation(id), [id]);
  const loadedUnread = messages.some((m) => m.senderId !== ME && !m.read);
  useEffect(() => {
    if (c.unreadCount > 0 || loadedUnread) messageApi.markRead(id);
  }, [id, c.unreadCount, loadedUnread]);

  // Cuon xuong tin moi nhat khi co tin moi (khong giat khi dang doc tin cu).
  const lastId = messages.at(-1)?.id;
  const stick = useRef(true);
  useEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lastId]);

  const send = useMutation({
    meta: { silent: true },
    mutationFn: async () => {
      const attachments = [];
      for (const f of files) attachments.push(await messageApi.uploadAttachment(id, f));
      const res = (await messageApi.sendMessage(id, text.trim(), { attachments })) as { ok: boolean; error?: string };
      if (!res.ok) throw Object.assign(new Error(res.error === "SESSION_CHANGED" ? commT("sessionChanged") : res.error), { shown: true });
    },
    onMutate: () => setError(""),
    onSuccess: () => {
      stick.current = true;
      setText("");
      setFiles([]);
    },
    onError: (err) => setError((err as { shown?: boolean }).shown ? (err as Error).message : errorText(err)),
  });
  const canSend = !send.isPending && !closed && (text.trim().length > 0 || files.length > 0);

  const items = useMemo(() => {
    const out: ({ kind: "day"; key: string; label: string } | { kind: "msg"; key: string; m: ChatMessage })[] = [];
    let day = "";
    const today = new Date(now).toDateString();
    const yesterday = new Date(now - 86_400_000).toDateString();
    for (const m of messages) {
      const d = new Date(m.createdAt).toDateString();
      if (d !== day) {
        day = d;
        out.push({ kind: "day", key: `d-${d}`, label: d === today ? roleT("today") : d === yesterday ? roleT("yesterday") : formatDate(m.createdAt, locale) });
      }
      out.push({ kind: "msg", key: m.id, m });
    }
    return out;
  }, [messages, locale, roleT, now]);

  const ctx = c.context;
  const ctxHref = !ctx?.id ? null
    : ctx.type === "order" ? localizedPagePath(locale, "orders", { orderId: ctx.id })
    : ctx.type === "job" ? localizedPagePath(locale, "job-detail", { jobId: ctx.id })
    : localizedPagePath(locale, "detail", { serviceId: ctx.id });

  return (
    <section className={styles.chatPane} aria-label={t("conversationWith", { p0: c.name })}>
      <header className={styles.chatHead}>
        <Button asChild variant="ghost" size="sm" className={styles.back}><Link href={backHref} aria-label={t("back")}><ArrowLeft size={18} /></Link></Button>
        <span className={styles.avatar} style={{ background: avatarColor(c.participantId) }} aria-hidden="true">{initialOf(c.name)}</span>
        <span className={styles.who}>
          <strong>{c.name}</strong>
          {(c.participantRole || ctx) && <small>{[c.participantRole ? roleT(c.participantRole) : "", contextTitle(ctx, (k) => t(`ctx_${k}`))].filter(Boolean).join(" · ")}</small>}
        </span>
        {ctxHref && (
          <Button asChild variant="secondary" size="sm" rightIcon={<ExternalLink size={14} />}>
            <Link href={ctxHref}>{t(ctx!.type === "order" ? "viewOrder" : ctx!.type === "job" ? "viewJob" : "viewService")}</Link>
          </Button>
        )}
      </header>

      <div
        ref={scroller}
        className={styles.scroll}
        onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
      >
        {hasOlder && (
          <div style={{ alignSelf: "center" }}>
            <Button variant="ghost" size="sm" onClick={() => { stick.current = false; messageApi.loadOlder(id).catch((e: unknown) => toast.show({ tone: "danger", message: errorText(e) })); }}>{chatT("older")}</Button>
          </div>
        )}
        {messages.length === 0 ? (
          <p style={{ margin: "auto", color: "var(--text-muted)", textAlign: "center" }}>{t("emptyThread", { p0: c.name })}</p>
        ) : (
          <ol className={styles.msgs} aria-live="polite">
            {items.map((it) => it.kind === "day"
              ? <li key={it.key} className={styles.day} style={{ alignSelf: "center" }}>{it.label}</li>
              : <Bubble key={it.key} message={it.m} locale={locale} onError={(e) => setError(errorText(e))} onReport={() => setReporting(it.m)} />)}
          </ol>
        )}
      </div>

      <div className={styles.composerWrap}>
        {closed ? (
          <p className={chat.note}>{commT("closed")}</p>
        ) : (
          <form className={chat.composer} onSubmit={(e) => { e.preventDefault(); if (canSend) send.mutate(); }}>
            {files.length > 0 && (
              <ul className={chat.files}>
                {files.map((f, i) => (
                  <li key={`${f.name}-${i}`} className={chat.fileChip}>
                    <Paperclip size={12} aria-hidden="true" />
                    <span>{f.name}</span>
                    <button type="button" aria-label={chatT("removeFile", { p0: f.name })} disabled={send.isPending} onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}><X size={12} /></button>
                  </li>
                ))}
              </ul>
            )}
            <textarea
              aria-label={chatT("placeholder")}
              className={chat.input}
              rows={2}
              maxLength={MAX_LENGTH}
              value={text}
              placeholder={chatT("placeholder")}
              disabled={send.isPending}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (canSend) send.mutate(); }
              }}
            />
            <div className={chat.bar}>
              <Button type="button" variant="ghost" size="sm" leftIcon={<Paperclip size={14} />} disabled={send.isPending || files.length >= MAX_FILES} onClick={() => fileInput.current?.click()}>{chatT("attach")}</Button>
              <span className={chat.hint}>{chatT("enterHint")}</span>
              <Button type="submit" size="sm" leftIcon={<Send size={14} />} loading={send.isPending} disabled={!canSend}>{chatT("send")}</Button>
            </div>
            <input ref={fileInput} type="file" accept={FILE_TYPES} multiple hidden onChange={(e) => { const picked = Array.from(e.target.files ?? []); e.target.value = ""; setFiles((prev) => [...prev, ...picked].slice(0, MAX_FILES)); }} />
            {error && <p className={chat.error} role="alert">{error}</p>}
          </form>
        )}
      </div>

      {reporting && <ReportModal message={reporting} onClose={() => setReporting(null)} />}
    </section>
  );
}

function Bubble({ message: m, locale, onError, onReport }: { message: ChatMessage; locale: string; onError: (e: unknown) => void; onReport: () => void }) {
  const t = useTranslations("orders.chat");
  const r = useTranslations("chatReports");
  const mine = m.senderId === ME;
  const resend = useMutation({ meta: { silent: true }, mutationFn: () => messageApi.resendMessage(m) });
  return (
    <li className={clsx(chat.msg, mine ? chat.mine : chat.theirs)}>
      <div className={clsx(chat.bubble, m.failed && chat.failed)}>
        {m.text && <p className={chat.text}>{m.text}</p>}
        {(m.attachments ?? []).map((a) => <AttachmentRow key={a.id} conversationId={m.conversationId} attachment={a} onError={onError} />)}
      </div>
      <span className={chat.meta}>
        {formatDateTime(m.createdAt, locale)}
        {mine && !m.failed && (m.pending ? ` · ${t("sending")}` : m.seen ? <CheckCheck size={12} aria-label={t("seen")} /> : <Check size={12} aria-label={t("sent")} />)}
        {m.failed && (
          <>
            <AlertCircle size={12} aria-hidden="true" /> {t("failed")}
            <button type="button" className={chat.linkBtn} disabled={resend.isPending} onClick={() => resend.mutate()}>{t("resend")}</button>
          </>
        )}
        {!mine && !m.pending && !m.failed && (
          <button type="button" className={styles.reportBtn} onClick={onReport}><ShieldAlert size={12} aria-hidden="true" style={{ verticalAlign: "-1px" }} /> {r("report")}</button>
        )}
      </span>
    </li>
  );
}

function ReportModal({ message, onClose }: { message: ChatMessage; onClose: () => void }) {
  const r = useTranslations("chatReports");
  const t = useTranslations("inbox");
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const submit = useMutation({
    meta: { silent: true },
    mutationFn: async () => {
      const res = (await trustApi.submitReport({ targetType: "MESSAGE", targetId: message.id, reason: reason.trim() })) as { result?: { reportId?: string } };
      if (!res?.result?.reportId) throw new Error(r("error"));
    },
    onSuccess: () => { toast.show({ tone: "success", message: r("success") }); onClose(); },
  });
  const len = reason.trim().length;
  const invalid = len < REPORT_MIN || len > REPORT_MAX;
  return (
    <Modal
      open
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={r("report")}
      size="sm"
      dismissible={!submit.isPending}
      footer={
        <>
          <Button variant="secondary" disabled={submit.isPending} onClick={onClose}>{r("cancel")}</Button>
          <Button loading={submit.isPending} onClick={() => { setTouched(true); if (!invalid) submit.mutate(); }}>{r("submit")}</Button>
        </>
      }
    >
      <div className={styles.fieldGap}>
        <Textarea
          label={r("reason")}
          rows={4}
          maxLength={REPORT_MAX}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          hint={`${len}/${REPORT_MAX}`}
          error={touched && invalid ? t("reportError", { p0: REPORT_MIN, p1: REPORT_MAX }) : undefined}
          disabled={submit.isPending}
        />
        {submit.isError && <p role="alert" style={{ margin: 0, color: "var(--danger)", fontSize: "var(--text-sm)" }}>{(submit.error as Error)?.message || r("error")}</p>}
      </div>
    </Modal>
  );
}
