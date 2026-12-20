"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { adminApi, useAuthToken } from "@/components/shell/backend";
import { canMutateAdminSection, isReadOnlyOversight } from "./adminPolicy";
import OrderContextCard from "./OrderContextCard";
import { submitSupportAction, supportActions } from "./orderSupportContract";
import {
  AdminTable,
  ConfirmDialog,
  Drawer,
  IdBadge,
  Notice,
  PageHeader,
  ReadOnlyBanner,
  StatusBadge,
  cx,
  errorMessage,
  formatDate,
  useAdminList,
} from "./ui";
import styles from "./admin.module.css";

const queues = ["input", "revision", "preview", "onsite"] as const;
type Queue = typeof queues[number];
type Row = {
  orderId: string; orderStatus?: string; reason?: string; confirmedAt?: string; orderVersion?: number;
  revisionRequestId?: string; expectedVersion?: number; responseDueAt?: string; deadlineAgreementDueAt?: string;
  id?: string; version?: number; roomStatus?: string; lastError?: string; scheduledAt?: string;
  incidentId?: string; incidentType?: string; allegationSummary?: string; disputeId?: string; incidentReportedAt?: string; status?: string;
  effectiveScheduledStart?: string; originalScheduledStart?: string; contactAttempts?: number; lastContactAt?: string;
};
const loaders = {
  input: adminApi.listInputSupport, revision: adminApi.listRevisionSupport, preview: adminApi.listPreviewSupport,
  onsite: (page: number) => adminApi.listOnsiteIncidents({ page }),
};

export default function AdminOrderSupport() {
  const token = useAuthToken();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab") ?? "";
  const initialQueue: Queue = (queues as readonly string[]).includes(rawTab) ? (rawTab as Queue) : "input";
  return <AdminOrderSupportContent key={`${token ?? "guest"}|${initialQueue}`} token={token} initialQueue={initialQueue} />;
}

function AdminOrderSupportContent({ token, initialQueue }: { token: string | null; initialQueue: Queue }) {
  const t = useTranslations("adminOperations");
  const [queue, setQueue] = useState<Queue>(initialQueue);
  return <section className={styles.stack}>
    <PageHeader title={t("orderSupport")} sub={t("orderSupportSub")} />
    {isReadOnlyOversight(token, "order-support") && <ReadOnlyBanner />}
    <div className={styles.tabs}>{queues.map(value => <button key={value} type="button" aria-pressed={queue === value}
      className={cx(styles.tab, queue === value && styles.tabActive)} onClick={() => setQueue(value)}>{t(`support${value}`)}</button>)}</div>
    <SupportQueue key={`${token}:${queue}`} queue={queue} canMutate={canMutateAdminSection(token, "order-support")} />
  </section>;
}

