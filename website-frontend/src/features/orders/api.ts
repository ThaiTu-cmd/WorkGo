"use client";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { getAccessToken } from "@/marketplace/api/axiosClient";
import { authApi } from "@/marketplace/api/authApi";
import { evidenceApi } from "@/marketplace/api/evidenceApi";
import { pageItems } from "@/marketplace/api/adapters";
import { orderApi } from "@/marketplace/api/orderApi";
import { paymentApi } from "@/marketplace/api/paymentApi";
import { providerApi } from "@/marketplace/api/providerApi";
import { trustApi } from "@/marketplace/api/trustApi";
import { decodeToken } from "@/marketplace/utils/jwt";

// Query + kieu du lieu dung chung cho cac trang Don hang (danh sach, chi tiet, danh gia, tranh chap).

export type OrderRole = "CLIENT" | "PROVIDER";
export type OrderStatus =
  | "PENDING_PROVIDER"
  | "PENDING_PAYMENT"
  | "CONFIRMED"
  | "IN_PROGRESS"
  | "DELIVERED"
  | "COMPLETED"
  | "CANCELLED";

export type Order = {
  orderId: string;
  version?: number;
  orderNumber?: string;
  clientId?: string;
  providerId?: string;
  serviceId?: string;
  packageId?: string;
  executionType?: "DIGITAL" | "ONSITE" | string;
  title?: string;
  subtotal?: number | string;
  platformFee?: number | string;
  totalAmount?: number | string;
  providerNetAmount?: number | string;
  orderStatus: OrderStatus;
  paymentStatus?: string;
  paymentMethod?: string;
  placedAt?: string | null;
  providerAcceptedAt?: string | null;
  payableUntil?: string | null;
  confirmedAt?: string | null;
  startedAt?: string | null;
  deliveredAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  autoCompleteAt?: string | null;
  createdAt?: string | null;
};

export type OrderItem = { orderItemId: string; name: string; quantity: number; amount: number | string; itemType: string };

export type DigitalExecution = {
  status?: string;
  requirementSubmittedAt?: string | null;
  deadlineAt?: string | null;
  revisionLimit?: number | null;
  revisionsUsed?: number | null;
};
export type OnsiteExecution = {
  status?: string;
  addressSnapshot?: string | null;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  arrivedAt?: string | null;
  serviceCompletedAt?: string | null;
  clientAcceptedAt?: string | null;
  cashReceivedAt?: string | null;
  actualReceivedAmount?: number | string | null;
  clientCashPaidAt?: string | null;
  clientCashPaidAmount?: number | string | null;
};
export type Execution = {
  executionType?: string;
  startedAt?: string | null;
  deliveredAt?: string | null;
  completedAt?: string | null;
  digital?: DigitalExecution | null;
  onsite?: OnsiteExecution | null;
};

export type OrderDetail = {
  order: Order;
  items: OrderItem[];
  snapshot?: {
    serviceSnapshot?: { serviceId?: string; title?: string; description?: string } | null;
    providerSnapshot?: { providerId?: string; businessName?: string } | null;
    requirementValues?: Record<string, unknown> | null;
    executionSnapshot?: { address?: string; scheduleStart?: string; scheduleEnd?: string; autoCompleteHours?: number } | null;
  } | null;
  execution?: Execution | null;
};

export type HistoryEntry = {
  orderStatusHistoryId: string;
  fromStatus?: OrderStatus | null;
  toStatus: OrderStatus;
  roleName?: string | null;
  createdAt: string;
};

export type OrderPage = { orders: Order[]; totalPages: number; totalElements: number; currentPage: number };

export const ACTIVE_STATUSES: OrderStatus[] = ["PENDING_PROVIDER", "PENDING_PAYMENT", "CONFIRMED", "IN_PROGRESS", "DELIVERED"];

export const unwrap = <T,>(res: unknown): T | null => ((res as { result?: T })?.result ?? (res as T) ?? null);

