// Buoc nhap ma xac nhan khi dang ky. Email di qua sessionStorage, khong len URL. Khong bao gio luu mat khau.
const KEY = "workgo.verify-registration";
export const EMAIL_NOT_VERIFIED = 1095;

export type PendingVerification = {
  email: string;
  userName?: string;
  /** Vua dang ky xong: trang xac nhan tu gui ma dung 1 lan. */
  requestCode?: boolean;
  challengeId?: string;
  /** Moc thoi gian (ms) duoc gui lai ma. */
  resendAt?: number;
};

export function savePendingVerification(value: PendingVerification) {
  try { sessionStorage.setItem(KEY, JSON.stringify(value)); } catch { /* khong luu duoc thi trang xac nhan hoi lai email */ }
}

export function readPendingVerification(now = Date.now()): (PendingVerification & { resendIn: number }) | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (!value || typeof value.email !== "string") return null;
    const resendIn = Number.isFinite(value.resendAt) ? Math.min(60, Math.max(0, Math.ceil((value.resendAt - now) / 1000))) : 0;
    return { ...value, resendIn };
  } catch { return null; }
}

export function clearPendingVerification() {
  try { sessionStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}

/** Tu loi dang nhap 1095: chi dien san email khi nguoi dung go email, nguoc lai do la ten dang nhap. */
export function pendingFromLogin(identifier: string): PendingVerification {
  const value = identifier.trim();
  return value.includes("@") ? { email: value } : { email: "", userName: value };
}

export type CodeErrorKey = "rateLimited" | "network" | "unavailable" | "invalid";

/** Loi gui / xac nhan ma: tach ma sai, gioi han so lan, mat mang va dich vu loi. */
export function codeErrorKey(error: unknown): CodeErrorKey {
  const { code, status } = (error ?? {}) as { code?: unknown; status?: unknown };
  if (code === 1093 || status === 429) return "rateLimited";
  if (status === 0) return "network";
  if (code === 1092 || status === 400) return "invalid";
  return "unavailable";
}
