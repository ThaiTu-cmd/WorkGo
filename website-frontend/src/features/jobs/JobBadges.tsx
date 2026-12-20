"use client";

import { useTranslations } from "next-intl";
import { Badge, type BadgeTone } from "@/components/ui/Badge";

const JOB_TONE: Record<string, BadgeTone> = { OPEN: "success", PAUSED: "warning", CLOSED: "neutral", CANCELLED: "danger", EXPIRED: "neutral" };
const APP_TONE: Record<string, BadgeTone> = { PENDING: "warning", ACCEPTED: "success", REJECTED: "danger", WITHDRAWN: "neutral" };
const JOB_STATUSES = Object.keys(JOB_TONE);
const APP_STATUSES = Object.keys(APP_TONE);

export function JobStatusBadge({ status }: { status: string }) {
  const t = useTranslations("jobs");
  return <Badge tone={JOB_TONE[status] ?? "neutral"} dot>{JOB_STATUSES.includes(status) ? t(`status_${status}`) : status}</Badge>;
}

export function ApplicationStatusBadge({ status }: { status: string }) {
  const t = useTranslations("jobs");
  return <Badge tone={APP_TONE[status] ?? "neutral"} dot>{APP_STATUSES.includes(status) ? t(`app_${status}`) : status}</Badge>;
}

export function JobTypeBadge({ type }: { type: string }) {
  const t = useTranslations("catalog");
  return <Badge tone="info" size="sm">{t(type === "ONSITE" ? "typeOnsite" : "typeOnline")}</Badge>;
}
