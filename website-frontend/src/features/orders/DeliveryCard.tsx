"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { Download, PackageCheck, RotateCcw } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Textarea } from "@/components/ui/Field";
import { SkeletonText } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { formatDateTime } from "@/lib/format";
import { orderApi, orderErrorMessage } from "@/marketplace/api/orderApi";
import {
  type DeliveryFile, type DeliveryPackage, type Order, type OrderRole, type Revision,
  downloadOrderFile, formatBytes, useDeliveries, useRefreshOrder, useRevisions,
} from "./api";
import styles from "./OrderFlow.module.css";

const PACKAGE_TONE: Record<string, BadgeTone> = { SUBMITTED: "info", ACCEPTED: "success", REVISION_REQUESTED: "warning" };
const REVISION_TONE: Record<string, BadgeTone> = { OPEN: "warning", RESPONDED: "info", AGREED: "brand", RESOLVED: "success" };

/** Cac ban giao (moi nhat o tren) va yeu cau sua cua tung ban. */
export default function DeliveryCard({ order, role }: { order: Order; role: OrderRole }) {
  const t = useTranslations("orders.delivery");
  const deliveries = useDeliveries(order.orderId);
  const revisions = useRevisions(order.orderId);

  return (
    <Card padding="lg" as="section" className={styles.card} aria-label={t("title")}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}><PackageCheck size={18} aria-hidden="true" />{t("title")}</h2>
        {deliveries.data && deliveries.data.length > 0 && <Badge size="sm">{deliveries.data.length}</Badge>}
      </div>
      {deliveries.isPending ? (
        <SkeletonText lines={3} />
      ) : deliveries.isError ? (
        <>
          <p className={styles.error} role="alert">{orderErrorMessage(deliveries.error)}</p>
          <div><Button variant="secondary" size="sm" onClick={() => deliveries.refetch()}>{t("retry")}</Button></div>
        </>
      ) : deliveries.data.length === 0 ? (
        <p className={styles.muted}>{t(role === "PROVIDER" ? "emptyProvider" : "emptyClient")}</p>
      ) : (
        <ol className={styles.versions}>
          {deliveries.data.map((d) => (
            <DeliveryVersion
              key={d.deliveryPackageId}
              order={order}
              role={role}
              delivery={d}
              revisions={(revisions.data ?? []).filter((r) => r.deliveryPackageId === d.deliveryPackageId)}
            />
          ))}
        </ol>
      )}
    </Card>
  );
}

function DeliveryVersion({ order, role, delivery, revisions }: { order: Order; role: OrderRole; delivery: DeliveryPackage; revisions: Revision[] }) {
  const t = useTranslations("orders.delivery");
  const locale = useLocale();
  return (
    <li className={styles.version}>
      <div className={styles.versionHead}>
        <strong>{t("version", { p0: delivery.versionNo })}</strong>
        <span className={styles.muted}>{formatDateTime(delivery.deliveredAt, locale)}</span>
        <Badge tone={PACKAGE_TONE[delivery.status] ?? "neutral"} size="sm">{t.has(`pkg.${delivery.status}`) ? t(`pkg.${delivery.status}`) : delivery.status}</Badge>
      </div>
      {delivery.message && <p className={styles.quote}>{delivery.message}</p>}
      {(delivery.files ?? []).length > 0 && (
        <ul className={styles.fileList}>
          {(delivery.files ?? []).map((f) => <FileRow key={f.deliveryFileId} orderId={order.orderId} file={f} />)}
        </ul>
      )}
      {revisions.map((r) => <RevisionBlock key={r.revisionRequestId} order={order} role={role} revision={r} />)}
    </li>
  );
}