export const orderKeys = {
  all: ["order"] as const,
  list: (role: OrderRole, page: number, status?: OrderStatus) =>
    status ? (["order", "list", role, page, status] as const) : (["order", "list", role, page] as const),
  detail: (orderId: string) => ["order", "detail", orderId] as const,
  history: (orderId: string) => ["order", "history", orderId] as const,
  sub: (orderId: string, what: string) => ["order", what, orderId] as const,
};

export const LIST_PAGE_SIZE = 20;

export function useMyOrders(role: OrderRole, page: number, status?: OrderStatus) {
  return useQuery({
    queryKey: orderKeys.list(role, page, status),
    queryFn: async (): Promise<OrderPage> => {
      const r = unwrap<{ data?: Order[]; totalPages?: number; totalElements?: number; currentPage?: number }>(
        await orderApi.getMyOrders(role, page, LIST_PAGE_SIZE, status),
      );
      return {
        orders: r?.data ?? [],
        totalPages: Math.max(1, r?.totalPages ?? 1),
        totalElements: r?.totalElements ?? 0,
        currentPage: r?.currentPage ?? page,
      };
    },
    placeholderData: keepPreviousData,
  });
}

/** GET /orders/{id}: OrderDetailResponse { order, items, snapshot, execution }. */
export function useOrderDetail(orderId: string) {
  return useQuery({
    queryKey: orderKeys.detail(orderId),
    queryFn: async () => {
      const d = unwrap<OrderDetail>(await orderApi.getOrder(orderId));
      if (!d?.order || d.order.orderId !== orderId) throw Object.assign(new Error("not found"), { status: 404 });
      return { ...d, items: d.items ?? [] };
    },
    retry: (count, err) => (err as { status?: number })?.status !== 404 && (err as { status?: number })?.status !== 403 && count < 2,
  });
}

export function useOrderHistory(orderId: string) {
  return useQuery({
    queryKey: orderKeys.history(orderId),
    queryFn: async () => unwrap<{ data?: HistoryEntry[] }>(await orderApi.getOrderHistory(orderId, 0, 50))?.data ?? [],
    meta: { silent: true },
  });
}

/** Sau mot thao tac: tai lai chi tiet, lich su, danh sach va moi thu thuoc don nay. */
export function useRefreshOrder(orderId: string) {
  const qc = useQueryClient();
  return () => {
    window.dispatchEvent(new Event("workgo-orders-changed"));
    return qc.invalidateQueries({
      predicate: (q) => q.queryKey[0] === "order" && (q.queryKey.includes(orderId) || q.queryKey[1] === "list"),
    });
  };
}

/** Ten hien thi cua provider (businessName) — public. */
export function useProviderName(providerId?: string) {
  return useQuery({
    queryKey: ["identity", "provider-name", providerId],
    queryFn: async () => unwrap<{ businessName?: string }>(await providerApi.getProvider(providerId))?.businessName ?? null,
    enabled: !!providerId,
    staleTime: 10 * 60_000,
    meta: { silent: true },
  });
}

/** Ten khach hang: provider chi xem duoc khach co don voi minh; loi thi tra null. */
export function useClientName(userId?: string, enabled = true) {
  return useQuery({
    queryKey: ["identity", "user-name", userId],
    queryFn: async () => {
      const p = unwrap<{ displayName?: string; firstName?: string; lastName?: string; fullName?: string }>(
        await authApi.getPublicUserProfile(userId),
      );
      return p?.displayName || p?.fullName || [p?.lastName, p?.firstName].filter(Boolean).join(" ") || null;
    },
    enabled: !!userId && enabled,
    staleTime: 10 * 60_000,
    retry: false,
    meta: { silent: true },
  });
}

/** Vai cua nguoi dang dang nhap trong don: providerId trong token trung providerId cua don => PROVIDER. */
export function roleInOrder(order: Pick<Order, "providerId">): OrderRole {
  const claims = decodeToken(getAccessToken()) as { providerId?: string } | null;
  return claims?.providerId && claims.providerId === order.providerId ? "PROVIDER" : "CLIENT";
}

