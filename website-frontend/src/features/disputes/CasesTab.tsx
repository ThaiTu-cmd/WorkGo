"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { ChevronDown, Flag, ShieldAlert } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { SkeletonText } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDateTime } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { trustApi } from "@/marketplace/api/trustApi";
import { ACTIVE_DISPUTE, type Dispute } from "@/features/orders/api";
import { DisputeCard } from "@/features/orders/Dispute";
import { REPORT_TARGETS, type Report, type ReportTargetType, disputeKeys, useMyDisputes, useMyReports } from "./api";
import styles from "./Disputes.module.css";

const DISPUTE_TONE: Record<string, BadgeTone> = {
  OPEN: "warning", UNDER_REVIEW: "info", RESOLVED_CLIENT: "success", RESOLVED_PROVIDER: "success", RESOLVED: "success",
  REJECTED: "neutral", CANCELLED: "neutral", CLOSED: "neutral",
};
const REPORT_TONE: Record<string, BadgeTone> = { PENDING: "warning", REVIEWING: "info", RESOLVED: "success", REJECTED: "neutral" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function CasesTab({ orderId, providerId }: { orderId?: string; providerId: string | null }) {
  return (
    <div className={styles.stack}>
      <DisputeList orderId={orderId} providerId={providerId} />
      <ReportList />
    </div>
  );
}

function DisputeList({ orderId, providerId }: { orderId?: string; providerId: string | null }) {
  const t = useTranslations("disputes.cases");
  const td = useTranslations("orders.dispute");
  const locale = useLocale();
  const list = useMyDisputes();
  const [filter, setFilter] = useState<"open" | "closed">("open");
  const [open, setOpen] = useState<string | null>(null);
  const all = list.data ?? [];
  const forOrder = orderId ? all.find((d) => d.orderId === orderId) : undefined;
  const active = all.filter((d) => ACTIVE_DISPUTE.includes(d.status));
  const closed = all.filter((d) => !ACTIVE_DISPUTE.includes(d.status));
  const rows = filter === "open" ? active : closed;
  // Mo san su co cua don duoc dan toi (?orderId=) cho toi khi nguoi dung tu chon.
  const expanded = open ?? (forOrder && rows.includes(forOrder) ? forOrder.disputeId : null);

  return (
    <Card padding="lg" as="section" className={styles.section} aria-labelledby="cases-title">
      <div className={styles.sectionHead}>
        <div>
          <h2 id="cases-title" className={styles.sectionTitle}><ShieldAlert size={20} aria-hidden="true" />{t("title")}</h2>
          <p className={styles.muted}>{t("help")}</p>
        </div>
        <div className={styles.segment} role="group" aria-label={t("filter")}>
          {(["open", "closed"] as const).map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} className={clsx(styles.segBtn, filter === f && styles.segOn)} onClick={() => { setFilter(f); setOpen(null); }}>
              {t(f, { p0: (f === "open" ? active : closed).length })}
            </button>
          ))}
        </div>
      </div>

      {orderId && list.isSuccess && !forOrder && (
        <div className={styles.banner}>
          <span>{t("noCaseForOrder")}</span>
          <Button asChild size="sm" variant="secondary"><Link href={localizedPagePath(locale, "orders", { orderId })}>{t("openOrder")}</Link></Button>
        </div>
      )}

      {list.isPending ? (
        <SkeletonText lines={4} />
      ) : list.isError ? (
        <ApiErrorState error={list.error} onRetry={() => list.refetch()} retrying={list.isFetching} size="inline" />
      ) : rows.length === 0 ? (
        <EmptyState
          size="inline"
          icon={<ShieldAlert size={24} strokeWidth={1.75} />}
          title={t(filter === "open" ? "emptyOpen" : "emptyClosed")}
          description={t("emptyHelp")}
          action={<Button asChild variant="secondary"><Link href={localizedPagePath(locale, "orders")}>{t("goOrders")}</Link></Button>}
        />
      ) : (
        <ul className={styles.list}>
          {rows.map((d) => (
            <DisputeRow
              key={d.disputeId}
              dispute={d}
              role={providerId && providerId === d.providerId ? "PROVIDER" : "CLIENT"}
              expanded={expanded === d.disputeId}
              onToggle={() => setOpen(expanded === d.disputeId ? "" : d.disputeId)}
              statusLabel={td(`status.${d.status}`)}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}

function DisputeRow({ dispute: d, role, expanded, onToggle, statusLabel }: {
  dispute: Dispute; role: "CLIENT" | "PROVIDER"; expanded: boolean; onToggle: () => void; statusLabel: string;
}) {
  const t = useTranslations("disputes.cases");
  const locale = useLocale();
  const panel = `case-${d.disputeId}`;
  return (
    <li className={styles.item}>
      <button type="button" className={styles.rowBtn} aria-expanded={expanded} aria-controls={panel} onClick={onToggle}>
        <span className={styles.rowMain}>
          <strong className={styles.rowTitle}>{d.reason}</strong>
          <span className={styles.muted}>
            {t(role === "CLIENT" ? "asBuyer" : "asSeller")} · {formatDateTime(d.createdAt, locale)}
          </span>
        </span>
        <Badge tone={DISPUTE_TONE[d.status] ?? "neutral"} size="sm">{statusLabel}</Badge>
        <ChevronDown size={18} aria-hidden="true" className={clsx(styles.chev, expanded && styles.chevOpen)} />
      </button>
      {expanded && (
        <div id={panel} className={styles.rowPanel}>
          <DisputeCard
            orderId={d.orderId}
            role={role}
            dispute={d}
            title={<Link className={styles.link} href={localizedPagePath(locale, "orders", { orderId: d.orderId })}>{t("viewOrder")}</Link>}
          />
        </div>
      )}
    </li>
  );
}

function ReportList() {
  const t = useTranslations("disputes.reports");
  const locale = useLocale();
  const list = useMyReports();
  const [creating, setCreating] = useState(false);
  return (
    <Card padding="lg" as="section" className={styles.section} aria-labelledby="reports-title">
      <div className={styles.sectionHead}>
        <div>
          <h2 id="reports-title" className={styles.sectionTitle}><Flag size={20} aria-hidden="true" />{t("title")}</h2>
          <p className={styles.muted}>{t("help")}</p>
        </div>
        <Button variant="secondary" leftIcon={<Flag size={16} />} onClick={() => setCreating(true)}>{t("new")}</Button>
      </div>
      {list.isPending ? (
        <SkeletonText lines={3} />
      ) : list.isError ? (
        <ApiErrorState error={list.error} onRetry={() => list.refetch()} retrying={list.isFetching} size="inline" />
      ) : list.data.length === 0 ? (
        <p className={styles.muted}>{t("empty")}</p>
      ) : (
        <ul className={styles.list}>
          {list.data.map((r: Report) => (
            <li key={r.reportId} className={clsx(styles.item, styles.reportItem)}>
              <div className={styles.rowMain}>
                <strong className={styles.rowTitle}>{r.reason}</strong>
                <span className={styles.muted}>{t(`targets.${r.targetType}`)} · {formatDateTime(r.createdAt, locale)}</span>
                {r.description && r.description !== r.reason && <p className={styles.text}>{r.description}</p>}
                {r.resolutionNote && <p className={styles.note}>{t("resolution", { p0: r.resolutionNote })}</p>}
              </div>
              <Badge tone={REPORT_TONE[r.status] ?? "neutral"} size="sm">{t(`status.${r.status}`)}</Badge>
            </li>
          ))}
        </ul>
      )}
      {creating && <ReportDialog onClose={() => setCreating(false)} />}
    </Card>
  );
}

function ReportDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("disputes.reports");
  const toast = useToast();
  const qc = useQueryClient();
  const [target, setTarget] = useState<ReportTargetType>("USER");
  const [targetId, setTargetId] = useState("");
  const [reason, setReason] = useState("");
  const [desc, setDesc] = useState("");
  const [touched, setTouched] = useState(false);
  const idOk = UUID.test(targetId.trim());
  const reasonOk = reason.trim().length >= 5;
  const descOk = desc.trim().length >= 20;

  const send = useMutation({
    meta: { silent: true },
    mutationFn: () => trustApi.submitReport({ targetType: target, targetId: targetId.trim(), reason: reason.trim(), description: desc.trim() }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("sent") });
      await qc.invalidateQueries({ queryKey: disputeKeys.reports });
      onClose();
    },
  });
  const code = Number((send.error as { code?: unknown } | null)?.code);

  return (
    <Modal
      open
      onOpenChange={(v) => !v && !send.isPending && onClose()}
      dismissible={!send.isPending}
      title={t("dialogTitle")}
      description={t("dialogHelp")}
      footer={
        <>
          <Button variant="secondary" disabled={send.isPending} onClick={onClose}>{t("cancel")}</Button>
          <Button loading={send.isPending} onClick={() => { setTouched(true); if (idOk && reasonOk && descOk) send.mutate(); }}>{t("submit")}</Button>
        </>
      }
    >
      <div className={styles.form}>
        <Select
          label={t("target")}
          value={target}
          onChange={(e) => setTarget(e.target.value as ReportTargetType)}
          options={REPORT_TARGETS.map((v) => ({ value: v, label: t(`targets.${v}`) }))}
        />
        <Input
          label={t("targetId")}
          hint={t("targetIdHint")}
          value={targetId}
          onChange={(e) => setTargetId(e.target.value)}
          error={touched && !idOk ? t("targetIdBad") : undefined}
          spellCheck={false}
        />
        <Input
          label={t("reason")}
          maxLength={150}
          value={reason}
          placeholder={t("reasonPlaceholder")}
          onChange={(e) => setReason(e.target.value)}
          error={touched && !reasonOk ? t("reasonShort") : undefined}
        />
        <Textarea
          label={t("desc")}
          rows={4}
          maxLength={2000}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          hint={t("descCount", { p0: desc.trim().length, p1: 2000 })}
          error={touched && !descOk ? t("descShort", { p0: 20 }) : undefined}
        />
        {send.isError && (
          <p className={styles.error} role="alert">
            {[5009, 5010].includes(code) ? t(`errors.${code}`) : (send.error as Error)?.message || t("failed")}
          </p>
        )}
      </div>
    </Modal>
  );
}
