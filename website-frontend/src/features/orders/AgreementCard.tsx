import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Badge, Card, Input, SkeletonText, Textarea } from "@/components/ui";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDateTime, formatVnd } from "@/lib/format";
import { orderApi } from "@/marketplace/api/orderApi";
import { type Agreement, type Order, type OrderRole, orderKeys, parseJson, unwrap, useAgreementVersions } from "./api";
import { type Amendment, amendmentActions, amendmentBody, canAmend } from "./workspace";
import { OrderForm } from "./OrderForm";
import RewardQuote from "./RewardQuote";
import styles from "./OrderFlow.module.css";

type Props = { order: Order; role: OrderRole };

export default function AgreementCard({ order, role }: Props) {
  const t = useTranslations("orderWorkspace");
  const copy = useTranslations("orderTools");
  const { orderId } = order;
  const versions = useAgreementVersions(orderId);
  const amendments = useQuery({
    queryKey: orderKeys.sub(orderId, "amendments"),
    queryFn: async () => unwrap<Amendment[]>(await orderApi.getAmendments(orderId)) ?? [],
    meta: { silent: true },
  });
  const [history, setHistory] = useState(false);
  const current = versions.data?.at(-1);
  const changes = amendments.data ?? [];
  const active = changes.find((change) => ["PENDING", "AWAITING_PAYMENT"].includes(change.status));
  const past = changes.filter((change) => change !== active);
  const error = versions.error || amendments.error;
  const loading = versions.isPending || amendments.isPending;
  return (
    <Card padding="lg" as="section" className={styles.workspace}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}>{t("agreement")}</h2>
        {current && <Badge tone="success">{t("version", { p0: current.versionNo })} · {t("currentVersion")}</Badge>}
      </div>
      {loading ? <SkeletonText /> : error ? (
        <ApiErrorState size="inline" error={error} retrying={versions.isFetching || amendments.isFetching}
          onRetry={() => { void versions.refetch(); void amendments.refetch(); }} />
      ) : !current ? <p className={styles.muted}>{copy("noAgreement")}</p> : <>
        <Terms version={current} />
        {active ? <Proposal order={order} role={role} current={current} change={active} />
          : canAmend(order, current) && (
            <div className={styles.versionHead}>
              <OrderForm key={current.versionNo} orderId={orderId} label={t("propose")} description={copy("amendHint")}
                submitLabel={copy("sendProposal")} submit={async (values) => {
                  const body = amendmentBody(current, values);
                  if (!body) throw new Error(copy("amendHint"));
                  await orderApi.proposeAmendment(orderId, body);
                }}>
                <Textarea name="scope" label={t("scope")} rows={3} />
                {order.orderStatus !== "PENDING_PAYMENT" && <Input name="price" type="number" min="1" step="1"
                  max={order.paymentMethod === "CASH" ? 2_000_000 : Number.MAX_SAFE_INTEGER} label={t("newPrice")} />}
                {order.executionType === "DIGITAL" && <Input name="days" type="number" min="1" max={2147483647} step="1" label={t("duration")} />}
                <Textarea name="reason" label={t("reason")} rows={3} required />
              </OrderForm>
            </div>
          )}
        {(past.length > 0 || current.versionNo > 1) && (
          <details className={styles.disclosure} onToggle={(e) => setHistory(e.currentTarget.open)}>
            <summary>{copy("history")}</summary>
            {history && <div className={styles.card}>
              {past.map((change) => <Proposal key={change.amendmentId} order={order} current={current} role={role} change={change} />)}
              {versions.data?.slice(0, -1).reverse().map((version) => (
                <div key={version.versionNo} className={styles.version}>
                  <strong>{t("version", { p0: version.versionNo })}</strong>
                  <Terms version={version} />
                </div>
              ))}
            </div>}
          </details>
        )}
      </>}
    </Card>
  );
}