// ---------- Dong ho phut: tinh "con bao lau" ma khong goi Date.now() trong luc render ----------
const MINUTE = 60_000;
let nowSnapshot = 0;
const readNow = () => {
  const n = Math.floor(Date.now() / MINUTE) * MINUTE;
  if (n !== nowSnapshot) nowSnapshot = n;
  return nowSnapshot;
};
const subscribeNow = (onChange: () => void) => {
  const id = window.setInterval(onChange, MINUTE / 2);
  return () => window.clearInterval(id);
};
/** Thoi diem hien tai lam tron theo phut; 0 khi render tren server. */
export function useNow(): number {
  return useSyncExternalStore(subscribeNow, readNow, () => 0);
}

// ---------- Thoa thuan, danh sach dau vao, ban giao, yeu cau sua ----------
export type Agreement = {
  versionNo: number;
  rewardQuoteRef?: string | null;
  scheduleStart?: string | null;
  scheduleEnd?: string | null;
  address?: string | null;
  clientConfirmedAt?: string | null;
  providerConfirmedAt?: string | null;
  paymentMethod?: string | null;
  policyVersion?: string | null;
  scope?: string | null;
  acceptanceCriteria?: string | null;
  inputRequirements?: string | null;
  durationDays?: number | null;
  price?: number | string | null;
};
export type InputChecklist = {
  checklistVersion: number;
  version: number;
  requirements: string; // JSON string[]
  submittedValues?: string | null; // JSON object
  submittedAt?: string | null;
  responseDueAt?: string | null;
  missingReason?: string | null;
  clientConfirmedAt?: string | null;
  acceptedAt?: string | null;
};
export type DeliveryFile = { deliveryFileId: string; storedFileId?: string | null; fileUrl?: string | null; fileName?: string | null; sizeBytes?: number | null };
export type DeliveryPackage = { deliveryPackageId: string; versionNo: number; message?: string | null; status: string; deliveredAt?: string | null; files?: DeliveryFile[] };
export type Revision = {
  revisionRequestId: string;
  deliveryPackageId?: string;
  deliveryVersion?: number | null;
  reason: string;
  status: string;
  criterionRefs?: string[] | null;
  createdAt?: string | null;
  requestedAt?: string | null;
  responseDueAt?: string | null;
  deadlineAgreementDueAt?: string | null;
  providerResponse?: string | null;
  respondedAt?: string | null;
  proposedRepairDeadline?: string | null;
  agreedRepairDeadline?: string | null;
  supportRequired?: boolean;
};

export const parseJson = <T,>(raw: string | null | undefined, fallback: T): T => {
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
};

const agreementQuery = (orderId: string) => ({
  queryKey: orderKeys.sub(orderId, "agreement"),
  queryFn: async () => unwrap<Agreement[]>(await orderApi.getAgreement(orderId)) ?? [],
  meta: { silent: true },
});

export function useAgreementVersions(orderId: string) {
  return useQuery(agreementQuery(orderId));
}

export function useAgreement(orderId: string) {
  return useQuery({ ...agreementQuery(orderId), select: (versions) => versions.at(-1) ?? null });
}

/** null = nguoi ban chua dua danh sach (loi 3051). */
export function useInputs(orderId: string) {
  return useQuery({
    queryKey: orderKeys.sub(orderId, "inputs"),
    queryFn: async () => {
      try {
        return unwrap<InputChecklist>(await orderApi.getInputs(orderId));
      } catch (err) {
        if (Number((err as { code?: unknown })?.code) === 3051) return null;
        throw err;
      }
    },
    meta: { silent: true },
  });
}

export function useDeliveries(orderId: string, enabled = true) {
  return useQuery({
    queryKey: orderKeys.sub(orderId, "deliveries"),
    queryFn: async () => unwrap<DeliveryPackage[]>(await orderApi.getDeliveries(orderId)) ?? [],
    enabled,
    meta: { silent: true },
  });
}

export function useRevisions(orderId: string, enabled = true) {
  return useQuery({
    queryKey: orderKeys.sub(orderId, "revisions"),
    queryFn: async () => unwrap<Revision[]>(await orderApi.getRevisions(orderId)) ?? [],
    enabled,
    meta: { silent: true },
  });
}

