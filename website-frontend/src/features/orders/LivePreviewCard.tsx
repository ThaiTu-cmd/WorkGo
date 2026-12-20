import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Badge, Button, Card, Input, SkeletonText, Textarea, useToast } from "@/components/ui";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDateTime } from "@/lib/format";
import { useSession } from "@/lib/session";
import { orderApi } from "@/marketplace/api/orderApi";
import { previewActions } from "@/marketplace/pages/OrderDashboard/components/livePreviewPolicy";
import { decodeToken } from "@/marketplace/utils/jwt";
import { type Order, orderKeys, unwrap, useNow, useRefreshOrder } from "./api";
import { appointmentTime, googleLink, orderReceipt } from "./workspace";
import { OrderForm } from "./OrderForm";
import styles from "./OrderFlow.module.css";

type Preview = {
  orderId: string;
  id: string;
  version: number;
  activeSlot: number | null;
  scheduleProposerId: string;
  hostUserId: string;
  scheduledAt: string;
  scheduleDueAt: string;
  status: "REQUESTED" | "CONFIRMED" | "SUPPORT_REQUIRED";
  roomStatus: "READY" | "NOT_CREATED" | "CREATING" | "NEEDS_RECONCILIATION";
  pauseActive: boolean;
  meetingUri?: string;
  lastError?: string | null;
};
type PreviewDetail = { session: Preview; events: { type: string }[] };
type Action = "CONFIRM" | "RESCHEDULE" | "REJECT" | "CANCEL" | "CONTACT" | "NO_SHOW" | "VIEWED" | "MEET_ERROR";
type Request = { requestKey: string; expectedOrderVersion: number; scheduledAt: string };

export default function LivePreviewCard({ order }: { order: Order }) {
  const t = useTranslations("livePreview");
  const copy = useTranslations("orderTools");
  const { orderId, version } = order;
  const pending = useRef<Request | null>(null);
  const refresh = useRefreshOrder(orderId);
  const preview = useQuery({
    queryKey: orderKeys.sub(orderId, "preview"),
    queryFn: async () => {
      const rows = unwrap<Preview[]>(await orderApi.listPreviews(orderId));
      if (!Array.isArray(rows) || rows.some((row) => row.orderId !== orderId)) throw new Error(t("invalidReceipt"));
      const current = rows.find((row) => row.activeSlot != null);
      if (!current) return null;
      const detail = unwrap<PreviewDetail>(await orderApi.getPreview(orderId, current.id));
      if (detail?.session?.id !== current.id || detail?.session?.orderId !== orderId) throw new Error(t("invalidReceipt"));
      return detail.session.activeSlot == null ? null : detail;
    },
    meta: { silent: true },
  });

  return (
    <Card padding="lg" as="section" className={styles.workspace}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}>{t("title")}</h2>
        <Button variant="ghost" size="sm" loading={preview.isFetching} onClick={() => refresh()}>{t("reload")}</Button>
      </div>
      {preview.isPending ? <SkeletonText /> : preview.isError ? (
        <ApiErrorState size="inline" error={preview.error} retrying={preview.isFetching} onRetry={() => preview.refetch()} />
      ) : preview.data ? (
        <PreviewSession detail={preview.data} key={preview.data.session.id} />
      ) : <>
        <p className={styles.muted}>{copy("previewIntro")}</p>
        <div className={styles.versionHead}>
          <OrderForm orderId={orderId} label={copy("scheduleMeet")} variant="dark" description={copy("previewHint")}
            submitLabel={t("request")} submit={async ({ time }) => {
              const at = appointmentTime(time);
              const now = Date.now();
              if (!(at > now && at <= now + 72 * 3_600_000)) throw new Error(copy("previewHint"));
              if (version == null || !Number.isInteger(version)) throw new Error(t("scheduleRequired"));
              const scheduledAt = new Date(at).toISOString();
              if (pending.current?.scheduledAt !== scheduledAt || pending.current.expectedOrderVersion !== version) {
                pending.current = { requestKey: crypto.randomUUID(), expectedOrderVersion: version, scheduledAt };
              }
              orderReceipt(await orderApi.requestPreview(orderId, pending.current), orderId, t("invalidReceipt"));
              pending.current = null;
            }}>
            <Input type="datetime-local" name="time" label={t("schedule")} hint={copy("timezone")} required />
          </OrderForm>
        </div>
      </>}
    </Card>
  );
}

