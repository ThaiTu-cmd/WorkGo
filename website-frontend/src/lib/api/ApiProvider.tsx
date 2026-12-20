"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useToast } from "@/components/ui/Toast";
import { getAccessToken } from "@/marketplace/api/axiosClient";
import { decodeToken } from "@/marketplace/utils/jwt";
import { apiErrorMessage, classifyApiError, type ApiErrorKind } from "./errors";
import { createQueryClient, subscribeApiErrors } from "./queryClient";

// Cung mot loai loi he thong chi bao 1 lan trong khoang nay.
const DEDUPE_MS = 8000;

const accountOf = (token: string | null) => {
  const claims = decodeToken(token);
  return claims?.userId || claims?.sub || null;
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

  // Doi tai khoan (dang nhap/dang xuat) thi bo cache cu de khong lo du lieu cua nguoi truoc.
  useEffect(() => {
    let account = accountOf(getAccessToken());
    const onAuthChanged = () => {
      const next = accountOf(getAccessToken());
      if (next === account) return;
      account = next;
      client.clear();
    };
    window.addEventListener("workgo-auth-changed", onAuthChanged);
    window.addEventListener("storage", onAuthChanged);
    return () => {
      window.removeEventListener("workgo-auth-changed", onAuthChanged);
      window.removeEventListener("storage", onAuthChanged);
    };
  }, [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