function SupportQueue({ queue, canMutate }: { queue: Queue; canMutate: boolean }) {
  const t = useTranslations("adminOperations");
  const locale = useLocale();
  const list = useAdminList<Row>(loaders[queue], queue);
  const [selected, setSelected] = useState<Row | null>(null);
  const [action, setAction] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const resetSelection = () => { setSelected(null); setAction(""); setNote(""); };
  const reload = () => { resetSelection(); list.reload(); };
  const actions = queue === "input" || queue === "revision" ? supportActions[queue] : queue === "preview" ? ["CLOSE"] : [];
  const submit = async () => {
    if (!canMutate || !selected || !actions.includes(action) || !note.trim() || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      if (queue === "preview") {
        if (!selected.id) throw new Error(t("supportChanged"));
        const detail = await adminApi.getPreviewSupport(selected.orderId, selected.id);
        const session = detail?.result?.session;
        if (session?.id !== selected.id || session.orderId !== selected.orderId || session.status !== "SUPPORT_REQUIRED"
          || !Number.isSafeInteger(selected.version) || session.version !== selected.version) throw new Error(t("supportChanged"));
        await adminApi.closePreviewSupport(selected.orderId, selected.id, selected.version, note.trim());
      } else {
        await submitSupportAction(adminApi, queue, selected, action, note);
      }
      setNotice({ tone: "success", text: t("supportActionDone") });
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err, t) });
    } finally {
      lock.current = false;
      setBusy(false);
      reload();
    }
  };

  return <>
    <button type="button" className={styles.btn} disabled={busy} onClick={reload}>{t("reload")}</button>
    {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
    <AdminTable list={{ ...list, setPage: page => { resetSelection(); list.setPage(page); } }}
      headers={[t("orderId"), t("reason"), t("status"), t("createdAt"), t("actions")]}>
      {list.items.map(row => <tr key={row.incidentId ?? row.revisionRequestId ?? row.id ?? row.orderId}>
        <td><IdBadge id={row.orderId} /></td><td>{row.reason || row.lastError || row.roomStatus || [row.incidentType, row.allegationSummary].filter(Boolean).join(" · ")}</td>
        <td><StatusBadge status={row.status ?? row.orderStatus} /></td><td>{formatDate(row.confirmedAt ?? row.responseDueAt ?? row.deadlineAgreementDueAt ?? row.scheduledAt ?? row.incidentReportedAt, locale)}</td>
        <td><div className={styles.actions}><button type="button" className={styles.btn} disabled={busy} onClick={() => { setSelected(row); setNotice(null); }}>{t("view")}</button>
          {queue === "onsite" && row.disputeId && <Link className={styles.btn} href={`/${locale}/admin/disputes?id=${encodeURIComponent(row.disputeId)}`}>{t("openDispute")}</Link>}
        </div></td>
      </tr>)}
    </AdminTable>
    {selected && (
      <Drawer
        open
        size="lg"
        title={t(`support${queue}`)}
        sub={<IdBadge id={selected.orderId} />}
        dismissible={!action && !busy}
        onClose={() => { if (!action && !busy) resetSelection(); }}
        footer={
          <>
            {canMutate && actions.map(value => (
              <button
                key={value}
                type="button"
                className={cx(styles.btn, value === "CANCEL_PRE_WORK" ? styles.btnDanger : styles.btnPrimary)}
                disabled={busy || (value === "CANCEL_PRE_WORK" && selected.orderStatus !== "CONFIRMED")}
                onClick={() => { setAction(value); setNote(""); }}
              >
                {t(`supportAction_${value}`)}
              </button>
            ))}
            <button type="button" className={styles.btn} onClick={resetSelection}>{t("close")}</button>
          </>
        }
      >
        <div className={styles.stack}>
          {queue === "onsite" && <section className={styles.sectionCard}>
            <h3 className={styles.sectionHeading}>{selected.incidentType || t("supportonsite")}</h3>
            <p className={styles.detailValue}>{selected.allegationSummary}</p>
            <div className={styles.detailGrid}>
              <div className={styles.detailItem}>
                <span className={styles.detailLabel}>{t("onsiteScheduled")}</span>
                <span className={styles.detailValue}>{formatDate(selected.effectiveScheduledStart ?? selected.originalScheduledStart, locale)}</span>
              </div>
              <div className={styles.detailItem}>
                <span className={styles.detailLabel}>{t("onsiteContacts")}</span>
                <span className={styles.detailValue}>{selected.contactAttempts ?? 0}</span>
              </div>
              <div className={styles.detailItem}>
                <span className={styles.detailLabel}>{t("onsiteLastContact")}</span>
                <span className={styles.detailValue}>{formatDate(selected.lastContactAt, locale)}</span>
              </div>
            </div>
            {(!selected.incidentType || selected.incidentType.includes("NO_SHOW")) && <p className={styles.cellSub}>{t("onsiteNoShowPolicy")}</p>}
          </section>}
          <OrderContextCard key={selected.orderId} orderId={selected.orderId} />
        </div>
      </Drawer>
    )}
    {selected && canMutate && action && <ConfirmDialog title={t(`supportAction_${action}`)}
      body={<label className={styles.field}>{selected.orderId} · {t("reason")}<textarea required maxLength={queue === "preview" ? 2000 : 1000}
        value={note} disabled={busy} onChange={event => setNote(event.target.value)} /></label>}
      confirmLabel={t("confirm")} danger={action === "CANCEL_PRE_WORK"} busy={busy} disabled={!note.trim()}
      onConfirm={() => void submit()} onCancel={() => { if (!busy) setAction(""); }} />}
  </>;
}
