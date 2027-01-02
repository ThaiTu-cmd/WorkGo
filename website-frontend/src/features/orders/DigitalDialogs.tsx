"use client";

import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { FileUp, Link2, Paperclip, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { orderApi, orderErrorMessage } from "@/marketplace/api/orderApi";
import { type Order, formatBytes, unwrap, useAgreement, useDeliveries, useRefreshOrder } from "./api";
import styles from "./OrderFlow.module.css";

const DELIVERY_URL_RE = /^https?:\/\/[^\s/?#]\S*$/i;
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const FILE_TYPES = "image/jpeg,image/png,image/webp,application/pdf,application/zip,video/mp4,.zip";

type DialogProps = { order: Order; open: boolean; onOpenChange: (open: boolean) => void };

/** Nguoi ban giao bai: link URL hoac file (bat buoc 1 trong 2), loi nhan tuy chon. */
export function DeliverDialog({ order, open, onOpenChange }: DialogProps) {
  const t = useTranslations("orders.deliver");
  const toast = useToast();
  const refresh = useRefreshOrder(order.orderId);
  const [message, setMessage] = useState("");
  const [deliveryUrl, setDeliveryUrl] = useState("");
  const [files, setFiles] = useState<{ key: number; file: File }[]>([]);
  const [fileError, setFileError] = useState("");
  const [urlError, setUrlError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const nextKey = useRef(0);
  // File da tai len (gui lai sau loi khong tai lai lan nua)
  const uploaded = useRef(new WeakMap<File, string>());

  const normalizedUrl = deliveryUrl.trim();
  const hasUrl = normalizedUrl.length > 0;
  const hasFiles = files.length > 0;
  const canSubmit = hasUrl || hasFiles;

  const send = useMutation({
    meta: { silent: true },
    mutationFn: async () => {
      const url = normalizedUrl;
      if (url && !DELIVERY_URL_RE.test(url)) {
        throw new Error(t("invalidUrl"));
      }
      const attachments: Array<{ fileId?: string; fileUrl?: string }> = [];
      for (const { file } of files) {
        let fileId = uploaded.current.get(file);
        if (!fileId) {
          fileId = unwrap<{ storedFileId?: string }>(await orderApi.uploadFile(order.orderId, "DELIVERY", file))?.storedFileId;
          if (!fileId) throw new Error(t("uploadFailed"));
          uploaded.current.set(file, fileId);
        }
        attachments.push({ fileId });
      }
      if (url) attachments.push({ fileUrl: url });
      if (attachments.length === 0) throw new Error(t("needDelivery"));
      return orderApi.submitDelivery(order.orderId, { message: message.trim() || null, files: attachments });
    },
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("done") });
      onOpenChange(false);
      setMessage("");
      setDeliveryUrl("");
      setFiles([]);
      setFileError("");
      setUrlError("");
      await refresh();
    },
  });

  const pick = (list: FileList | null) => {
    const picked = [...(list ?? [])];
    const bad = picked.filter((f) => !f.size || f.size > MAX_FILE_BYTES);
    setFileError(bad.length ? t("tooBig", { p0: bad.map((f) => f.name).join(", ") }) : "");
    setFiles((prev) => [...prev, ...picked.filter((f) => f.size && f.size <= MAX_FILE_BYTES).map((file) => ({ key: ++nextKey.current, file }))]);
  };

  const close = (v: boolean) => {
    if (send.isPending) return;
    if (!v) setUrlError("");
    onOpenChange(v);
  };

  return (
    <Modal
      open={open}
      onOpenChange={close}
      dismissible={!send.isPending}
      title={t("title")}
      description={t("help")}
      footer={
        <>
          <Button variant="secondary" disabled={send.isPending} onClick={() => close(false)}>{t("cancel")}</Button>
          <Button loading={send.isPending} disabled={!canSubmit} onClick={() => {
            const url = deliveryUrl.trim();
            if (url && !DELIVERY_URL_RE.test(url)) { setUrlError(t("invalidUrl")); return; }
            setUrlError("");
            send.mutate();
          }}>{t("submit")}</Button>
        </>
      }
    >
      <div className={styles.form}>
        <div className={styles.fieldGroup}>
          <div className={styles.choiceHeader}>
            <span className={styles.fieldLabel}>{t("deliveryContent")}</span>
            <span className={styles.choiceHint}>{t("deliveryEither")}</span>
          </div>

          <Input
            label={t("linkLabel")}
            type="url"
            inputMode="url"
            maxLength={2048}
            value={deliveryUrl}
            placeholder={t("linkPlaceholder")}
            leftIcon={<Link2 size={16} />}
            disabled={send.isPending}
            error={urlError || undefined}
            hint={t("linkHint")}
            onChange={(e) => { setDeliveryUrl(e.target.value); if (urlError) setUrlError(""); }}
            onBlur={(e) => { const v = e.target.value.trim(); if (v && !DELIVERY_URL_RE.test(v)) setUrlError(t("invalidUrl")); }}
          />

          <div className={styles.orDivider} aria-hidden="true">
            <span>{t("or")}</span>
          </div>

          <div className={styles.fieldGroup}>
            <span className={styles.fieldLabel}>{t("files")}</span>
            {files.length > 0 && (
              <ul className={styles.fileList}>
                {files.map(({ key, file }) => (
                  <li key={key} className={styles.fileRow}>
                    <Paperclip size={14} aria-hidden="true" />
                    <span className={styles.fileName}>{file.name}</span>
                    <small className={styles.muted}>{formatBytes(file.size)}</small>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      aria-label={t("removeFile", { p0: file.name })}
                      disabled={send.isPending}
                      onClick={() => setFiles((prev) => prev.filter((x) => x.key !== key))}
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className={styles.drop} disabled={send.isPending} onClick={() => input.current?.click()}>
              <FileUp size={18} aria-hidden="true" />
              <span>{t("addFiles")}</span>
              <small>{t("fileHelp")}</small>
            </button>
            <input ref={input} type="file" accept={FILE_TYPES} multiple hidden onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
            {fileError && <p className={styles.error} role="alert">{fileError}</p>}
          </div>
        </div>

        <Textarea label={t("message")} rows={4} maxLength={5000} value={message} placeholder={t("messagePlaceholder")} onChange={(e) => setMessage(e.target.value)} hint={t("messageOptional")} />
        {send.isError && <p className={styles.error} role="alert">{send.error instanceof Error && !("code" in send.error) ? send.error.message : orderErrorMessage(send.error)}</p>}
      </div>
    </Modal>
  );
}

/** Khach yeu cau sua ban giao moi nhat: chon tieu chi trong thoa thuan + ly do. */
export function RevisionDialog({ order, open, onOpenChange }: DialogProps) {
  const t = useTranslations("orders.revision");
  const toast = useToast();
  const refresh = useRefreshOrder(order.orderId);
  const agreement = useAgreement(order.orderId);
  const deliveries = useDeliveries(order.orderId, open);
  const [criterion, setCriterion] = useState("");
  const [reason, setReason] = useState("");
  const latest = deliveries.data?.[0];
  const a = agreement.data;

  const send = useMutation({
    meta: { silent: true },
    mutationFn: () => orderApi.requestRevision(order.orderId, {
      reason: reason.trim(),
      deliveryVersion: latest?.versionNo,
      agreementVersion: a?.versionNo,
      criterionRefs: [criterion],
      scopeChange: false,
    }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("done") });
      onOpenChange(false);
      setReason("");
      setCriterion("");
      await refresh();
    },
  });

  const options = [
    ...(a?.scope ? [{ value: "scope", label: t("criterionScope", { p0: a.scope.split("\n")[0] }) }] : []),
    ...(a?.acceptanceCriteria ? [{ value: "acceptanceCriteria", label: t("criterionAcceptance", { p0: a.acceptanceCriteria.split("\n")[0] }) }] : []),
  ];

  return (
    <Modal
      open={open}
      onOpenChange={(v) => !send.isPending && onOpenChange(v)}
      dismissible={!send.isPending}
      title={t("title")}
      description={t("help")}
      footer={
        <>
          <Button variant="secondary" disabled={send.isPending} onClick={() => onOpenChange(false)}>{t("cancel")}</Button>
          <Button loading={send.isPending} disabled={!latest || !a || !criterion || !reason.trim()} onClick={() => send.mutate()}>{t("submit")}</Button>
        </>
      }
    >
      <div className={styles.form}>
        {latest && <p className={styles.muted}>{t("aboutVersion", { p0: latest.versionNo })}</p>}
        <Select
          label={t("criterion")}
          placeholder={t("criterionPlaceholder")}
          options={options}
          value={criterion}
          onChange={(e) => setCriterion(e.target.value)}
        />
        <Textarea label={t("reason")} rows={5} maxLength={10000} value={reason} placeholder={t("reasonPlaceholder")} onChange={(e) => setReason(e.target.value)} />
        <p className={styles.muted}>{t("scopeNote")}</p>
        {(agreement.isError || deliveries.isError) && <p className={styles.error} role="alert">{t("loadFailed")}</p>}
        {send.isError && <p className={styles.error} role="alert">{orderErrorMessage(send.error)}</p>}
      </div>
    </Modal>
  );
}
