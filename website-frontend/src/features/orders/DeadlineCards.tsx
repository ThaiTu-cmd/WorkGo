import { useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Badge, Card, Input, SkeletonText, Textarea } from "@/components/ui";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDateTime } from "@/lib/format";
import { orderApi } from "@/marketplace/api/orderApi";
import { canExtendTimer, canSubmitExplanation, canSubmitProgress, remainingTimerSeconds } from "@/features/orders/orderTimerState";
import { type Order, type OrderRole, orderKeys, useNow } from "./api";
import { appointmentTime, orderReceipt } from "./workspace";
import { OrderForm } from "./OrderForm";
import styles from "./OrderFlow.module.css";

type Props = { order: Order; role: OrderRole };
type Timer = {
  orderId: string;
  timerVersion: number;
  paused: boolean;
  requiresNewDelivery: boolean;
  resumeAt?: string | null;
  remainingSeconds: number;
  extensionUsed: boolean;
  extensionReason?: string;
};

export type Lateness = {
  orderId: string;
  late: boolean;
  responsibleLateHours: number;
  projectedPenaltyPoints: number;
  officialProgressResponded: boolean;
  progressResponseDueAt?: string;
  verificationOpened: boolean;
  explanationDueAt?: string;
  explanationSubmitted: boolean;
};

