// Estimate only. The server applies the policy attached to the order when it
// records the cancellation decision.
export function getCancelPolicy(order, role, feePolicy) {
  if (!order) return null;
  const status = order.orderStatus;
  if (role === 'PROVIDER') {
    if (status === 'PENDING_PROVIDER') return { mode: 'immediate', paid: 0, deducted: 0, refund: 0 };
    return status === 'CONFIRMED' || status === 'IN_PROGRESS' ? {
      mode: 'request', paid: order.totalAmount, deducted: 0, refund: order.totalAmount,
    } : null;
  }
  if (status === 'PENDING_PROVIDER' || status === 'PENDING_PAYMENT') return { mode: 'immediate', paid: 0, deducted: 0, refund: 0 };
  if (status === 'CONFIRMED') return { mode: 'request', paid: order.totalAmount, deducted: 0, refund: order.totalAmount };
  if (status !== 'IN_PROGRESS' || order.cancelRequest) return null;
  const rate = Number(feePolicy?.cancellationFeeRate);
  const cap = Number(feePolicy?.cancellationFeeCap);
  const amount = Number(order.totalAmount);
  if (!feePolicy || !Number.isFinite(rate) || !Number.isFinite(cap) || !Number.isFinite(amount)) {
    return { mode: 'request', paid: order.totalAmount, deducted: null, refund: null };
  }
  const deducted = Math.min(Math.round(amount * rate), cap);
  return { mode: 'request', paid: order.totalAmount, deducted, refund: amount - deducted };
}
