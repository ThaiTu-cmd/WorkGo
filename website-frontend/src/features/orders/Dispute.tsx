"use client";

import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { Download, Paperclip, ShieldAlert, Upload } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatDateTime } from "@/lib/format";
import { trustApi } from "@/marketplace/api/trustApi";
import {
  ACTIVE_DISPUTE, type Dispute, type DisputeEvidence, type Order, type OrderRole, unwrap, useDisputeEvidence, useRefreshOrder,
} from "./api";
import ConfirmModal from "./ConfirmModal";
import styles from "./OrderFlow.module.css";

const TOPICS: Record<OrderRole, string[]> = {
  CLIENT: ["NOT_DELIVERED", "NOT_AS_DESCRIBED", "POOR_QUALITY", "NO_SHOW", "PAYMENT", "OTHER"],
  PROVIDER: ["UNRESPONSIVE", "SCOPE_CHANGE", "UNFAIR_REVISION", "PAYMENT", "OTHER"],
};
const DESC_MIN = 20;
const DESC_MAX = 2000;
const FILE_MAX = 10 * 1024 * 1024;
const TRUST_ERRORS = [5012, 5013, 5020];

const TONE: Record<string, BadgeTone> = {
  OPEN: "warning",
  UNDER_REVIEW: "info",
  RESOLVED_CLIENT: "success",
  RESOLVED_PROVIDER: "success",
  RESOLVED: "success",
  REJECTED: "neutral",
  CANCELLED: "neutral",
  CLOSED: "neutral",
};

function useTrustError() {
  const t = useTranslations("orders.dispute");
  return (err: unknown) => {
    const code = Number((err as { code?: unknown } | null)?.code);
    return TRUST_ERRORS.includes(code) ? t(`errors.${code}`) : (err as Error)?.message || t("failed");
  };
}

/** Mo tranh chap cho don: chu de + mo ta + (tuy chon) mot file bang chung. */
export function DisputeDialog({ order, role, open, onOpenChange }: { order: Order; role: OrderRole; open: boolean; onOpenChange: (v: boolean) => void }) {
  return open ? <DisputeDialogBody order={order} role={role} onOpenChange={onOpenChange} /> : null;
}

