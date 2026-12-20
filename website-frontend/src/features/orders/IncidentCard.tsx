import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Badge, Card, Input, Select, SkeletonText, Textarea } from "@/components/ui";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDateTime } from "@/lib/format";
import { trustApi } from "@/marketplace/api/trustApi";
import { canConfirmReschedule, canRecordContact, canReportNoShow } from "@/marketplace/pages/OrderDashboard/components/onsiteIncidentPolicy";
import { type Order, type OrderRole, orderKeys, useNow } from "./api";
import { appointmentTime, orderReceipt } from "./workspace";
import { OrderForm } from "./OrderForm";
import styles from "./OrderFlow.module.css";

type Incident = {
  orderId: string;
  version: number;
  status: string;
  disputeId?: string | null;
  originalScheduledStart?: string | null;
  originalScheduledEnd?: string | null;
  effectiveScheduledStart?: string | null;
  effectiveScheduledEnd?: string | null;
  proposedScheduledStart?: string | null;
  proposedScheduledEnd?: string | null;
  rescheduleStatus: string;
  rescheduleProposedByRole?: OrderRole | null;
  notices: { noticeType: string; actorRole: OrderRole; summary: string }[];
};

export function useOnsiteIncident(order: Order, enabled = true) {
  const t = useTranslations("onsiteIncident");
  return useQuery({
    queryKey: orderKeys.sub(order.orderId, "incident"),
    queryFn: async () => {
      const response = await trustApi.getOnsiteIncident(order.orderId);
      const incident = orderReceipt<Incident>(response, order.orderId, t("receiptMismatch"));
      // The service resets both parties' counts on confirmation but retains older notices.
      const notices = incident.notices ?? [];
      const reset = notices.findLastIndex((n) => n.noticeType === "RESCHEDULE_CONFIRMED");
      return { ...incident, notices: notices.slice(reset + 1) };
    },
    enabled: enabled && order.executionType === "ONSITE",
    meta: { silent: true },
  });
}

type Props = { order: Order; role: OrderRole; address?: string | null };

export default function IncidentCard(props: Props) {
  const query = useOnsiteIncident(props.order);
  if (query.isError) return <ApiErrorState size="inline" error={query.error} onRetry={() => query.refetch()} retrying={query.isFetching} />;
  if (query.isPending) return <SkeletonText lines={3} />;
  return <IncidentBody {...props} incident={query.data} key={query.data.version} />;
}