function PreviewSession({ detail }: { detail: PreviewDetail }) {
  const t = useTranslations("livePreview");
  const copy = useTranslations("orderTools");
  const locale = useLocale();
  const now = useNow();
  const toast = useToast();
  const userId = decodeToken(useSession().token)?.userId;
  const { session, events } = detail;
  const { orderId, version, id, status, roomStatus } = session;
  const actions = previewActions(session, userId, now, events ?? []);
  const confirmed = status === "CONFIRMED";
  const host = !!userId && session.hostUserId === userId;
  const room = googleLink(session.meetingUri, "meet.google.com");
  const schedule = formatDateTime(session.scheduledAt, locale);
  const cutoff = formatDateTime(session.scheduleDueAt, locale);
  const check = (response: unknown) => {
    const result = orderReceipt<Preview>(response, orderId, t("invalidReceipt"));
    if (result.id !== id) throw new Error(t("invalidReceipt"));
    return result;
  };

  function command(action: Action, label: string, primary = false) {
    const reschedule = action === "RESCHEDULE";
    return (
      <OrderForm orderId={orderId} label={label} description={reschedule ? copy("before", { time: cutoff }) : schedule}
        variant={primary ? "dark" : "secondary"}
        submit={async ({ time, note }) => {
          let scheduledAt: string | undefined;
          if (reschedule) {
            const at = appointmentTime(time);
            if (!(at > Date.now() && at <= Date.parse(session.scheduleDueAt))) throw new Error(copy("before", { time: cutoff }));
            scheduledAt = new Date(at).toISOString();
          }
          check(await orderApi.commandPreview(orderId, id, { action, expectedVersion: version, scheduledAt, note }));
        }}>
        {reschedule && <Input type="datetime-local" name="time" label={t("newSchedule")} hint={copy("timezone")} required />}
        {action !== "CONFIRM" && <Textarea name="note" label={t("note")} maxLength={2000} required />}
      </OrderForm>
    );
  }

  return <>
    <div className={styles.versionHead}>
      <strong>{schedule}</strong>
      <Badge tone={confirmed ? "success" : "warning"}>{copy(status)}</Badge>
    </div>
    {session.pauseActive && <p className={styles.muted}>{copy("paused")}</p>}
    {confirmed && <p className={styles.muted}>{copy(roomStatus)}</p>}
    {session.lastError && confirmed && <p role="alert" className={styles.warn}>{t("meetUnavailable")}</p>}
    <div className={styles.versionHead}>
      {confirmed && room && <Button variant="dark" asChild><a href={room} target="_blank" rel="noopener noreferrer">{t("join")}</a></Button>}
      {actions.confirm && userId && Date.parse(session.scheduledAt) > now && command("CONFIRM", t("confirm"), true)}
      {actions.confirm && userId && command("REJECT", t("reject"))}
      {actions.room && host && <>
        <OrderForm orderId={orderId} label={t("authorizeMeet")} description={copy("connectHint")} submit={async () => {
          const result = unwrap<{ authorizationUrl: string }>(await orderApi.startMeetAuthorization());
          const url = googleLink(result?.authorizationUrl, "accounts.google.com");
          if (!url) throw new Error(t("invalidReceipt"));
          window.location.assign(url);
        }} />
        <OrderForm orderId={orderId} label={t("createRoom")} variant="dark" description={schedule} submit={async () => {
          try {
            check(await orderApi.createPreviewRoom(orderId, id, version));
          } catch (error) {
            if ((error as { status?: number }).status === 503) toast.show({ tone: "warning", message: t("meetUnavailable") });
            throw error;
          }
        }} />
      </>}
      {host && ["CREATING", "NEEDS_RECONCILIATION"].includes(roomStatus) && (
        <OrderForm orderId={orderId} label={t("reconcile")} submit={async ({ space }) => check(await orderApi.reconcilePreviewRoom(orderId, id, version, space))}>
          <Input name="space" label={t("spaceName")} required />
        </OrderForm>
      )}
      {now < Date.parse(session.scheduleDueAt) && command("RESCHEDULE", t("reschedule"))}
      {confirmed && roomStatus === "READY" && now >= Date.parse(session.scheduledAt) && command("VIEWED", t("viewed"))}
      {command("CANCEL", t("cancel"))}
    </div>
    {(confirmed || host) && <details className={styles.disclosure}>
      <summary>{copy("meetHelp")}</summary>
      <div className={styles.versionHead}>
        {confirmed && command("CONTACT", t("contact"))}
        {actions.noShow && command("NO_SHOW", t("noShow"))}
        {confirmed && command("MEET_ERROR", t("meetError"))}
        {host && <OrderForm orderId={orderId} label={t("disconnect")} description={t("disconnectConfirm")} success={t("disconnected")}
          submit={async () => {
            if (unwrap<boolean>(await orderApi.disconnectMeetAuthorization()) !== true) throw new Error(t("invalidReceipt"));
          }} />}
      </div>
    </details>}
  </>;
}