function Terms({ version: v }: { version: Agreement }) {
  const locale = useLocale();
  const t = useTranslations("orderWorkspace");
  const orders = useTranslations("orders");
  const copy = useTranslations("orderTools");
  const inputs = parseJson<unknown>(v.inputRequirements, v.inputRequirements);
  const checklist = Array.isArray(inputs) ? inputs.filter((i) => typeof i === "string").join("\n") : v.inputRequirements;

  return <>
    {v.scope && <p className={styles.reply}>{v.scope}</p>}
    <dl className={styles.facts}>
      {v.price != null && <div><dt>{copy("value")}</dt><dd>{formatVnd(v.price, locale)}</dd></div>}
      {v.durationDays != null && <div><dt>{copy("duration")}</dt><dd>{copy("days", { count: v.durationDays })}</dd></div>}
    </dl>
    <details className={styles.disclosure}>
      <summary>{copy("terms")}</summary>
      <div className={styles.fieldGroup}>
        {v.acceptanceCriteria && <p className={styles.reply}>{t("criteria", { p0: v.acceptanceCriteria })}</p>}
        {checklist && <p className={styles.reply}>{checklist}</p>}
        {v.address && <p className={styles.reply}>{v.address}</p>}
        {v.scheduleStart && v.scheduleEnd && <p className={styles.muted}>{t("schedule", { p0: formatDateTime(v.scheduleStart, locale), p1: formatDateTime(v.scheduleEnd, locale) })}</p>}
        {v.paymentMethod && <p className={styles.muted}>{orders(v.paymentMethod === "CASH" ? "method.CASH" : "method.WALLET")}{v.policyVersion && " · " + v.policyVersion}</p>}
        {v.clientConfirmedAt && <p className={styles.muted}>{t("clientConfirmed", { p0: formatDateTime(v.clientConfirmedAt, locale) })}</p>}
        {v.providerConfirmedAt && <p className={styles.muted}>{t("providerConfirmed", { p0: formatDateTime(v.providerConfirmedAt, locale) })}</p>}
      </div>
    </details>
  </>;
}

function Proposal({ order, role, current, change }: Props & { current: Agreement; change: Amendment }) {
  const t = useTranslations("orderWorkspace");
  const copy = useTranslations("orderTools");
  const locale = useLocale();
  const { orderId } = order;
  const { respond, settle, delta, waitingForClient } = amendmentActions(order, role, current, change);
  const act = (action: "accept" | "reject" | "settle") => () => orderApi.respondAmendment(orderId, change.amendmentId, action);
  const payment = t(delta > 0 ? "chargeDifference" : "refundDifference", { p0: formatVnd(Math.abs(delta), locale) });
  const open = change.status === "PENDING" || change.status === "AWAITING_PAYMENT";

  return (
    <article className={styles.proposal}>
      <div className={styles.cardHead}>
        <strong>{t(change.proposedByRole === "CLIENT" ? "clientProposal" : "providerProposal")}</strong>
        <Badge tone={open ? "warning" : "neutral"}>{t(change.status)}</Badge>
      </div>
      <p className={styles.reply}>{change.reason}</p>
      {change.newScope && <p className={styles.reply}><strong>{t("scope")}</strong> · {change.oldScope && change.oldScope + " → "}{change.newScope}</p>}
      <dl className={styles.facts}>
        {change.newPrice != null && <div><dt>{copy("value")}</dt><dd>
          {change.oldPrice != null && formatVnd(change.oldPrice, locale) + " → "}{formatVnd(change.newPrice, locale)}
        </dd></div>}
        {change.newDurationDays != null && <div><dt>{copy("duration")}</dt><dd>
          {change.oldDurationDays != null && copy("days", { count: change.oldDurationDays }) + " → "}{copy("days", { count: change.newDurationDays })}
        </dd></div>}
        {change.rewardQuoteRef && <div><dt>{copy("amendedPoints")}</dt><dd><RewardQuote orderId={orderId} amendmentId={change.amendmentId} /></dd></div>}
      </dl>
      {respond && <div className={styles.versionHead}>
        <OrderForm orderId={orderId} label={t("accept")} variant="dark" description={change.reason} submit={act("accept")} />
        <OrderForm orderId={orderId} label={t("reject")} description={copy("rejectHint")} submit={act("reject")} />
      </div>}
      {settle && <div className={styles.versionHead}>
        <OrderForm orderId={orderId} label={payment} variant="dark" description={copy("settleHint")} submit={act("settle")} />
      </div>}
      {waitingForClient && <p className={styles.muted}>{t("awaitingClient")}</p>}
    </article>
  );
}
