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

export default function OrderStatusBadge({ status, size = "sm" }: { status: OrderStatus; size?: "sm" | "md" }) {
  const t = useTranslations("orders.status");
  const known = status in TONE;
  return (
    <Badge tone={known ? TONE[status] : "neutral"} size={size} dot>
      {known ? t(status) : status}
    </Badge>
  );
}

export function ExecutionBadge({ type }: { type?: string }) {
  const t = useTranslations("orders");
  if (type !== "DIGITAL" && type !== "ONSITE") return null;
  return <Badge tone="neutral" size="sm">{t(type === "DIGITAL" ? "typeDigital" : "typeOnsite")}</Badge>;
}
