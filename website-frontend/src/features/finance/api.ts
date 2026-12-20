import { useQuery, type QueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/session";
import { decodeToken } from "@/marketplace/utils/jwt";
import { paymentApi } from "@/marketplace/api/paymentApi";
import { orderApi } from "@/marketplace/api/orderApi";
import { heldAmount, type Escrow, type Payout, type PayoutAttempt, type Wallet } from "./model";

export function useFinanceId() {
  const { token } = useSession();
  return String(decodeToken(token)?.userId ?? "");
}

export function result<T>(response: unknown): T {
  const value = (response as { result?: T })?.result;
  if (value == null) throw new Error("Missing payment response");
  return value;
}

export function useWallet() {
  const id = useFinanceId();
  return useQuery({
    queryKey: ["payment", "wallet", id],
    queryFn: async () => {
      const wallet = result<Wallet>(await paymentApi.getWallet());
      if (!Number.isSafeInteger(wallet.balance) || !Number.isSafeInteger(wallet.outstandingFee)) {
        throw new Error("Invalid wallet response");
      }
      return wallet;
    },
    staleTime: 0,
    refetchOnWindowFocus: true,
    meta: { silent: true },
  });
}

export function refreshFunds(client: QueryClient, id: string) {
  return Promise.all([
    client.invalidateQueries({ queryKey: ["payment", "wallet"] }),
    client.invalidateQueries({ queryKey: ["finance", id, "history"] }),
  ]);
}

export function checkedPayout(response: unknown, attempt: PayoutAttempt) {
  const payout = result<Payout>(response);
  if (!payout.payoutId || payout.amount !== attempt.amount || payout.verifiedBeneficiaryId !== attempt.verifiedBeneficiaryId) {
    throw new Error("Invalid payout receipt");
  }
  return payout;
}

export async function receipt(attempt: PayoutAttempt) {
  try {
    return checkedPayout(await paymentApi.getPayoutReceipt(attempt.key), attempt);
  } catch (error) {
    if ((error as { status?: number }).status === 404) return null;
    throw error;
  }
}

type Order = { orderId: string; title?: string; orderStatus: string; paymentMethod?: string };
async function openOrders(role: string, signal: AbortSignal) {
  const orders: Order[] = [];
  for (let page = 0; ; page++) {
    signal.throwIfAborted();
    const batch = result<{ data: Order[]; totalPages: number }>(await orderApi.getMyOrders(role, page, 20));
    orders.push(...batch.data.filter(order =>
      order.paymentMethod !== "CASH" && !["PENDING_PROVIDER", "COMPLETED", "CANCELLED"].includes(order.orderStatus)));
    if (page + 1 >= (batch.totalPages ?? 1)) return orders;
  }
}

export async function loadHolds(isProvider: boolean, signal: AbortSignal) {
  const roles = isProvider ? ["CLIENT", "PROVIDER"] : ["CLIENT"];
  const orders = (await Promise.all(roles.map(role => openOrders(role, signal)))).flat();
  const unique = [...new Map(orders.map(order => [order.orderId, order])).values()];
  const holds = [];
  // The API exposes one escrow per order. Limit concurrency and stop on dialog close.
  for (let index = 0; index < unique.length; index += 4) {
    signal.throwIfAborted();
    const batch = await Promise.all(unique.slice(index, index + 4).map(async order => {
      try {
        const row = result<Escrow>(await paymentApi.getEscrow(order.orderId));
        return { ...order, amount: heldAmount(row) };
      } catch (error) {
        if ((error as { status?: number }).status === 404) return null;
        throw error;
      }
    }));
    for (const hold of batch) if (hold && hold.amount > 0) holds.push(hold);
  }
  return { holds, total: holds.reduce((sum, row) => sum + row.amount, 0) };
}
