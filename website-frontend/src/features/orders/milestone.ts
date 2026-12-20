import { ORDER_PAYMENT_TIMEOUT_MINUTES } from "@/marketplace/api/paymentApi";
import type { Order, OrderRole } from "./api";

// "Buoc tiep theo" cua mot don, theo vai: key trong namespace orders.next + tham so.
// warn = luot cua nguoi dang xem (can lam gi do).
export type Milestone = { key: string; at?: string | null; hours?: number; warn: boolean };

const HOUR = 3_600_000;

export function milestone(order: Order, role: OrderRole, now: number): Milestone {
  const me = role === "CLIENT" ? "client" : "provider";
  const onsite = order.executionType === "ONSITE";
  switch (order.orderStatus) {
    case "PENDING_PROVIDER":
      return { key: `pendingProvider_${me}`, warn: role === "PROVIDER" };
    case "PENDING_PAYMENT": {
      const start = order.providerAcceptedAt || order.createdAt || order.placedAt;
      const at = start ? new Date(Date.parse(start) + ORDER_PAYMENT_TIMEOUT_MINUTES * 60_000).toISOString() : null;
      return { key: `pendingPayment_${me}`, at, warn: role === "CLIENT" };
    }
    case "CONFIRMED":
      if (onsite) return { key: `confirmedOnsite_${me}`, warn: role === "PROVIDER" };
      return { key: `confirmedDigital_${me}`, warn: role === "CLIENT" };
    case "IN_PROGRESS":
      return { key: onsite ? `inProgressOnsite_${me}` : `inProgress_${me}`, at: order.startedAt, warn: role === "PROVIDER" };
    case "DELIVERED": {
      const left = order.autoCompleteAt && now ? Math.max(0, Math.ceil((Date.parse(order.autoCompleteAt) - now) / HOUR)) : undefined;
      return { key: onsite ? `deliveredOnsite_${me}` : `delivered_${me}`, hours: left, warn: role === "CLIENT" };
    }
    case "COMPLETED":
      return { key: "completed", at: order.completedAt, warn: false };
    case "CANCELLED":
      return { key: "cancelled", at: order.cancelledAt, warn: false };
    default:
      return { key: "unknown", warn: false };
  }
}
