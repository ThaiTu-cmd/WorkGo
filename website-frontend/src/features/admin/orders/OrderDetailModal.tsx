"use client";

import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { formatVnd } from "@/lib/format";
import adminApi from "@/marketplace/api/adminApi";
import { useAdmin } from "../AdminShell";
import { shortCode } from "../adminFilter";
import { formatAdminTimestamp } from "../components/AdminDateCell";
import { AdminDetailPair } from "../components/AdminDetailPair";
import { AdminModal } from "../components/AdminModal";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { CopyIdButton } from "../components/CopyIdButton";
import { unwrapOrderDetail } from "./orderDetailNormalizer";
import shared from "../components/AdminShared.module.css";

export type AdminOrderRow = {
  orderId: string;
  orderNumber?: string | null;
  title?: string | null;
  clientId?: string | null;
  providerId?: string | null;
  totalAmount?: number | string | null;
  executionType?: string | null;
  orderStatus: string;
  paymentStatus?: string | null;
  createdAt?: string | null;
};

type OrderHistoryItem = {
  orderStatusHistoryId?: string;
  id?: string;
  fromStatus?: string | null;
  toStatus?: string | null;
  status?: string | null;
  reason?: string | null;
  createdAt?: string | null;
};

type WorkEvidenceItem = {
  workEvidenceId: string;
  phase?: string | null;
  uploadedBy?: string | null;
  fileUrl?: string | null;
  capturedAt?: string | null;
  createdAt?: string | null;
};

type Props = {
  orderId: string | null;
  initialOrder?: AdminOrderRow | null;
  onClose: () => void;
};

export function OrderDetailModal({ orderId, initialOrder, onClose }: Props) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const { sessionKey } = useAdmin();

  const detailQuery = useQuery({
    queryKey: ["admin", sessionKey, "order-detail", orderId],
    enabled: Boolean(orderId),
    queryFn: async () => {
      const res = await adminApi.getOrder(orderId!);
      return unwrapOrderDetail<AdminOrderRow>(res?.result);
    },
  });

  const historyQuery = useQuery({
    queryKey: ["admin", sessionKey, "order-history", orderId],
    enabled: Boolean(orderId),
    queryFn: async () => {
      const res = await adminApi.getOrderHistory(orderId!, 0);
      return (res?.result?.data ?? []) as OrderHistoryItem[];
    },
  });

  const evidenceQuery = useQuery({
    queryKey: ["admin", sessionKey, "order-evidence", orderId],
    enabled: Boolean(orderId),
    queryFn: async () => {
      const res = await adminApi.getOrderEvidence(orderId!, 0);
      return (res?.result?.data ?? []) as WorkEvidenceItem[];
    },
  });

  const order = detailQuery.data?.order ?? initialOrder ?? null;
  const history = historyQuery.data ?? [];
  const evidences =
    evidenceQuery.data && evidenceQuery.data.length > 0
      ? evidenceQuery.data
      : ((detailQuery.data?.workEvidences ?? []) as WorkEvidenceItem[]);

  return (
    <AdminModal
      open={Boolean(orderId)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      wide
      title={
        orderId ? (
          <span className={shared.titleRow}>
            <span>
              {t("orders.order")} · {order?.orderNumber || shortCode("OD", orderId)}
            </span>
            <CopyIdButton value={orderId} label={t("copyId")} copiedMessage={t("copiedId")} />
          </span>
        ) : ""
      }
    >
      {orderId && (
        <div className={shared.modalGrid}>
          <div className={shared.stack}>
            {order && (
              <div className={shared.summary}>
                <div className={shared.choiceRow}>
                  <AdminStatusBadge status={order.orderStatus} />
                  {order.paymentStatus && <AdminStatusBadge status={order.paymentStatus} />}
                </div>
                <h2>{order.title || order.orderNumber || shortCode("OD", orderId)}</h2>
                <div className={shared.pairs}>
                  <AdminDetailPair
                    label={t("orders.client")}
                    value={order.clientId ? shortCode("US", order.clientId) : t("common.missing")}
                  />
                  <AdminDetailPair
                    label={t("orders.provider")}
                    value={order.providerId ? shortCode("PR", order.providerId) : t("common.missing")}
                  />
                  <AdminDetailPair label={t("orders.type")} value={order.executionType || t("common.missing")} />
                  <AdminDetailPair label={t("orders.amount")} value={formatVnd(order.totalAmount ?? 0, locale)} />
                  <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(order.createdAt, locale)} />
                </div>
              </div>
            )}

            <section className={shared.stack}>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>{t("orders.history")}</h3>
              {history.length === 0 ? (
                <small style={{ color: "var(--ink-soft)" }}>{t("common.missing")}</small>
              ) : (
                <ol className={shared.timeline}>
                  {history.map((item, idx) => (
                    <li key={item.orderStatusHistoryId ?? item.id ?? idx}>
                      <strong>
                        {item.fromStatus ? `${item.fromStatus} → ` : ""}
                        {item.toStatus ?? item.status ?? "—"}
                      </strong>
                      {item.reason && <div style={{ fontSize: 13 }}>{item.reason}</div>}
                      <small>{formatAdminTimestamp(item.createdAt, locale)}</small>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          <div className={shared.stack}>
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>{t("orders.deliveryHistory")}</h3>
            {evidenceQuery.isPending ? (
              <small style={{ color: "var(--ink-soft)" }}>{t("providers.loadingDoc")}</small>
            ) : evidences.length === 0 ? (
              <p className={shared.notice}>{t("orders.noEvidence")}</p>
            ) : (
              <ol className={shared.timeline}>
                {evidences.map((item) => (
                  <li key={item.workEvidenceId}>
                    <strong>{item.phase || "EVIDENCE"}</strong>
                    <small>
                      {item.uploadedBy ? shortCode("US", item.uploadedBy) : t("common.missing")} ·{" "}
                      {formatAdminTimestamp(item.capturedAt ?? item.createdAt, locale)}
                    </small>
                    {item.fileUrl && (
                      <a className={shared.inlineLink} href={item.fileUrl} target="_blank" rel="noreferrer">
                        {shortCode("EV", item.workEvidenceId)}
                      </a>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}
    </AdminModal>
  );
}
