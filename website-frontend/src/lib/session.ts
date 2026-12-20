"use client";

import { useSyncExternalStore } from "react";
import { getAccessToken } from "@/marketplace/api/axiosClient";
import { hasRole } from "@/marketplace/utils/jwt";

// Token dang nhap doc tu localStorage, cap nhat khi dang nhap/dang xuat (workgo-auth-changed) hoac doi o tab khac.
const subscribe = (onChange: () => void) => {
  window.addEventListener("workgo-auth-changed", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener("workgo-auth-changed", onChange);
    window.removeEventListener("storage", onChange);
  };
};

export type Session = {
  /** false khi dang render tren server / truoc hydrate: chua biet da dang nhap chua. */
  ready: boolean;
  token: string | null;
  signedIn: boolean;
  isProvider: boolean;
};

export function useSession(): Session {
  // undefined = chua doc duoc (server), null = chua dang nhap.
  const token = useSyncExternalStore<string | null | undefined>(subscribe, getAccessToken, () => undefined);
  if (token === undefined) return { ready: false, token: null, signedIn: false, isProvider: false };
  return { ready: true, token, signedIn: !!token, isProvider: hasRole(token, "PROVIDER") };
}
