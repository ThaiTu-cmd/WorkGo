"use client";

import { useTranslations } from "next-intl";
import { Badge, type BadgeTone } from "@/components/ui/Badge";

const TONE_MAP: Record<string, BadgeTone> = {
  ACTIVE: "success",
  VISIBLE: "success",
  APPROVED: "success",
  VERIFIED: "success",
  COMPLETED: "success",
  COMPLETE: "success",
  RESOLVED: "success",
  PAID: "success",
  RELEASED: "success",
  COLLECTED: "success",
  OPEN: "info",
  RECEIVED: "info",
  PROCESSING: "info",
  DELIVERED: "info",
  HOLDING: "info",
  CONFIRMED: "info",
  IN_PROGRESS: "info",
  PENDING: "warning",
  PENDING_PAYMENT: "warning",
  REVIEWING: "warning",
  UNDER_REVIEW: "warning",
  WAITING: "warning",
  AWAITING_USER: "warning",
  REQUESTED: "warning",
  ESCALATED: "warning",
  UNKNOWN: "warning",
  OUTSTANDING: "warning",
  PARTIALLY_COLLECTED: "warning",
  PARTIAL: "warning",
  DISPUTED: "warning",
  DISABLE: "danger",
  DISABLED: "danger",
  LOCKED: "danger",
  FAILED: "danger",
  REJECTED: "danger",
  FROZEN: "danger",
  RESTRICTED: "danger",
  REMOVED: "danger",
  SUSPENDED: "danger",
  CANCELLED: "danger",
  EXHAUSTED: "danger",
};

const KNOWN_STATUS_KEYS = new Set([
  "ACTIVE",
  "DISABLE",
  "OPEN",
  "UNDER_REVIEW",
  "PENDING",
  "REQUESTED",
  "UNKNOWN",
  "APPROVED",
  "REJECTED",
  "RESOLVED",
  "PAID",
  "FAILED",
  "PROCESSING",
  "ESCALATED",
  "RECEIVED",
  "AWAITING_USER",
  "REVIEWING",
  "WAITING",
  "VERIFIED",
  "SUSPENDED",
  "LOCKED",
  "DISABLED",
  "INACTIVE",
  "EXPIRED",
  "COMPLETE",
  "COMPLETED",
  "CANCELLED",
  "HOLDING",
  "FROZEN",
  "RELEASED",
  "RESTRICTED",
  "VISIBLE",
  "HIDDEN",
  "REMOVED",
  "DELIVERED",
  "IN_PROGRESS",
  "CONFIRMED",
  "PENDING_PAYMENT",
  "DISPUTED",
  "OUTSTANDING",
  "PARTIALLY_COLLECTED",
  "COLLECTED",
  "WAIVED",
  "PARTIAL",
  "EXHAUSTED",
]);

type Props = {
  status?: string | null;
  label?: string;
};

export function AdminStatusBadge({ status, label }: Props) {
  const t = useTranslations("admin");
  const normalized = status ? String(status) : "UNKNOWN";
  const key = normalized.toUpperCase();
  const tone: BadgeTone = TONE_MAP[key] ?? "neutral";
  const text = label ?? (KNOWN_STATUS_KEYS.has(key) ? t(`status.${key}` as "status.OPEN") : normalized);
  return (
    <Badge tone={tone} dot style={{ width: "fit-content", alignSelf: "flex-start" }}>
      {text}
    </Badge>
  );
}
