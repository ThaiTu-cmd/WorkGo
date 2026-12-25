"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useToast } from "@/components/ui/Toast";
import { getAccessToken, refreshSession } from "@/marketplace/api/axiosClient";
import { decodeToken, hasRole } from "@/marketplace/utils/jwt";
import { apiErrorMessage, classifyApiError, type ApiErrorKind } from "./errors";
import { createQueryClient, subscribeApiErrors } from "./queryClient";

// Cung mot loai loi he thong chi bao 1 lan trong khoang nay.
const DEDUPE_MS = 8000;

const accountOf = (token: string | null) => {
  const claims = decodeToken(token);
  return claims?.userId || claims?.sub || null;
};

const roleSignatureOf = (token: string | null) => {
  const claims = decodeToken(token);
  if (!claims) return "";
  const scope = String(claims.scope || "").trim().split(/\s+/).filter(Boolean).sort().join(" ");
  return `${scope}|${claims.providerId || ""}`;
};

export function ApiProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const t = useTranslations("apiErrors");
  const lastShown = useRef<Partial<Record<ApiErrorKind, number>>>({});
  const [client] = useState(createQueryClient);

  useEffect(() =>
    subscribeApiErrors(client, (error, source, meta) => {
      if (meta?.silent) return;
      const { kind } = classifyApiError(error);
      const systemWide = kind === "network" || kind === "unauthorized" || kind === "server";
      if (source === "query" && !systemWide && !meta?.errorToast) return;

      if (systemWide) {
        const now = Date.now();
        if (now - (lastShown.current[kind] ?? 0) < DEDUPE_MS) return;
        lastShown.current[kind] = now;
      }

      if (kind === "unauthorized") {
        toast.show({ tone: "warning", title: t("sessionExpiredTitle"), message: t("unauthorized") });
        return;
      }
      if (kind === "network") {
        toast.show({ tone: "danger", title: t("networkTitle"), message: t("network") });
        return;
      }
      toast.show({ tone: "danger", message: apiErrorMessage(error, (k) => t(k)) });
    }), [client, toast, t]);

  // Doi tai khoan thi bo cache cu; cung tai khoan nhung doi vai tro (vi du CLIENT -> PROVIDER) thi tai lai query.
  useEffect(() => {
    let account = accountOf(getAccessToken());
    let roleSignature = roleSignatureOf(getAccessToken());
    const onAuthChanged = () => {
      const token = getAccessToken();
      const next = accountOf(token);
      const nextSignature = roleSignatureOf(token);
      if (next !== account) {
        account = next;
        roleSignature = nextSignature;
        client.clear();
        return;
      }
      if (nextSignature !== roleSignature) {
        roleSignature = nextSignature;
        void client.invalidateQueries();
      }
    };
    const onNotification = (event: Event) => {
      const item = (event as CustomEvent<{ type?: string }> | undefined)?.detail;
      if (item?.type === "PROVIDER_APPLICATION_APPROVED") {
        const token = getAccessToken();
        if (token && !hasRole(token, "PROVIDER")) {
          void refreshSession().catch(() => {});
        } else {
          void client.invalidateQueries();
        }
      }
    };
    window.addEventListener("workgo-auth-changed", onAuthChanged);
    window.addEventListener("storage", onAuthChanged);
    window.addEventListener("workgo-notification", onNotification);
    return () => {
      window.removeEventListener("workgo-auth-changed", onAuthChanged);
      window.removeEventListener("storage", onAuthChanged);
      window.removeEventListener("workgo-notification", onNotification);
    };
  }, [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
