import type { Agreement, Order, OrderRole } from "./api";

export type Amendment = {
  amendmentId: string;
  rewardQuoteRef?: string | null;
  baseVersionNo: number;
  proposedByRole: OrderRole;
  oldScope?: string | null;
  newScope?: string | null;
  oldPrice?: number | string | null;
  newPrice?: number | string | null;
  oldDurationDays?: number | null;
  newDurationDays?: number | null;
  reason: string;
  status: "PENDING" | "AWAITING_PAYMENT" | "APPLIED" | "REJECTED";
};

export const canAmend = (order: Order, current: Agreement) =>
  ["PENDING_PAYMENT", "CONFIRMED", "IN_PROGRESS"].includes(order.orderStatus) && current.inputRequirements != null;

export function amendmentActions(order: Order, role: OrderRole, current: Agreement, proposal: Amendment) {
  const active = canAmend(order, current) && current.versionNo === proposal.baseVersionNo;
  const awaiting = active && proposal.status === "AWAITING_PAYMENT" && proposal.newPrice != null && current.price != null;
  const delta = awaiting ? Number(proposal.newPrice) - Number(current.price) : 0;
  return {
    respond: active && proposal.status === "PENDING" && proposal.proposedByRole !== role,
    settle: awaiting && (delta <= 0 || role === "CLIENT"),
    waitingForClient: awaiting && delta > 0 && role !== "CLIENT",
    delta,
  };
}

export function amendmentBody(current: Agreement, fields: Record<string, string>) {
  const scope = fields.scope?.trim();
  const price = fields.price ? Number(fields.price) : undefined;
  const days = fields.days ? Number(fields.days) : undefined;
  if (price != null && (!Number.isSafeInteger(price) || price <= 0)) return null;
  if (days != null && (!Number.isInteger(days) || days <= 0 || days > 2147483647)) return null;
  const newScope = scope && scope !== current.scope ? scope : undefined;
  const newPrice = price !== Number(current.price) ? price : undefined;
  const newDurationDays = days !== current.durationDays ? days : undefined;
  if (!fields.reason.trim() || (!newScope && !newPrice && !newDurationDays)) return null;
  return { baseVersionNo: current.versionNo, newScope, newPrice, newDurationDays, reason: fields.reason.trim() };
}

// All order timestamps are displayed in Asia/Ho_Chi_Minh, including when the browser is elsewhere.
export const appointmentTime = (input: string) => Date.parse(input + "+07:00");

export function googleLink(value: string | undefined, host: "accounts.google.com" | "meet.google.com") {
  if (!value || !URL.canParse(value)) return null;
  const url = new URL(value);
  return url.origin === "https://" + host && !url.username && !url.password ? url.href : null;
}

export function orderReceipt<T extends { orderId: string }>(response: unknown, orderId: string, message: string) {
  const result = (response as { result?: T })?.result;
  if (!result || result.orderId !== orderId) throw new Error(message);
  return result;
}
