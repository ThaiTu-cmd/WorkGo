"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isUnread, notificationApi, notificationTarget } from "@/marketplace/api/notificationApi";

// Query / mutation cua thong bao (communication-service qua gateway /communication/notifications).

export type NotificationItem = {
  id: string;
  type: string;
  title: string;
  content: string;
  createdAt: string;
  readAt: string | null;
  referenceType: string | null;
  referenceId: string | null;
};

export const PAGE_SIZE = 20;

/** Sau khi doc thong bao: chuong tren header va trang nay tu tai lai. `source` de ben phat khong tu tai lai hai lan. */
export const CHANGED_EVENT = "workgo-notifications-changed";

export const notificationKeys = {
  all: ["notifications"] as const,
  list: (unreadOnly: boolean) => ["notifications", "list", unreadOnly] as const,
  unread: ["notifications", "unread"] as const,
};

type PageResult = { data?: unknown; totalPages?: number; totalElements?: number };

const toItem = (raw: Record<string, unknown>): NotificationItem => ({
  id: String(raw.id),
  type: String(raw.type ?? ""),
  title: String(raw.title ?? ""),
  content: String(raw.content ?? ""),
  createdAt: String(raw.createdAt ?? ""),
  readAt: (raw.readAt as string | null | undefined) ?? null,
  referenceType: (raw.referenceType as string | null | undefined) ?? null,
  referenceId: (raw.referenceId as string | null | undefined) ?? null,
});

async function fetchPage(unreadOnly: boolean, page: number, size: number) {
  const res = (await notificationApi.listNotifications({ unreadOnly, page, size })) as { result?: PageResult };
  const p = res?.result;
  if (!p || !Array.isArray(p.data)) throw new Error("Invalid notification list response");
  return {
    items: (p.data as Record<string, unknown>[]).map(toItem),
    page,
    totalPages: Number(p.totalPages) || 0,
    totalElements: Number(p.totalElements) || 0,
  };
}

/** Danh sach thong bao, tai them tung trang. */
export function useNotificationList(unreadOnly: boolean, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: notificationKeys.list(unreadOnly),
    enabled,
    initialPageParam: 0,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
    queryFn: ({ pageParam }) => fetchPage(unreadOnly, pageParam, PAGE_SIZE),
    getNextPageParam: (last) => (last.page + 1 < last.totalPages ? last.page + 1 : undefined),
  });
}

/** So thong bao chua doc (hien tren tab va de khoa nut "Doc het"). */
export function useUnreadCount(enabled: boolean) {
  return useQuery({
    queryKey: notificationKeys.unread,
    enabled,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
    queryFn: async () => (await fetchPage(true, 0, 1)).totalElements,
  });
}

const announce = () => window.dispatchEvent(new CustomEvent(CHANGED_EVENT, { detail: { source: "page" } }));

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notificationApi.markRead(id),
    meta: { silent: true },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: notificationKeys.all });
      announce();
    },
  });
}

export function useReadAll() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => notificationApi.readAll(),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: notificationKeys.all });
      announce();
    },
  });
}

export { isUnread, notificationTarget };
export { notificationText } from "@/marketplace/api/notificationApi";