function DisputeDialogBody({ order, role, onOpenChange }: { order: Order; role: OrderRole; onOpenChange: (v: boolean) => void }) {
  const t = useTranslations("orders.dispute");
  const toast = useToast();
  const errorText = useTrustError();
  const refresh = useRefreshOrder(order.orderId);
  const [topic, setTopic] = useState("");
  const [desc, setDesc] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [touched, setTouched] = useState(false);
  const descOk = desc.trim().length >= DESC_MIN;

  const send = useMutation({
    meta: { silent: true },
    mutationFn: async () => {
      // reason la chu de doc duoc cho admin; chi tiet nam trong description.
      const d = unwrap<Dispute>(await trustApi.createDispute({ orderId: order.orderId, reason: t(`topics.${topic}`), description: desc.trim() }));
      let evidenceFailed = false;
      if (file && d?.disputeId) {
        try { await trustApi.supplementEvidence(d.disputeId, file); } catch { evidenceFailed = true; }
      }
      return evidenceFailed;
    },
    onSuccess: async (evidenceFailed) => {
      toast.show({ tone: evidenceFailed ? "warning" : "success", message: t(evidenceFailed ? "openedNoFile" : "opened") });
      onOpenChange(false);
      await refresh();
    },
  });

  return (
    <Modal
      open
      size="lg"
      onOpenChange={(v) => !send.isPending && onOpenChange(v)}
      dismissible={!send.isPending}
      title={t("title")}
      description={t("help")}
      footer={
        <>
          <Button variant="secondary" disabled={send.isPending} onClick={() => onOpenChange(false)}>{t("back")}</Button>
          <Button loading={send.isPending} disabled={!topic} onClick={() => { setTouched(true); if (descOk) send.mutate(); }}>{t("submit")}</Button>
        </>
      }
    >
      <div className={styles.form}>
        <fieldset className={styles.fieldset}>
          <legend className={styles.fieldLabel}>{t("topic")}</legend>
          <div className={styles.choices}>
            {TOPICS[role].map((code) => (
              <label key={code} className={clsx(styles.choice, topic === code && styles.choiceOn)}>
                <input type="radio" name="dispute-topic" value={code} checked={topic === code} disabled={send.isPending} onChange={() => setTopic(code)} />
                <span>{t(`topics.${code}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Textarea
          label={t("desc")}
          rows={5}
          maxLength={DESC_MAX}
          value={desc}
          placeholder={t("descPlaceholder")}
          onChange={(e) => setDesc(e.target.value)}
          onBlur={() => setTouched(true)}
          hint={t("descCount", { p0: desc.trim().length, p1: DESC_MAX })}
          error={touched && !descOk ? t("descTooShort", { p0: DESC_MIN }) : undefined}
        />
        <div className={styles.fieldset}>
          <span className={styles.fieldLabel}>{t("file")}</span>
          <label className={styles.filePick}>
            <Paperclip size={16} aria-hidden="true" />
            <span>{file ? file.name : t("fileHint")}</span>
            <input
              type="file"
              className={styles.hiddenInput}
              disabled={send.isPending}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                e.target.value = "";
                if (f && f.size > FILE_MAX) { setFileError(t("fileTooBig")); setFile(null); return; }
                setFileError("");
                setFile(f);
              }}
            />
          </label>
          {fileError && <p className={styles.error} role="alert">{fileError}</p>}
        </div>
        <p className={styles.warn}>{t("note")}</p>
        {send.isError && <p className={styles.error} role="alert">{errorText(send.error)}</p>}
      </div>
    </Modal>
  );
}

function EvidenceRow({ ev }: { ev: DisputeEvidence }) {
  const t = useTranslations("orders.dispute");
  const locale = useLocale();
  const toast = useToast();
  const get = useMutation({
    meta: { silent: true },
    mutationFn: async () => {
      const blob = (await trustApi.downloadEvidence(ev.id)) as unknown as Blob;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = ev.originalName || "evidence";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    onError: () => toast.show({ tone: "danger", message: t("downloadFailed") }),
  });
  return (
    <li className={styles.fileRow}>
      <Paperclip size={14} aria-hidden="true" />
      <span className={styles.fileName}>{ev.originalName}</span>
      <span className={styles.muted}>{formatDateTime(ev.createdAt, locale)}</span>
      <Button size="sm" variant="ghost" leftIcon={<Download size={14} />} loading={get.isPending} onClick={() => get.mutate()} aria-label={t("download", { p0: ev.originalName })}>
        {t("downloadShort")}
      </Button>
    </li>
  );
}

/** Thong tin tranh chap cua don; gui them bang chung khi dang xu ly, nguoi mo duoc rut khi con OPEN. */
export function DisputeCard({ orderId, role, dispute: d, title }: { orderId: string; role: OrderRole; dispute: Dispute; title?: React.ReactNode }) {
  const t = useTranslations("orders.dispute");
  const locale = useLocale();
  const toast = useToast();
  const errorText = useTrustError();
  const refresh = useRefreshOrder(orderId);
  const evidence = useDisputeEvidence(d.disputeId);
  const input = useRef<HTMLInputElement>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const active = ACTIVE_DISPUTE.includes(d.status);
  const mine = d.openedByRole === role;

  const upload = useMutation({
    meta: { silent: true },
    mutationFn: (file: File) => trustApi.supplementEvidence(d.disputeId, file),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("fileAdded") });
      await evidence.refetch();
    },
    onError: (err) => toast.show({ tone: "danger", message: errorText(err) }),
  });
  const withdraw = useMutation({
    meta: { silent: true },
    mutationFn: () => trustApi.cancelDispute(d.disputeId, {}),
    onSuccess: async () => {
      setWithdrawing(false);
      toast.show({ tone: "success", message: t("withdrawn") });
      await refresh();
    },
  });

  return (
    <Card padding="lg" as="section" className={styles.card} aria-label={t("cardTitle")}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}><ShieldAlert size={18} aria-hidden="true" />{title ?? t("cardTitle")}</h2>
        <Badge tone={TONE[d.status] ?? "neutral"} size="sm">{t(`status.${d.status}`)}</Badge>
      </div>
      <p className={styles.muted}>
        {t(mine ? "byYou" : role === "CLIENT" ? "bySeller" : "byBuyer", { p0: formatDateTime(d.createdAt, locale) })}
      </p>
      <dl className={styles.summaryBox}>
        <div><dt>{t("topic")}</dt><dd>{d.reason}</dd></div>
        {d.resolvedAt && <div><dt>{t("closedAt")}</dt><dd>{formatDateTime(d.resolvedAt, locale)}</dd></div>}
      </dl>
      {d.description && d.description !== d.reason && <p className={styles.quote}>{d.description}</p>}
      {d.evidenceRequest && active && (
        <p className={styles.warn}>
          {t("evidenceRequest", { p0: d.evidenceRequest })}
          {d.evidenceDeadline ? ` ${t("evidenceDeadline", { p0: formatDateTime(d.evidenceDeadline, locale) })}` : ""}
        </p>
      )}
      {d.resolution && !active && <p className={styles.quote}>{t("resolution", { p0: d.resolution })}</p>}
      <p className={styles.muted}>{t(`explain.${d.status}`)}</p>

      <div className={styles.fieldset}>
        <span className={styles.fieldLabel}>{t("files")}</span>
        {evidence.data && evidence.data.length > 0 ? (
          <ul className={styles.fileList}>{evidence.data.map((ev) => <EvidenceRow key={ev.id} ev={ev} />)}</ul>
        ) : (
          <p className={styles.muted}>{evidence.isPending ? t("filesLoading") : t("noFiles")}</p>
        )}
      </div>

      {active && (
        <div className={styles.formActions}>
          {mine && d.status === "OPEN" && <Button variant="ghost" onClick={() => { withdraw.reset(); setWithdrawing(true); }}>{t("withdraw")}</Button>}
          <Button variant="secondary" leftIcon={<Upload size={16} />} loading={upload.isPending} onClick={() => input.current?.click()}>{t("addFile")}</Button>
          <input
            ref={input}
            type="file"
            className={styles.hiddenInput}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              if (f.size > FILE_MAX) { toast.show({ tone: "danger", message: t("fileTooBig") }); return; }
              upload.mutate(f);
            }}
          />
        </div>
      )}
      <ConfirmModal
        open={withdrawing}
        onOpenChange={(v) => !withdraw.isPending && !v && setWithdrawing(false)}
        title={t("withdrawTitle")}
        description={t("withdrawText")}
        confirmLabel={t("withdraw")}
        variant="danger"
        busy={withdraw.isPending}
        error={withdraw.isError ? errorText(withdraw.error) : undefined}
        onConfirm={() => withdraw.mutate()}
      />
    </Card>
  );
}
