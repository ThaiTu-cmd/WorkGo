"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { decodeToken, jobApi, useAuthToken } from "../../shell/backend";
import type { CatalogFilterParams, PageKey } from "../../shell/MarketplaceShell";
import type { JobDetail } from "./types";
import styles from "./JobDetailPage.module.css";

export default function JobDetailPage({ jobId, onNavigate }: {
  jobId: string; onNavigate: (page: PageKey, params?: CatalogFilterParams) => void;
}) {
  const t = useTranslations("jobLifecycle");
  const token = useAuthToken();
  const userId = decodeToken(token)?.userId;
  const [job, setJob] = useState<JobDetail | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    jobApi.getJob(jobId).then(response => {
      if (!active) return;
      if (response?.result?.jobId !== jobId) throw new Error(t("invalidReceipt"));
      setJob(response.result);
      setTitle(response.result.title);
      setDescription(response.result.description);
    }).catch(err => { if (active) setError(err?.message || t("loadFailed")); });
    return () => { active = false; };
  }, [jobId, revision, t]);

  const mutate = async (action: "edit" | "pause" | "open" | "close" | "delete") => {
    if (!job || busy || job.clientId !== userId) return;
    if ((action === "close" || action === "delete") && !window.confirm(t("confirmEnd"))) return;
    setBusy(true); setError("");
    try {
      if (action === "delete") await jobApi.deleteJob(jobId);
      else {
        const body = action === "edit" ? { title: title.trim(), description: description.trim() }
          : { status: action === "pause" ? "PAUSED" : action === "open" ? "OPEN" : "CLOSED" };
        const result = await jobApi.updateJob(jobId, body);
        if (result?.result?.jobId !== jobId) throw new Error(t("invalidReceipt"));
      }
      if (action === "delete") onNavigate("job-list");
      else { setEditing(false); setRevision(v => v + 1); }
    } catch (err) {
      const status = (err as { status?: number })?.status;
      setError(status === 409 ? t("conflict") : (err as Error)?.message || t("actionFailed"));
      setRevision(v => v + 1);
    } finally { setBusy(false); }
  };

  if (!jobId) return <main className={styles.wrap}><p className={styles.state}>{t("missing")}</p></main>;
  if (!job || job.jobId !== jobId) return <main className={styles.wrap}>
    <div className={styles.card}>
      <p className={error ? styles.error : styles.state}>{error || t("loading")}</p>
      <button type="button" className={styles.ghost} onClick={() => { setError(""); setRevision(v => v + 1); }}>{t("reload")}</button>
    </div>
  </main>;
  const owner = !!userId && job.clientId === userId;
  return <main className={styles.wrap}>
    <div className={styles.card}>
      <button type="button" className={styles.back} onClick={() => onNavigate("job-list")}>{t("back")}</button>
      <h1 className={styles.title}>{job.title}</h1>
      <p className={styles.meta}>{t("status")}: <span className={styles.status} data-status={job.status}>{job.status}</span> · {job.executionType}</p>
      <p className={styles.description}>{job.description}</p>
      <p className={styles.budget}>{t("budget")}: {Number(job.budgetMin).toLocaleString()}–{Number(job.budgetMax).toLocaleString()} VND</p>
      {job.deadlineAt && <p className={styles.deadline}>{t("deadline")}: {new Date(job.deadlineAt).toLocaleString()}</p>}
      {job.attachments?.map(file => <p className={styles.attachment} key={file.attachmentId ?? file.fileUrl}>{file.fileName}</p>)}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {owner ? <div className={styles.actions}>
        <button type="button" className={styles.primary} onClick={() => onNavigate("proposal-review", { jobId })}>{t("applications")}</button>
        {(job.status === "OPEN" || job.status === "PAUSED") && <>
          <button type="button" className={styles.ghost} onClick={() => setEditing(v => !v)}>{t("edit")}</button>
          {editing && <div className={styles.form}>
            <label className={styles.field}>{t("title")}<input value={title} onChange={event => setTitle(event.target.value)} /></label>
            <label className={styles.field}>{t("description")}<textarea value={description} onChange={event => setDescription(event.target.value)} /></label>
            <button type="button" className={styles.primary} disabled={busy || !title.trim() || !description.trim()} onClick={() => void mutate("edit")}>{t("save")}</button>
          </div>}
          <button type="button" className={styles.ghost} disabled={busy} onClick={() => void mutate(job.status === "OPEN" ? "pause" : "open")}>{job.status === "OPEN" ? t("pause") : t("publish")}</button>
          <button type="button" className={styles.ghost} disabled={busy} onClick={() => void mutate("close")}>{t("close")}</button>
          <button type="button" className={styles.danger} disabled={busy} onClick={() => void mutate("delete")}>{t("delete")}</button>
        </>}
      </div> : job.status === "OPEN" && <div className={styles.actions}>
        <button type="button" className={styles.primary} onClick={() => onNavigate("submit-proposal", { jobId })}>{t("apply")}</button>
      </div>}
    </div>
  </main>;
}
