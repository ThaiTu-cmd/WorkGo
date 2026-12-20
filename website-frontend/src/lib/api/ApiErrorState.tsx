"use client";

import { useTranslations } from "next-intl";
import { ErrorState } from "@/components/ui/States";
import { apiErrorMessage, classifyApiError } from "./errors";

interface ApiErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  retrying?: boolean;
  size?: "page" | "inline";
  className?: string;
}

const TITLE_KEYS = {
  unauthorized: "titleUnauthorized",
  forbidden: "titleForbidden",
  notFound: "titleNotFound",
} as const;

/** Khung loi chuan cho query: tieu de + mo ta theo loai loi, nut thu lai khi loi tam thoi. */
export function ApiErrorState({ error, onRetry, retrying, size = "page", className }: ApiErrorStateProps) {
  const t = useTranslations("apiErrors");
  const { kind } = classifyApiError(error);
  const titleKey = TITLE_KEYS[kind as keyof typeof TITLE_KEYS];
  const transient = kind === "network" || kind === "server" || kind === "unknown";
  return (
    <ErrorState
      size={size}
      className={className}
      offline={kind === "network"}
      title={titleKey ? t(titleKey) : undefined}
      description={apiErrorMessage(error, (k) => t(k))}
      onRetry={transient ? onRetry : undefined}
      retrying={retrying}
    />
  );
}