function FileRow({ orderId, file }: { orderId: string; file: DeliveryFile }) {
  const t = useTranslations("orders.delivery");
  const name = file.fileName || t("file");
  const dl = useMutation({
    meta: { silent: true },
    mutationFn: () => downloadOrderFile(orderId, file.storedFileId!, name),
  });
  if (!file.storedFileId) {
    const href = /^https?:\/\/[^\s/?#]\S*$/i.test(file.fileUrl ?? "") ? file.fileUrl! : undefined;
    return (
      <li className={styles.fileRow}>
        {href ? <a className={styles.fileName} href={href} title={href} target="_blank" rel="noopener noreferrer">{href}</a> : <span className={styles.fileName}>{name}</span>}
      </li>
    );
  }
  return (
    <li className={styles.fileRow}>
      <span className={styles.fileName}>{name}</span>
      <small className={styles.muted}>{formatBytes(file.sizeBytes)}</small>
      <Button variant="ghost" size="sm" leftIcon={<Download size={14} />} loading={dl.isPending} onClick={() => dl.mutate()}>
        {t("download")}
      </Button>
      {dl.isError && <span className={styles.error} role="alert">{t("downloadFailed")}</span>}
    </li>
  );
}

/** Thuong luong yeu cau sua: nguoi ban tra loi + de xuat han sua, khach dong y han, nguoi ban giao lai. */
function RevisionBlock({ order, role, revision: r }: { order: Order; role: OrderRole; revision: Revision }) {
  const t = useTranslations("orders.revision");
  const locale = useLocale();
  const toast = useToast();
  const refresh = useRefreshOrder(order.orderId);
  const [response, setResponse] = useState("");
  const [deadline, setDeadline] = useState("");
  const working = order.orderStatus === "IN_PROGRESS";

  const run = useMutation({
    meta: { silent: true },
    mutationFn: ({ call }: { call: () => Promise<unknown>; done: string }) => call(),
    onSuccess: async (_x, v) => {
      toast.show({ tone: "success", message: t(v.done) });
      setResponse("");
      setDeadline("");
      await refresh();
    },
  });
  const deadlineMs = deadline ? Date.parse(deadline) : NaN;

  return (
    <div className={styles.revision}>
      <div className={styles.versionHead}>
        <RotateCcw size={14} aria-hidden="true" />
        <strong>{t("requested")}</strong>
        <span className={styles.muted}>{formatDateTime(r.requestedAt || r.createdAt, locale)}</span>
        <Badge tone={REVISION_TONE[r.status] ?? "neutral"} size="sm">{t.has(`status.${r.status}`) ? t(`status.${r.status}`) : r.status}</Badge>
      </div>
      <p className={styles.quote}>{r.reason}</p>
      {r.providerResponse && <p className={styles.reply}><strong>{t("sellerReply")}</strong> {r.providerResponse}</p>}
      <dl className={styles.miniRows}>
        {r.proposedRepairDeadline && <div><dt>{t("proposedDeadline")}</dt><dd>{formatDateTime(r.proposedRepairDeadline, locale)}</dd></div>}
        {r.agreedRepairDeadline && <div><dt>{t("agreedDeadline")}</dt><dd>{formatDateTime(r.agreedRepairDeadline, locale)}</dd></div>}
        {r.status === "OPEN" && r.responseDueAt && <div><dt>{t("replyBy")}</dt><dd>{formatDateTime(r.responseDueAt, locale)}</dd></div>}
      </dl>
      {r.supportRequired && <p className={styles.warn} role="status">{t("supportRequired")}</p>}
      {run.isError && <p className={styles.error} role="alert">{orderErrorMessage(run.error)}</p>}

      {working && role === "PROVIDER" && (r.status === "OPEN" || r.status === "RESPONDED") && (
        <div className={clsx(styles.form, styles.inset)}>
          <Textarea label={t("yourReply")} rows={3} maxLength={10000} value={response} disabled={run.isPending} onChange={(e) => setResponse(e.target.value)} />
          <Input label={t("repairDeadline")} type="datetime-local" value={deadline} disabled={run.isPending} onChange={(e) => setDeadline(e.target.value)} />
          <div className={styles.formActions}>
            <Button
              loading={run.isPending}
              disabled={!response.trim() || Number.isNaN(deadlineMs)}
              onClick={() => run.mutate({
                done: "replied",
                call: () => orderApi.respondRevision(order.orderId, r.revisionRequestId, { response: response.trim(), proposedRepairDeadline: new Date(deadlineMs).toISOString() }),
              })}
            >
              {t(r.status === "RESPONDED" ? "updateReply" : "sendReply")}
            </Button>
          </div>
        </div>
      )}
      {working && role === "CLIENT" && r.status === "RESPONDED" && r.proposedRepairDeadline && (
        <div className={styles.formActions}>
          <Button
            loading={run.isPending}
            onClick={() => run.mutate({ done: "agreed", call: () => orderApi.confirmRepairDeadline(order.orderId, r.revisionRequestId, r.proposedRepairDeadline) })}
          >
            {t("agree")}
          </Button>
        </div>
      )}
      {working && role === "PROVIDER" && r.status === "AGREED" && <p className={styles.muted}>{t("deliverAgain")}</p>}
    </div>
  );
}