function IncidentBody({ order, role, address, incident }: Props & { incident: Incident }) {
  const { orderId } = order;
  const t = useTranslations("onsiteIncident");
  const copy = useTranslations("orderTools");
  const locale = useLocale();
  const now = useNow();
  const canSchedule = ["CONFIRMED", "IN_PROGRESS"].includes(order.orderStatus) && incident.status !== "CASE_OPENED";
  const canReport = ["CONFIRMED", "IN_PROGRESS", "DELIVERED"].includes(order.orderStatus) && !incident.disputeId;
  const contact = canRecordContact(order, incident, now);
  const noShow = canReportNoShow(order, incident, role, now);
  const confirm = canConfirmReschedule(incident, role);
  const contacts = incident.notices.filter((n) => n.noticeType === "CONTACT_ATTEMPT" && n.actorRole === role).length;
  const pending = incident.rescheduleStatus === "AWAITING_COUNTERPART_CONFIRMATION";
  const proposal = incident.notices.findLast((n) => n.noticeType === "RESCHEDULE_PROPOSED");
  const range = (start?: string | null, end?: string | null) =>
    formatDateTime(start, locale) + (end ? " – " + formatDateTime(end, locale) : "");
  const proposed = range(incident.proposedScheduledStart, incident.proposedScheduledEnd);
  const check = (response: unknown) => orderReceipt<Incident>(response, orderId, t("receiptMismatch"));
  const [type, setType] = useState(noShow ? "NO_SHOW" : "SAFETY_HAZARD");
  if (!canSchedule && !canReport && !pending && !incident.disputeId && !contacts) return null;

  return (
    <Card padding="lg" as="section" className={styles.workspace}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}>{copy("appointment")}</h2>
        {incident.disputeId ? <Badge tone="warning">{copy("reported")}</Badge>
          : incident.rescheduleStatus === "CONFIRMED" && <Badge tone="success">{copy("rescheduled")}</Badge>}
      </div>
      <div className={styles.fieldGroup}>
        <strong>{range(incident.effectiveScheduledStart ?? incident.originalScheduledStart, incident.effectiveScheduledEnd ?? incident.originalScheduledEnd)}</strong>
        {address && <p className={styles.reply}>{address}</p>}
      </div>
      {pending && <div className={styles.proposal}>
        <strong>{copy(confirm ? "proposedByOther" : "waiting")}</strong>
        <span>{proposed}</span>
        {proposal?.summary && <p className={styles.reply}>{proposal.summary}</p>}
        {confirm && <div className={styles.versionHead}>
          <OrderForm orderId={orderId} variant="dark" label={t("confirmReschedule")} description={proposed}
            submit={async ({ reason }) => check(await trustApi.confirmOnsiteReschedule({
              orderId, proposedStart: incident.proposedScheduledStart, proposedEnd: incident.proposedScheduledEnd,
              reason, expectedVersion: incident.version,
            }))}>
            <Textarea name="reason" label={t("confirmReason")} maxLength={1000} required />
          </OrderForm>
        </div>}
      </div>}
      {(contact || contacts > 0) && <p className={styles.muted}>{t("contacts", { p0: contacts })}</p>}
      {canSchedule && !order.startedAt && !noShow && <p className={styles.muted}>{contact ? t("noShowWait") : copy("contactHint")}</p>}
      <div className={styles.versionHead}>
        {contact && <OrderForm orderId={orderId} variant="dark" label={t("recordContact")}
          submit={async ({ channel, note }) => check(await trustApi.recordOnsiteContact({ orderId, channel, note }))}>
          <Select name="channel" label={t("channel")} options={[{ value: "CHAT", label: t("chat") }, { value: "PHONE", label: t("phone") }]} />
          <Textarea name="note" label={t("contactNote")} maxLength={1000} required />
        </OrderForm>}
        {canSchedule && <OrderForm orderId={orderId} label={t("reschedule")} submitLabel={t("proposeReschedule")}
          submit={async ({ start, end, reason }) => {
            const from = appointmentTime(start);
            const to = appointmentTime(end);
            if (!(from > Date.now())) throw new Error(copy("future"));
            if (!(to > from)) throw new Error(copy("endAfterStart"));
            return check(await trustApi.proposeOnsiteReschedule({ orderId, reason, expectedVersion: incident.version,
              proposedStart: new Date(from).toISOString(), proposedEnd: new Date(to).toISOString() }));
          }}>
          <Input type="datetime-local" name="start" label={t("newStart")} hint={copy("timezone")} required />
          <Input type="datetime-local" name="end" label={t("newEnd")} required />
          <Textarea name="reason" label={t("reason")} maxLength={1000} required />
        </OrderForm>}
        {canReport && <OrderForm orderId={orderId} variant="danger" label={t("report")} submitLabel={t("submitReport")}
          description={copy("incidentHint")}
          submit={async ({ incidentType, description, evidenceUrl, locationSignal }) => {
            if (incidentType === "NO_SHOW" && !noShow) throw new Error(t("noShowWait"));
            return check(await trustApi.reportOnsiteIncident({ orderId, incidentType, description,
              evidenceUrl: evidenceUrl || undefined, locationSignal: locationSignal || undefined }));
          }}>
          <Select name="incidentType" label={t("incidentType")} value={type} onChange={(e) => setType(e.target.value)}
            options={[
              { value: "NO_SHOW", label: t("noShow"), disabled: !noShow },
              { value: "SAFETY_HAZARD", label: t("safety") },
              { value: "SCOPE_MISMATCH", label: t("scopeMismatch") },
            ]} />
          <Textarea name="description" label={t("description")} maxLength={2000} required />
          <Input name="evidenceUrl" type="url" label={t("evidence")} maxLength={1000} required={type !== "NO_SHOW"} />
          <Input name="locationSignal" label={t("location")} maxLength={500} />
        </OrderForm>}
      </div>
    </Card>
  );
}
