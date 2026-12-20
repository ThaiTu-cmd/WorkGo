"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import RequireAuth from "@/components/layout/RequireAuth";
import { Badge, Button, EmptyState, Input, Modal, Select, Skeleton, useToast } from "@/components/ui";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { apiErrorMessage, classifyApiError } from "@/lib/api/errors";
import { formatDate } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { getSessionGeneration } from "@/marketplace/api/axiosClient";
import { verificationApi } from "@/marketplace/api/verificationApi";
import { type Page, result } from "./api";
import { Pagination, SubmitError } from "./shared";
import {
  type FailedUpload, type Verification, type Document, documentTypes, documentsKey, downloadFile, mimeTypes,
  uploadFiles, validFiles, verificationKey,
} from "./verificationModel";
import styles from "./Settings.module.css";

export default function VerificationPage() {
  return <RequireAuth><Applications /></RequireAuth>;
}

function Applications() {
  const t = useTranslations("accountSettings");
  const locale = useLocale();
  const [page, setPage] = useState(0);
  const [failed, setFailed] = useState<{ id: string; files: FailedUpload[] } | null>(null);
  const query = useQuery({
    queryKey: [...verificationKey, page],
    queryFn: async () => result<Page<Verification>>(await verificationApi.getMy(page, 5)),
    staleTime: 0,
  });
  if (query.isPending) return <Skeleton height={260} />;
  if (query.isError) {
    if (classifyApiError(query.error).code === 1024) {
      return <EmptyState title={t("verify")} description={t("needsProvider")}
        action={<Button asChild variant="dark"><Link href={localizedPagePath(locale, "provider-onboarding")}>{t("createProvider")}</Link></Button>} />;
    }
    return <ApiErrorState error={query.error} onRetry={() => query.refetch()} retrying={query.isFetching} />;
  }

  const pending = query.data.data.find(v => v.verificationStatus === "PENDING");
  const activeStatus = pending?.verificationStatus ?? query.data.data[0]?.verificationStatus ?? "unverified";
  const history = page === 0 ? query.data.data.filter(v => v !== pending) : query.data.data;
  return (
    <div className={styles.stack}>
      {page === 0 && (
        <>
          <div className={styles.row}>
            <h2>{t("verify")}</h2>
            <Badge tone={pending ? "warning" : "neutral"}>{t(activeStatus)}</Badge>
          </div>
          {pending ? (
            <Application key={pending.providerVerificationId} item={pending}
              failed={failed?.id === pending.providerVerificationId ? failed.files : []}
              setFailed={files => setFailed({ id: pending.providerVerificationId, files })} />
          ) : <NewApplication onSubmitted={(id, files) => setFailed({ id, files })} />}
        </>
      )}
      {!!history.length && <h2>{t("history")}</h2>}
      {history.map(v => <Application item={v} key={v.providerVerificationId}
        failed={failed?.id === v.providerVerificationId ? failed.files : []}
        setFailed={files => setFailed({ id: v.providerVerificationId, files })} />)}
      <Pagination page={page} total={query.data.totalPages} onChange={setPage} />
    </div>
  );
}

function useRefreshVerifications() {
  const qc = useQueryClient();
  return () => {
    window.dispatchEvent(new Event("workgo-verification-changed"));
    return qc.invalidateQueries({ queryKey: verificationKey });
  };
}

function NewApplication({ onSubmitted }: { onSubmitted: (id: string, failed: FailedUpload[]) => void }) {
  const t = useTranslations("accountSettings");
  const toast = useToast();
  const refresh = useRefreshVerifications();
  const [error, setError] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const submit = useMutation({
    meta: { silent: true },
    mutationFn: async ({ type, number }: { type: keyof typeof documentTypes; number: string }) => {
      const generation = getSessionGeneration();
      const created = result<Verification>(await verificationApi.submit({
        verificationType: documentTypes[type], documentType: `${type}: ${number}`,
      }));
      const id = created.providerVerificationId;
      return { id, failed: await uploadFiles(id, files, generation) };
    },
    onSuccess: async ({ id, failed }) => {
      onSubmitted(id, failed);
      toast.show({ tone: failed.length ? "warning" : "success", message: t(failed.length ? "uploadFailed" : "submitted") });
      await refresh();
    },
  });

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const number = String(form.get("number")).trim();
    if (number.length < 8 || number.length > 20) return setError(t("invalidNumber"));
    if (!validFiles(files)) return setError(t("invalidFiles"));
    setError("");
    submit.mutate({ type: form.get("type") as keyof typeof documentTypes, number });
  }

  return (
    <form onSubmit={send}>
      <fieldset className={styles.stack} disabled={submit.isPending}>
        <div className={styles.fields}>
          <Select label={t("documentType")} name="type" options={Object.keys(documentTypes).map(value => ({ value, label: t(value) }))} />
          <Input label={t("documentNumber")} name="number" required autoComplete="off" maxLength={20} />
        </div>
        <label className={styles.drop}>
          {t("chooseFiles")}<small>{t("limits")}</small>
          <input type="file" multiple accept={mimeTypes.join(",")} onChange={e => {
            const selection = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (!selection.length) return;
            setError(validFiles(selection) ? "" : t("invalidFiles"));
            setFiles(validFiles(selection) ? selection : []);
          }} />
        </label>
        {!!files.length && <p className={styles.muted}>{files.map(file => file.name).join(" · ")}</p>}
        {error ? <p role="alert" className={styles.error}>{error}</p> : <SubmitError error={submit.error} />}
        <div><Button variant="dark" type="submit" loading={submit.isPending}>{t("submit")}</Button></div>
      </fieldset>
    </form>
  );
}