const tick = (update: () => void) => {
  const id = window.setInterval(update, 1000);
  return () => window.clearInterval(id);
};
const readSeconds = () => Math.floor(Date.now() / 1000) * 1000;
const clock = (seconds: number) =>
  [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map((n) => String(n).padStart(2, "0")).join(" : ");

export function DeadlineCard({ order, role, deadlineAt }: Props & { deadlineAt?: string | null }) {
  const t = useTranslations("orderTimer");
  const copy = useTranslations("orderTools");
  const { orderId } = order;
  const query = useQuery({
    queryKey: orderKeys.sub(orderId, "timer"),
    queryFn: async () => orderReceipt<Timer>(await orderApi.getTimer(orderId), orderId, t("receiptMismatch")),
    meta: { silent: true },
  });
  const now = useSyncExternalStore(tick, readSeconds, () => 0);
  const timer = query.data;
  const review = order.orderStatus === "DELIVERED" || Boolean(timer?.requiresNewDelivery);
  const useTimerSource = review || Boolean(timer?.paused);
  const seconds = remainingTimerSeconds(useTimerSource ? timer : deadlineAt ? { resumeAt: deadlineAt } : null, now);
  if (timer && !useTimerSource && !deadlineAt) return null;

  return (
    <Card padding="md" className={styles.workspace}>
      <h2 className={styles.cardTitle}>{copy(review ? "reviewDeadline" : "deliveryDeadline")}</h2>
      {query.isError ? <>
        {!review && deadlineAt && now > 0 && seconds != null && (
          <strong className={styles.clock} role="timer" aria-label={t("remaining")}>{clock(seconds)}</strong>
        )}
        <ApiErrorState size="inline" error={query.error} retrying={query.isFetching} onRetry={() => query.refetch()} />
      </> : !timer || !now ? <>
        {!review && deadlineAt && now > 0 && seconds != null && (
          <strong className={styles.clock} role="timer" aria-label={t("remaining")}>{clock(seconds)}</strong>
        )}
        <SkeletonText lines={2} />
      </> : <>
          {(timer.paused || timer.requiresNewDelivery) && <p className={styles.muted}>{t(timer.requiresNewDelivery ? "newDelivery" : "paused")}</p>}
          <strong className={styles.clock} role="timer" aria-label={t("remaining")}>{seconds == null ? "—" : clock(seconds)}</strong>
          {timer.extensionUsed && <p className={styles.reply}>{t("extended")}{timer.extensionReason && " · " + timer.extensionReason}</p>}
          {canExtendTimer(order, role, timer, now) && (
            <OrderForm key={timer.timerVersion} orderId={orderId} label={t("extend")}
              description={copy("extendHint", { hours: order.executionType === "ONSITE" ? 24 : 72 })}
              submit={async ({ reason }) => orderReceipt(await orderApi.extendTimer(orderId, timer.timerVersion, reason), orderId, t("receiptMismatch"))}>
              <Textarea name="reason" label={t("reason")} maxLength={1000} required />
            </OrderForm>
          )}
        </>}
    </Card>
  );
}

/** Muc do tre cua don online; the Tre han va nut Huy don dung chung mot cache. */
export function useLateness(order: Order, enabled = true) {
  const t = useTranslations("orderTimer");
  const { orderId } = order;
  return useQuery({
    queryKey: orderKeys.sub(orderId, "lateness"),
    enabled,
    queryFn: async () => orderReceipt<Lateness>(await orderApi.getLateness(orderId), orderId, t("receiptMismatch")),
    refetchInterval: order.orderStatus === "IN_PROGRESS" ? 60_000 : false,
    meta: { silent: true },
  });
}

export function LateCard({ order, role }: Props) {
  const t = useTranslations("orderTimer");
  const copy = useTranslations("orderTools");
  const locale = useLocale();
  const { orderId } = order;
  const now = useNow();
  const query = useLateness(order);
  const late = query.data;
  if (query.isError) return <ApiErrorState size="inline" error={query.error} retrying={query.isFetching} onRetry={() => query.refetch()} />;
  if (query.isPending) return <SkeletonText lines={2} />;
  if (!late?.late && !late?.verificationOpened && !late?.officialProgressResponded) return null;
  const progress = canSubmitProgress(order, role, late, now) && order.orderStatus === "IN_PROGRESS" && !late.verificationOpened;
  const explain = canSubmitExplanation(order, role, late, now);
  const progressDue = late.progressResponseDueAt && t("progressDue", { p0: formatDateTime(late.progressResponseDueAt, locale) });
  const explainDue = late.explanationDueAt && t("explanationDue", { p0: formatDateTime(late.explanationDueAt, locale) });
  return (
    <Card padding="lg" as="section" className={styles.workspace}>
      <h2 className={styles.cardTitle}>{copy("late")}</h2>
      {late.late && <p className={styles.warn} role="status">
        {t("lateHours", { p0: late.responsibleLateHours })} · {t("projectedPoints", { p0: late.projectedPenaltyPoints })}
      </p>}
      {late.officialProgressResponded ? <div><Badge tone="success">{t("progressRecorded")}</Badge></div>
        : progressDue && <p className={styles.muted}>{progressDue}</p>}
      {late.explanationSubmitted ? <div><Badge tone="success">{t("explanationRecorded")}</Badge></div>
        : explainDue && <p className={styles.muted}>{explainDue}</p>}
      {(progress || explain) && <div className={styles.versionHead}>
        {progress && <OrderForm orderId={orderId} variant="dark" label={t("sendProgress")} description={progressDue} submitLabel={t("sendProgress")}
          submit={async ({ progressSummary, evidenceRef, proposedRemedy, at }) => {
            const time = appointmentTime(at);
            if (!(time > Date.now())) throw new Error(copy("future"));
            const response = await orderApi.submitLateProgress(orderId, {
              progressSummary, evidenceRef, proposedRemedy, proposedRemedyAt: new Date(time).toISOString(),
            });
            return orderReceipt(response, orderId, t("receiptMismatch"));
          }}>
          <Textarea name="progressSummary" label={t("progress")} minLength={10} hint={copy("minTen")} required />
          <Input name="evidenceRef" label={t("evidence")} required />
          <Textarea name="proposedRemedy" label={t("remedy")} minLength={10} hint={copy("minTen")} required />
          <Input name="at" label={t("remedyAt")} type="datetime-local" hint={copy("timezone")} required />
        </OrderForm>}
        {explain && <OrderForm orderId={orderId} label={t("sendExplanation")} description={explainDue} submitLabel={t("sendExplanation")}
          submit={async ({ explanationText, evidenceRef }) => {
            const response = await orderApi.submitLateExplanation(orderId, { explanationText, evidenceRef: evidenceRef || undefined });
            return orderReceipt(response, orderId, t("receiptMismatch"));
          }}>
          <Textarea name="explanationText" label={t("explanation")} minLength={10} hint={copy("minTen")} required />
          <Input name="evidenceRef" label={t("evidenceOptional")} />
        </OrderForm>}
      </div>}
    </Card>
  );
}
