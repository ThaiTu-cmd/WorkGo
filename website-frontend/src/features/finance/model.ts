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
export type DepositAttempt = { key: string; gateway: string; amount: number; topUpId?: string };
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
      && (!value.topUpId || typeof value.topUpId === "string") ? value : null;
  } catch { return null; }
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