/** Tai file cua don (ban giao, bang chung) ve may: luon tai xuong, khong mo trong tab. */
export async function downloadOrderFile(orderId: string, storedFileId: string, fileName: string) {
  const blob = (await orderApi.downloadFile(orderId, storedFileId)) as unknown as Blob;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const formatBytes = (bytes?: number | null) =>
  bytes == null ? "" : bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.ceil(bytes / 1024))} KB`;

// ---------- ONSITE: ma check-in, anh bang chung, tien mat ----------
export type EvidencePhase = "BEFORE" | "DURING" | "AFTER" | "ISSUE";
export const EVIDENCE_PHASES: EvidencePhase[] = ["BEFORE", "DURING", "AFTER", "ISSUE"];
export type Evidence = {
  workEvidenceId: string;
  phase: EvidencePhase;
  storedFileId?: string | null;
  fileUrl?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  capturedAt?: string | null;
  createdAt?: string | null;
};
export type CashReturn = { decisionId: string; feeAmount: number; cashReturnDue: number; status: string };

/** Khach xem ma check-in khi don CONFIRMED (loi 3020 neu tien chua ve order-service). */
export function useCheckinCode(orderId: string, enabled: boolean) {
  return useQuery({
    queryKey: orderKeys.sub(orderId, "checkin-code"),
    queryFn: async () => unwrap<{ checkinCode?: string }>(await orderApi.getCheckinCode(orderId))?.checkinCode ?? null,
    enabled,
    retry: false,
    meta: { silent: true },
  });
}

/** Anh bang chung moi nhat o tren; ca hai ben deu doc duoc. */
export function useEvidence(orderId: string, enabled = true) {
  return useQuery({
    queryKey: orderKeys.sub(orderId, "evidence"),
    queryFn: async () => pageItems(await evidenceApi.getEvidence(orderId)) as Evidence[],
    enabled,
    meta: { silent: true },
  });
}

/** Bien nhan tra lai tien mat (don tien mat bi huy sau khi nguoi ban da nhan tien); 404 = khong co. */
export function useCashReturn(orderId: string, enabled: boolean) {
  return useQuery({
    queryKey: orderKeys.sub(orderId, "cash-return"),
    queryFn: async () => {
      try {
        return unwrap<CashReturn>(await paymentApi.getCashReturn(orderId));
      } catch (err) {
        if ((err as { status?: number })?.status === 404) return null;
        throw err;
      }
    },
    enabled,
    retry: false,
    meta: { silent: true },
  });
}

/** Anh cua don chi tai qua API co token: doi thanh object URL de hien trong <img>. */
export function useOrderImage(orderId: string, storedFileId?: string | null) {
  return useQuery({
    queryKey: ["order", "image", orderId, storedFileId],
    queryFn: async () => URL.createObjectURL((await orderApi.downloadFile(orderId, storedFileId!)) as unknown as Blob),
    enabled: !!storedFileId,
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    retry: false,
    meta: { silent: true },
  });
}

// ---------- Huy don ----------
export type CancellationStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "AUTO_APPROVED" | "AWAITING_ADMIN_DECISION" | "DECISION_LINKED";
export type Cancellation = {
  cancellationRequestId: string;
  requestedByRole: OrderRole;
  reasonCode: string;
  note?: string | null;
  status: CancellationStatus;
  refundPercent?: number | null;
  respondedBy?: string | null;
  respondedAt?: string | null;
  expiresAt?: string | null;
  attemptId?: string | null;
  requestVersion?: number | null;
  decisionId?: string | null;
  counterpartAgreed?: boolean | null;
  createdAt?: string | null;
};

/** null = don chua co yeu cau huy (loi 3016). */
export function useCancellation(orderId: string) {
  return useQuery({
    queryKey: orderKeys.sub(orderId, "cancellation"),
    queryFn: async () => {
      try {
        return unwrap<Cancellation>(await orderApi.getCancellation(orderId));
      } catch (err) {
        if (Number((err as { code?: unknown })?.code) === 3016) return null;
        throw err;
      }
    },
    meta: { silent: true },
  });
}

export const LATE_CANCEL_HOURS = 24;

/** immediate = chua tra tien; late = nguoi ban tre qua 24 gio nen khach huy thang; request = phai hoi ben kia. */
export function cancelMode(order: Pick<Order, "orderStatus" | "deliveredAt">, role: OrderRole, lateHours = 0): "immediate" | "late" | "request" | null {
  if (order.deliveredAt) return null;
  const s = order.orderStatus;
  if (s === "IN_PROGRESS" && role === "CLIENT" && lateHours >= LATE_CANCEL_HOURS) return "late";
  if (s === "PENDING_PROVIDER") return "immediate";
  if (s === "PENDING_PAYMENT") return role === "CLIENT" ? "immediate" : null;
  if (s === "CONFIRMED" || s === "IN_PROGRESS") return "request";
  return null;
}

/** Gui lai duoc khi yeu cau cu khep vi da giao bai, hoac chinh minh la ben da tu choi. */
export function canRequestAgain(c: Pick<Cancellation, "status" | "respondedBy" | "requestedByRole">, role: OrderRole) {
  return c.status === "REJECTED" && (!c.respondedBy || c.requestedByRole !== role);
}

// ---------- Danh gia (trust-service, hai chieu, an cho toi khi ca hai gui hoac het han) ----------
export type Review = { reviewId: string; rating: number; comment?: string | null; isPublished: boolean; createdAt?: string | null; publishedAt?: string | null };
export type ReviewStatus = {
  myReviewSubmitted: boolean;
  otherPartyReviewed: boolean;
  isPublished: boolean;
  reviewWindowExpiresAt?: string | null;
  myReview?: Review | null;
  otherPartyReview?: Review | null;
};

export function useReviewStatus(orderId: string, enabled = true) {
  return useQuery({
    queryKey: orderKeys.sub(orderId, "review"),
    queryFn: async () => unwrap<ReviewStatus>(await trustApi.getOrderReviewStatus(orderId)),
    enabled,
    meta: { silent: true },
  });
}

// ---------- Tranh chap (trust-service; moi don chi mot tranh chap dang mo) ----------
export type DisputeStatus = "OPEN" | "UNDER_REVIEW" | "RESOLVED_CLIENT" | "RESOLVED_PROVIDER" | "RESOLVED" | "REJECTED" | "CANCELLED" | "CLOSED";
export type Dispute = {
  disputeId: string;
  orderId: string;
  openedBy: string;
  openedByRole?: string | null;
  clientId?: string;
  providerId?: string;
  reason: string;
  description?: string | null;
  status: DisputeStatus;
  resolution?: string | null;
  createdAt?: string | null;
  resolvedAt?: string | null;
  evidenceRequest?: string | null;
  evidenceDeadline?: string | null;
  decisionSlaDueAt?: string | null;
};
export type DisputeEvidence = { id: string; originalName: string; createdAt?: string | null };
export const ACTIVE_DISPUTE: DisputeStatus[] = ["OPEN", "UNDER_REVIEW"];

/** Tranh chap moi nhat cua don (null neu chua co). */
export function useOrderDispute(orderId: string, enabled = true) {
  return useQuery({
    queryKey: orderKeys.sub(orderId, "dispute"),
    queryFn: async () => {
      const list = unwrap<Dispute[]>(await trustApi.getOrderDisputes(orderId)) ?? [];
      return [...list].sort((a, b) => Date.parse(b.createdAt ?? "") - Date.parse(a.createdAt ?? ""))[0] ?? null;
    },
    enabled,
    meta: { silent: true },
  });
}

export function useDisputeEvidence(disputeId: string | undefined) {
  return useQuery({
    queryKey: ["order", "dispute-evidence", disputeId ?? ""],
    queryFn: async () => unwrap<DisputeEvidence[]>(await trustApi.listEvidence(disputeId)) ?? [],
    enabled: !!disputeId,
    meta: { silent: true },
  });
}
