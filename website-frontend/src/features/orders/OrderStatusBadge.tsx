"use client";

import { useTranslations } from "next-intl";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import type { OrderStatus } from "./api";

const TONE: Record<OrderStatus, BadgeTone> = {
  PENDING_PROVIDER: "warning",
  PENDING_PAYMENT: "warning",
  CONFIRMED: "info",
  IN_PROGRESS: "brand",
  DELIVERED: "dark",
  COMPLETED: "success",
  CANCELLED: "neutral",
};

/** cash: don tra tien mat tai cho — CONFIRMED chua co nghia la "Da thanh toan". */
export default function OrderStatusBadge({ status, size = "sm", cash = false }: { status: OrderStatus; size?: "sm" | "md"; cash?: boolean }) {
  const t = useTranslations("orders.status");
  const known = status in TONE;
  return (
    <Badge tone={known ? TONE[status] : "neutral"} size={size} dot>
      {known ? t(cash && status === "CONFIRMED" ? "CONFIRMED_CASH" : status) : status}
    </Badge>
  );
}

export function ExecutionBadge({ type }: { type?: string }) {
  const t = useTranslations("orders");
  if (type !== "DIGITAL" && type !== "ONSITE") return null;
  return <Badge tone="neutral" size="sm">{t(type === "DIGITAL" ? "typeDigital" : "typeOnsite")}</Badge>;
}
