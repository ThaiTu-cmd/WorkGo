"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { RouteParams } from "@/lib/routes";

// Bam logo / "Trang chu" khi da dang nhap: lan vao trang chu ke tiep khong bi chuyen sang /services.
export const HOME_INTENT_KEY = "workgo-home-intent";

export type AuthMode = "login" | "register";

export interface SiteNav {
  /** Di toi trang theo page key (bang route trong src/lib/routes.ts), co kiem tra quyen vao trang. */
  navigate: (page: string, params?: RouteParams) => void;
  /** Mo modal dang nhap / dang ky. `next`: duong dan mo tiep sau khi dang nhap. */
  openAuth: (mode: AuthMode, next?: string) => void;
}

const SiteNavContext = createContext<SiteNav | null>(null);

/** Trang moi khong biet minh dang nam trong SiteChrome (route that) hay MarketplaceShell: ca hai cung cap context nay. */
export function SiteNavProvider({ value, children }: { value: SiteNav; children: ReactNode }) {
  return <SiteNavContext.Provider value={value}>{children}</SiteNavContext.Provider>;
}

export function useSiteNav(): SiteNav {
  const ctx = useContext(SiteNavContext);
  if (!ctx) throw new Error("useSiteNav must be used inside <SiteNavProvider>");
  return ctx;
}

export function markHomeIntent() {
  try { window.sessionStorage.setItem(HOME_INTENT_KEY, "1"); } catch { /* storage bi chan */ }
}

/** Doc va xoa co "chu dong vao trang chu". */
export function takeHomeIntent(): boolean {
  try {
    const had = window.sessionStorage.getItem(HOME_INTENT_KEY) === "1";
    window.sessionStorage.removeItem(HOME_INTENT_KEY);
    return had;
  } catch {
    return false;
  }
}

// Mo hop thoai chat tu trang co route rieng: luu nguoi can chat, trang Tin nhan (trong shell) doc khi mo.
const CHAT_HANDOFF_KEY = "workgo-chat-target";

export function handOffChat(target: unknown) {
  try { window.sessionStorage.setItem(CHAT_HANDOFF_KEY, JSON.stringify(target)); } catch { /* storage bi chan */ }
}

// Shell co the mount lai ngay sau lan dau (doi key theo token) nen chua xoa ngay ma xoa sau vai giay.
export function takeChatHandoff<T>(): T | null {
  try {
    const raw = window.sessionStorage.getItem(CHAT_HANDOFF_KEY);
    if (raw) window.setTimeout(() => window.sessionStorage.removeItem(CHAT_HANDOFF_KEY), 3000);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
