"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { decodeToken, jobApi, useAuthToken } from "../../shell/backend";
import type { CatalogFilterParams, PageKey } from "../../shell/MarketplaceShell";
import type { JobDetail } from "./types";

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

  if (!jobId) return <p>{t("missing")}</p>;
  if (!job || job.jobId !== jobId) return <main style={{ maxWidth: 850, margin: "40px auto", padding: 20 }}><p>{error || t("loading")}</p><button onClick={() => { setError(""); setRevision(v => v + 1); }}>{t("reload")}</button></main>;
  const owner = !!userId && job.clientId === userId;
  return <main style={{ maxWidth: 850, margin: "40px auto", padding: 20 }}>
    <button type="button" onClick={() => onNavigate("job-list")}>{t("back")}</button>
    <h1>{job.title}</h1>
    <p>{t("status")}: {job.status} · {job.executionType}</p>
    <p>{job.description}</p>
    <p>{t("budget")}: {Number(job.budgetMin).toLocaleString()}–{Number(job.budgetMax).toLocaleString()} VND</p>
    {job.deadlineAt && <p>{t("deadline")}: {new Date(job.deadlineAt).toLocaleString()}</p>}
    {job.attachments?.map(file => <p key={file.attachmentId ?? file.fileUrl}>{file.fileName}</p>)}
    {error && <p role="alert">{error}</p>}
    {owner ? <div style={{ display: "grid", gap: 12, marginTop: 20 }}>
      <button type="button" onClick={() => onNavigate("proposal-review", { jobId })}>{t("applications")}</button>
      {(job.status === "OPEN" || job.status === "PAUSED") && <>
        <button type="button" onClick={() => setEditing(v => !v)}>{t("edit")}</button>
        {editing && <div style={{ display: "grid", gap: 8 }}>
          <label>{t("title")}<input value={title} onChange={event => setTitle(event.target.value)} /></label>
          <label>{t("description")}<textarea value={description} onChange={event => setDescription(event.target.value)} /></label>
          <button type="button" disabled={busy || !title.trim() || !description.trim()} onClick={() => void mutate("edit")}>{t("save")}</button>
        </div>}
        <button type="button" disabled={busy} onClick={() => void mutate(job.status === "OPEN" ? "pause" : "open")}>{job.status === "OPEN" ? t("pause") : t("publish")}</button>
        <button type="button" disabled={busy} onClick={() => void mutate("close")}>{t("close")}</button>
        <button type="button" disabled={busy} onClick={() => void mutate("delete")}>{t("delete")}</button>
      </>}
    </div> : job.status === "OPEN" && <button type="button" onClick={() => onNavigate("submit-proposal", { jobId })}>{t("apply")}</button>}
  </main>;
}