type ApplicationProps = { item: Verification; failed?: FailedUpload[]; setFailed?: (files: FailedUpload[]) => void };

function Application({ item, failed = [], setFailed }: ApplicationProps) {
  const t = useTranslations("accountSettings");
  const apiErrors = useTranslations("apiErrors");
  const locale = useLocale();
  const toast = useToast();
  const refresh = useRefreshVerifications();
  const id = item.providerVerificationId;
  const pending = item.verificationStatus === "PENDING";
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const documents = useQuery({
    queryKey: documentsKey(id),
    queryFn: async () => result<Document[]>(await verificationApi.listDocuments(id)),
    staleTime: 0,
  });
  const download = useMutation({ mutationFn: (doc: Document) => downloadFile(id, doc) });
  const upload = useMutation({
    mutationFn: (files: File[]) => uploadFiles(id, files, getSessionGeneration()),
    onSuccess: async (retry, attempted) => {
      setFailed?.([...failed.filter(entry => !attempted.includes(entry.file)), ...retry]);
      if (!retry.length) toast.show({ tone: "success", message: t("uploaded") });
      await documents.refetch();
    },
  });
  const withdraw = useMutation({
    mutationFn: () => verificationApi.remove(id),
    meta: { silent: true },
    onSuccess: async () => {
      setConfirm(false);
      setFailed?.([]);
      toast.show({ tone: "info", message: t("withdrawn") });
      await refresh();
    },
  });
  const busy = upload.isPending || withdraw.isPending;
  function send(files: File[]) {
    if (!validFiles(files, documents.data?.length)) return setError(t("invalidFiles"));
    setError("");
    upload.mutate(files);
  }
  const shortType = item.documentType?.split(":")[0];
  const label = Object.hasOwn(documentTypes, shortType) ? t(shortType) : t("verify");
  return (
    <section className={styles.stack}>
      <div className={styles.row}>
        <h3>{label} · {formatDate(item.submittedAt, locale)}</h3>
        {!pending && <Badge>{t(item.verificationStatus)}</Badge>}
      </div>
      {documents.isPending ? <Skeleton height={48} /> : documents.isError ? (
        <ApiErrorState size="inline" error={documents.error} onRetry={() => documents.refetch()} retrying={documents.isFetching} />
      ) : (
        <div>
          {documents.data.map(doc => (
            <div key={doc.verificationDocumentId} className={styles.file}>
              <span>{doc.originalName}</span>
              <Button variant="ghost" size="sm" aria-label={`${t("download")} ${doc.originalName}`}
                disabled={download.isPending} onClick={() => download.mutate(doc)}><Download size={18} /></Button>
            </div>
          ))}
          {!documents.data.length && !failed.length && <p className={styles.muted}>{t("noFiles")}</p>}
          {failed.map((entry, index) => (
            <div key={`${entry.file.name}-${entry.file.size}-${index}`} className={styles.file}>
              <span className={styles.error}>
                {entry.file.name} · {entry.error ? apiErrorMessage(entry.error, key => apiErrors(key)) : t("uploadFailed")}
              </span>
              <Button variant="secondary" size="sm" disabled={busy} onClick={() => send([entry.file])}>{t("retry")}</Button>
              <button className={styles.link} disabled={busy} onClick={() => setFailed?.(failed.filter((_, i) => i !== index))}>{t("remove")}</button>
            </div>
          ))}
          {pending && documents.data.length < 5 && (
            <label className={styles.upload}>
              {t("addFiles")}
              <input type="file" disabled={busy} multiple accept={mimeTypes.join(",")} onChange={event => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = "";
                if (files.length) send(files);
              }} />
            </label>
          )}
        </div>
      )}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {pending && <div>
        <Button variant="secondary" disabled={busy} onClick={() => { withdraw.reset(); setConfirm(true); }}>{t("withdraw")}</Button>
        <Modal open={confirm} onOpenChange={setConfirm} dismissible={!withdraw.isPending} size="sm"
          title={t("confirmWithdraw")} description={t("withdrawHint")} footer={<>
            <Button variant="secondary" disabled={withdraw.isPending} onClick={() => setConfirm(false)}>{t("cancel")}</Button>
            <Button variant="danger" loading={withdraw.isPending} onClick={() => withdraw.mutate()}>{t("withdraw")}</Button>
          </>}>
          <SubmitError error={withdraw.error} />
        </Modal>
      </div>}
    </section>
  );
}
