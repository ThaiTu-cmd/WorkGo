"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { EmptyState, LoadingState } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDate, formatDateTime, formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { paymentApi } from "@/marketplace/api/paymentApi";
import { refreshFunds, result, useFinanceId } from "./api";
import { maskedBank, simulated, statusGroup, type Fee, type Payout, type TopUp } from "./model";
import styles from "./Finance.module.css";

const types = ["deposit", "payout", "fee"] as const;
const groups = ["success", "pending", "failed", "cancelled", "unknown"];
type Entry = {
  kind: typeof types[number];
  id: string;
  reference: string;
  details: string;
  row: TopUp | Fee | Payout;
};

export default function History({ payouts }: { payouts?: Payout[] }) {
  const t = useTranslations("finance");
  const p = useTranslations("payout");
  const locale = useLocale();
  const id = useFinanceId();
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<Entry>();
  const history = useQuery({
    queryKey: ["finance", id, "history", "all"],
    queryFn: async () => {
      const [deposits, withdrawals, fees] = await Promise.all([
        paymentApi.getTopUps(), paymentApi.getPayouts(), paymentApi.getFees(),
      ]);
      return { deposits: result<TopUp[]>(deposits), withdrawals: result<Payout[]>(withdrawals), fees: result<Fee[]>(fees) };
    },
    enabled: !payouts,
    staleTime: 0,
    meta: { silent: true },
  });
  if (!payouts && history.isPending) return <LoadingState size="inline" />;
  if (!payouts && history.isError) return <ApiErrorState error={history.error} onRetry={history.refetch} retrying={history.isFetching} />;
  const data = payouts ? undefined : history.data;
  const entries: Entry[] = [
    ...(data?.deposits ?? []).map(row => ({
      kind: "deposit" as const, id: row.topUpId, reference: row.topUpCode, details: row.gateway === "MOMO" ? "MoMo" : row.gateway, row,
    })),
    ...(payouts ?? data?.withdrawals ?? []).map(row => ({
      kind: "payout" as const, id: row.payoutId, reference: row.payoutCode, details: maskedBank(row), row,
    })),
    ...(data?.fees ?? []).map(row => ({
      kind: "fee" as const, id: row.feeAssessmentId, reference: row.feeAssessmentId,
      details: t("order", { id: row.orderId.slice(0, 8) }), row,
    })),
  ];
  const visible = entries.filter(entry => (!type || type === entry.kind) && (!status || statusGroup(entry.row.status) === status))
    .sort((a, b) => Date.parse(b.row.createdAt) - Date.parse(a.row.createdAt));
  const time = new Intl.DateTimeFormat(locale, { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" });
  const label = (entry: Entry) => entry.kind === "payout" ? p("status." + entry.row.status) : t("statuses." + entry.row.status);
  return (
    <section className={styles.activity}>
      <div className={styles.between}>
        <h2 className={styles.heading}>{payouts ? p("historyTitle") : t("history")}</h2>
        {!payouts && <div className={styles.filters}>
          <Select aria-label={t("filterType")} placeholder={t("allTypes")} value={type}
            options={types.map(value => ({ value, label: t(value) }))} onChange={event => setType(event.target.value)} />
          <Select aria-label={t("filterStatus")} placeholder={t("allStatuses")} value={status}
            options={groups.map(value => ({ value, label: t("group." + value) }))} onChange={event => setStatus(event.target.value)} />
        </div>}
      </div>
      <Card padding="none">
        <div className={`${styles.tx} ${styles.head}`} aria-hidden="true">
          {["time", "transaction", "details", "status", "amount"].map(key => <span key={key}>{t(key)}</span>)}
        </div>
        {visible.map(entry => {
          const { kind, row } = entry;
          const group = statusGroup(row.status);
          const inactive = ["failed", "cancelled", "unknown"].includes(group) || ("topUpId" in row && simulated(row));
          const sign = inactive ? "" : kind === "deposit" ? "+" : "−";
          return (
            <button type="button" key={entry.id} className={styles.tx} onClick={() => setSelected(entry)}>
              <span className={styles.date}>{formatDate(row.createdAt, locale)}
                {Number.isFinite(Date.parse(row.createdAt)) && <span>{time.format(Date.parse(row.createdAt))}</span>}
              </span>
              <b>{t(kind)}</b><span className={styles.description}>{entry.details}</span>
              <span className={styles.state} data-group={group}>{label(entry)}</span>
              <strong className={inactive ? styles.inactive : undefined}>{sign}{formatVnd(row.amount, locale)}</strong>
            </button>
          );
        })}
        {!visible.length && <EmptyState size="inline" title={entries.length ? t("noMatches") : payouts ? p("historyEmpty") : t("noHistory")}
          action={entries.length > 0 && (
            <Button variant="secondary" onClick={() => { setType(""); setStatus(""); }}>{t("clear")}</Button>
          )} />}
      </Card>
      {selected && <Details entry={selected} label={label} onClose={() => setSelected(undefined)} />}
    </section>
  );
}

function Details({ entry, label, onClose }: { entry: Entry; label: (value: Entry) => string; onClose: () => void }) {
  const t = useTranslations("finance");
  const p = useTranslations("payout");
  const h = useTranslations("walletHistory");
  const locale = useLocale();
  const id = useFinanceId();
  const toast = useToast();
  const client = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const receipt = useQuery({
    queryKey: ["finance", id, "history", "payout", entry.id],
    enabled: entry.kind === "payout",
    staleTime: 0,
    meta: { silent: true },
    queryFn: async () => {
      const row = result<Payout>(await paymentApi.getPayout(entry.id));
      if (row.payoutId !== entry.id) throw new Error();
      return row;
    },
  });
  const cancel = useMutation({
    meta: { silent: true },
    retry: false,
    mutationFn: async () => {
      if (receipt.data?.status !== "REQUESTED") throw new Error();
      const row = result<Payout>(await paymentApi.cancelPayout(entry.id));
      if (row.payoutId !== entry.id || row.status !== "CANCELLED") throw new Error();
    },
    onSuccess: () => { toast.show({ tone: "success", message: p("cancelled") }); onClose(); },
    onSettled: () => refreshFunds(client, id),
  });
  const row = receipt.data ?? entry.row;
  const canCancel = receipt.data?.status === "REQUESTED" && !receipt.isFetching && !receipt.isError;
  return (
    <Modal open onOpenChange={onClose} title={confirm ? t("cancelTitle") : t(entry.kind)} dismissible={!cancel.isPending}>
      <div className={styles.stack}>
        {entry.kind === "payout" && receipt.isPending ? <LoadingState size="inline" /> : receipt.isError ? (
          <ApiErrorState size="inline" error={receipt.error} onRetry={receipt.refetch} retrying={receipt.isFetching} />
        ) : <>
          {confirm && canCancel && <p>{t("cancelHint", { id: entry.reference || entry.id })}</p>}
          <dl className={styles.details}>
            <div><dt>{t("reference")}</dt><dd>{entry.reference || entry.id}</dd></div>
            <div><dt>{t("details")}</dt><dd>{entry.details}</dd></div>
            {"accountName" in row && <div><dt>{t("owner")}</dt><dd>{row.accountName}</dd></div>}
            <div><dt>{t("time")}</dt><dd>{formatDateTime(row.createdAt, locale)}</dd></div>
            <div><dt>{t("status")}</dt><dd>{label({ ...entry, row })}</dd></div>
            <div className={styles.total}><dt>{t("amount")}</dt><dd>{formatVnd(row.amount, locale)}</dd></div>
          </dl>
          {"topUpId" in row && simulated(row) && <p className={styles.note}>{t("mockHint")}</p>}
          {"topUpId" in row && ["PENDING", "INITIATED", "UNKNOWN"].includes(row.status) &&
            <Button variant="dark" asChild><Link href={localizedPagePath(locale, "finance", { tab: "deposit", topUpId: row.topUpId })}>
              {h("resumeTopUp")}
            </Link></Button>}
          {cancel.isError && <p role="alert" className={styles.error}>{p("cancelFailed")}</p>}
          {canCancel && <div className={styles.actions}>
            {confirm && <Button variant="secondary" disabled={cancel.isPending} onClick={onClose}>{t("keep")}</Button>}
            <Button variant="danger" loading={cancel.isPending}
              onClick={() => confirm ? cancel.mutate() : setConfirm(true)}>{p("cancel")}</Button>
          </div>}
        </>}
      </div>
    </Modal>
  );
}
