export type Wallet = { balance: number; outstandingFee: number; heldBalance?: number };
export type Bank = { id: string; bankCode: string; accountName: string; accountNumber: string };
type Transaction = { amount: number; createdAt: string; status: string };
export type TopUp = Transaction & {
  topUpId: string;
  topUpCode: string;
  gateway: string;
  paymentUrl?: string;
  simulated?: boolean;
  currency?: string;
};
export type Payout = Transaction & Omit<Bank, "id"> & {
  payoutId: string;
  payoutCode: string;
  verifiedBeneficiaryId: string;
};
export type Fee = Transaction & { feeAssessmentId: string; orderId: string; outstandingAmount: number };
export const TOP_UP_METHODS = ["QR", "ATM_CARD", "INTL_CARD"] as const;
export type TopUpMethod = (typeof TOP_UP_METHODS)[number];
export type DepositAttempt = { key: string; gateway: string; amount: number; paymentMethod?: TopUpMethod; topUpId?: string };
export type PayoutAttempt = { key: string; verifiedBeneficiaryId: string; amount: number };
export type Escrow = {
  status: string;
  heldAmount: number;
  releasedAmount?: number;
  refundedAmount?: number;
};

export const maskedBank = (bank: Pick<Bank, "bankCode" | "accountNumber">) =>
  bank.bankCode + " •• " + bank.accountNumber.slice(-4);

export const simulated = (row: TopUp) =>
  row.gateway === "MOCK" || row.simulated === true || row.currency === "TEST_VND";

export function paymentLink(row: TopUp) {
  if (simulated(row) || !row.paymentUrl || row.status !== "PENDING") return;
  try {
    const url = new URL(row.paymentUrl);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {
    // Keep showing the server status if the gateway did not return a usable URL.
  }
}

export function statusGroup(status: string) {
  switch (status) {
    case "SUCCEEDED": case "PAID": case "COLLECTED": return "success";
    case "FAILED": return "failed";
    case "CANCELLED": case "WAIVED": return "cancelled";
    case "UNKNOWN": return "unknown";
    default: return "pending";
  }
}

export function heldAmount(row: Escrow) {
  if (!["HOLDING", "FROZEN", "PARTIALLY_REFUNDED"].includes(row.status)) return 0;
  return Math.max(0, row.heldAmount - (row.releasedAmount ?? 0) - (row.refundedAmount ?? 0));
}

// Match PayoutService: midnight in Vietnam, only cancelled requests free up the cap.
const vietnamDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
export function payoutError(amount: number, wallet: Wallet, history: Payout[], now = new Date()) {
  if (!Number.isSafeInteger(amount) || amount < 50_000) return "minimum";
  if (wallet.outstandingFee > 0) return "hasDebt";
  const today = vietnamDay.format(now);
  const used = history.reduce((sum, row) => {
    const time = Date.parse(row.createdAt);
    return row.status !== "CANCELLED" && Number.isFinite(time) && vietnamDay.format(time) === today
      ? sum + Number(row.amount) : sum;
  }, 0);
  if (amount + used > 5_000_000) return "dailyLimit";
  if (amount > wallet.balance) return "insufficient";
}

export function readDeposit(key: string): DepositAttempt | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null");
    return value?.key && Number.isSafeInteger(value.amount) && ["VNPAY", "MOMO", "MOCK"].includes(value.gateway)
      && (value.paymentMethod === undefined || TOP_UP_METHODS.includes(value.paymentMethod))
      && (!value.topUpId || typeof value.topUpId === "string") ? value : null;
  } catch { return null; }
}

// Lan gui truoc chua luu phuong thuc nghia la QR. Doi so tien / cong / phuong thuc thi phai dung khoa moi.
export function reusableAttempt(previous: DepositAttempt | null, next: Omit<DepositAttempt, "key" | "topUpId">) {
  return previous && previous.amount === next.amount && previous.gateway === next.gateway
    && (previous.paymentMethod ?? "QR") === (next.paymentMethod ?? "QR") ? previous : null;
}

// Loi hoac du lieu la: quay ve VNPAY. Danh sach rong nghia la tam thoi khong nap duoc.
export function topUpGateways(list: unknown, mockEnabled: boolean): string[] {
  if (!Array.isArray(list)) return ["VNPAY"];
  const known = mockEnabled ? ["VNPAY", "MOMO", "MOCK"] : ["VNPAY", "MOMO"];
  return list.filter((value): value is string => known.includes(value));
}

export const TOP_UP_SYNC_INTERVAL_MS = 12_000;

/**
 * Doc trang thai lenh nap: lenh con cho thi hoi cong (sync) luc vua mo trang, sau do toi da moi 12 giay
 * hoac khi bam kiem tra; con lai chi GET. Sync loi thi quay ve GET.
 */
export function topUpReader(get: () => Promise<TopUp>, sync: () => Promise<TopUp>, now: () => number = Date.now) {
  let known: TopUp | undefined;
  let syncedAt = -Infinity;
  return async (force = false) => {
    const current = known ?? await get();
    if ((current.status === "PENDING" || current.status === "UNKNOWN")
        && (force || now() - syncedAt >= TOP_UP_SYNC_INTERVAL_MS)) {
      syncedAt = now();
      try { return (known = await sync()); } catch { /* GET ben duoi */ }
    }
    return (known = known ? await get() : current);
  };
}

export function readPayout(key: string): PayoutAttempt | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null");
    return value?.key && Number.isSafeInteger(value.amount) && typeof value.verifiedBeneficiaryId === "string" ? value : null;
  } catch { return null; }
}

// Fail before sending money if the browser cannot retain the replay key across a reload.
export function saveAttempt(key: string, value: DepositAttempt | PayoutAttempt) {
  sessionStorage.setItem(key, JSON.stringify(value));
}

export function clearAttempt(key: string, expectedKey: string) {
  try {
    if (JSON.parse(sessionStorage.getItem(key) ?? "null")?.key === expectedKey) sessionStorage.removeItem(key);
  } catch { /* A retained request is safe to look up again. */ }
}

// Only errors known to occur before TopUpService reserves the UNKNOWN row may discard the replay key.
const PRE_RESERVE_TOPUP_CODES = new Set([1004, 1005, 1007, 1008, 3004, 3007, 3011, 3012, 3014, 3502, 3505]);
export function shouldClearTopUpAttempt(err: { code?: number; status?: number }) {
  if (err.code != null) return PRE_RESERVE_TOPUP_CODES.has(err.code);
  return err.status === 400 || err.status === 422;
}

// Pre-save payout rejections (including 3708 PAYOUT_RESTRICTED) never insert a WalletPayout row.
// 3706 means the key was already bound to another payload and cannot succeed on retry.
const CLEARABLE_PAYOUT_CODES = new Set([3402, 3701, 3702, 3703, 3706, 3708]);
export function shouldClearPayoutAttempt(err: { code?: number; status?: number }) {
  return err.status === 400 || err.status === 422 || (err.code != null && CLEARABLE_PAYOUT_CODES.has(err.code));
}
