"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { adminApi } from "@/components/shell/backend";
import { ListState, Notice, PageHeader, Pagination, formatDate, errorMessage, useAdminList } from "./ui";
import styles from "./admin.module.css";

type InputRow = { orderId: string; reason: string; confirmedAt?: string };
type RevisionRow = { orderId: string; revisionRequestId: string; reason: string; status: string; responseDueAt?: string; deadlineAgreementDueAt?: string };
type PreviewRow = { id: string; orderId: string; version: number; status: string; roomStatus: string; lastError?: string; scheduledAt?: string };
type Queue = "input" | "revision" | "preview";

export default function AdminOrderSupport() {
  const t = useTranslations("adminOperations");
  const [queue, setQueue] = useState<Queue>("input");
  const input = useAdminList<InputRow>(page => adminApi.listInputSupport(page), "input");
  const revision = useAdminList<RevisionRow>(page => adminApi.listRevisionSupport(page), "revision");
  const preview = useAdminList<PreviewRow>(page => adminApi.listPreviewSupport(page), "preview");
  const [selected, setSelected] = useState<PreviewRow | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const list = queue === "input" ? input : queue === "revision" ? revision : preview;

  const close = async () => {
    if (!selected || !note.trim() || busy) return;
    setBusy(true);
    try {
      const detail = await adminApi.getPreviewSupport(selected.orderId, selected.id);
      const session = detail?.result?.session;
      if (session?.id !== selected.id || session?.orderId !== selected.orderId || session?.status !== "SUPPORT_REQUIRED") throw new Error(t("supportChanged"));
      await adminApi.closePreviewSupport(selected.orderId, selected.id, session.version, note.trim());
      setSelected(null);
      setNote("");
      setNotice({ tone: "success", text: t("supportClosed") });
      preview.reload();
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err, t) });
      preview.reload();
    } finally {
      setBusy(false);
    }
  };

  return <>
    <PageHeader title={t("orderSupport")} sub={t("orderSupportSub")}>
      <button type="button" className={styles.btn} onClick={() => list.reload()}>{t("reload")}</button>
    </PageHeader>
    {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
    <div className={styles.tabs} role="tablist">
      {(["input", "revision", "preview"] as const).map(value =>
        <button key={value} type="button" role="tab" aria-selected={queue === value}
          className={`${styles.tab} ${queue === value ? styles.tabActive : ""}`} onClick={() => setQueue(value)}>{t(`support${value}`)}</button>)}
    </div>
    <div className={styles.card}>
      <ListState loading={list.loading} error={list.error} empty={!list.items.length} onRetry={() => list.reload()} />
      {!list.loading && !list.error && list.items.length > 0 && <>
        <div className={styles.tableWrap}><table className={styles.table}><thead><tr>
          <th>{t("orderId")}</th><th>{t("reason")}</th><th>{t("status")}</th><th>{t("createdAt")}</th>{queue === "preview" && <th>{t("actions")}</th>}
        </tr></thead><tbody>
          {queue === "input" && input.items.map(row => <tr key={row.orderId}><td className={styles.mono}>{row.orderId}</td><td>{row.reason}</td><td>—</td><td>{formatDate(row.confirmedAt)}</td></tr>)}
          {queue === "revision" && revision.items.map(row => <tr key={row.revisionRequestId}><td className={styles.mono}>{row.orderId}</td><td>{row.reason}</td><td>{row.status}</td><td>{formatDate(row.responseDueAt ?? row.deadlineAgreementDueAt)}</td></tr>)}
          {queue === "preview" && preview.items.map(row => <tr key={row.id}><td className={styles.mono}>{row.orderId}</td><td>{row.lastError || row.roomStatus}</td><td>{row.status}</td><td>{formatDate(row.scheduledAt)}</td><td><button type="button" className={styles.btn} onClick={() => { setSelected(row); setNote(""); setNotice(null); }}>{t("supportClose")}</button></td></tr>)}
        </tbody></table></div>
        <Pagination page={list.page} totalPages={list.totalPages} totalElements={list.totalElements} onChange={list.setPage} />
      </>}
    </div>
    {selected && <div className={styles.card} style={{ padding: 16 }}>
      <h2>{t("supportClose")}: {selected.id}</h2>
      <p>{t("supportCloseHint")}</p>
      <label className={styles.field}>{t("reason")}
        <textarea required value={note} disabled={busy} onChange={event => setNote(event.target.value)} />
      </label>
      <div className={styles.actions}>
        <button type="button" className={styles.btn} disabled={busy} onClick={() => setSelected(null)}>{t("cancel")}</button>
        <button type="button" className={styles.btn} disabled={busy || !note.trim()} onClick={close}>{t("confirm")}</button>
      </div>
    </div>}
  </>;
}
