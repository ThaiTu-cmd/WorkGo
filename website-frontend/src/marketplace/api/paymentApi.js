import { clientMessage } from '../i18n/clientMessages.js';
import axiosClient from './axiosClient.js';

// payment-service endpoints via gateway (/api/v1/payment/**).
// Orders are paid from the WorkGo wallet. Legacy gateway receipts remain readable.

// Mirrors order-service `order.payment-timeout-minutes`: an unpaid order is
// cancelled (and its booking slot released) this long after it was created.
export const ORDER_PAYMENT_TIMEOUT_MINUTES = 30;
export const TOP_UP_MINIMUM_VND = 10_000;

// The server owns the deadline. Older orders only have the start of the payment window.
export function orderPaymentDeadline(order) {
  if (order.payableUntil && Number.isFinite(Date.parse(order.payableUntil))) return order.payableUntil;
  const start = Date.parse(order.providerAcceptedAt || order.createdAt || order.placedAt);
  return Number.isFinite(start) ? new Date(start + ORDER_PAYMENT_TIMEOUT_MINUTES * 60_000).toISOString() : null;
}

export const PAYMENT_WAITING_STATUSES = ['INITIATED', 'PENDING'];
export const isPaymentWaiting = (payment) => PAYMENT_WAITING_STATUSES.includes(payment?.status);

export const newIdempotencyKey = () => {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  } catch {
    // insecure context: fall through
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

export const paymentApi = {
  getPayment: (paymentId) => axiosClient.get(`/payment/payments/${paymentId}`),

  getPaymentsOfOrder: (orderId) => axiosClient.get('/payment/payments', { params: { orderId } }),

  // EscrowAccountResponse { status: HOLDING|RELEASED|REFUNDED|…, heldAmount, releasedAmount, refundedAmount, … }
  getEscrow: (orderId) => axiosClient.get(`/payment/escrows/orders/${orderId}`),

  // DEV ONLY (payment-service profile "dev"): settle a MOCK payment as the gateway would.
  simulateMockPayment: (paymentCode, success) =>
    axiosClient.post(`/payment/dev/payments/${paymentCode}/${success ? 'success' : 'fail'}`),

  simulateMockTopUp: (topUpCode, success) =>
    axiosClient.post(`/payment/dev/payments/top-ups/${topUpCode}/${success ? 'success' : 'fail'}`),

  payOrderWithWallet: (orderId) => axiosClient.post(`/payment/wallet/orders/${orderId}/pay`),

  getCurrentFeePolicy: () => axiosClient.get('/payment/fee-policies/current'),

  // Wallet & Top-up endpoints (FE-10 / Việc 20, 22, 30, 37)
  getWallet: () => axiosClient.get('/payment/wallet'),

  // Chi cac cong server da cau hinh, vd. ["VNPAY"].
  getTopUpGateways: () => axiosClient.get('/payment/wallet/top-up-gateways'),

  // Server hoi thang cong thanh toan roi tra trang thai moi nhat (khi IPN chua ve).
  syncTopUp: (topUpId) => axiosClient.post(`/payment/wallet/top-ups/${encodeURIComponent(topUpId)}/sync`),

  getTopUps: () => axiosClient.get('/payment/wallet/top-ups'),
  getFees: () => axiosClient.get('/payment/wallet/fees'),

  /**
   * @param {{ amount: number, gateway: string, paymentMethod?: string }} params
   * @param {string} [idempotencyKey]
   */
  createTopUp: ({ amount, gateway, paymentMethod }, idempotencyKey = newIdempotencyKey()) =>
    axiosClient.post(
      '/payment/wallet/top-ups',
      { amount, gateway, ...(paymentMethod && { paymentMethod }) },
      { headers: { 'Idempotency-Key': idempotencyKey } },
    ),

  getTopUp: (topUpId) => axiosClient.get(`/payment/wallet/top-ups/${topUpId}`),

  pollTopUpStatus: async (topUpId, { intervalMs = 1500, maxAttempts = 20 } = {}) => {
    for (let i = 0; i < maxAttempts; i++) {
      const res = await paymentApi.getTopUp(topUpId);
      const topUp = res?.result ?? res;
      if (topUp?.status && !['INITIATED', 'PENDING', 'UNKNOWN'].includes(topUp.status)) {
        return topUp;
      }
      if (i < maxAttempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, intervalMs));
      }
    }
    const finalRes = await paymentApi.getTopUp(topUpId);
    return finalRes?.result ?? finalRes;
  },

  /**
   * @param {{ amount: number, bankCode: string, accountName: string, accountNumber: string, verifiedBeneficiaryId?: string, beneficiaryEvidence?: object }} params
   * @param {string} [idempotencyKey]
   */
  requestPayout: (
    { amount, accountName, accountNumber, bankCode, verifiedBeneficiaryId, beneficiaryEvidence },
    idempotencyKey = newIdempotencyKey(),
  ) =>
    axiosClient.post(
      '/payment/wallet/payouts',
      { amount, bankCode, accountName, accountNumber, verifiedBeneficiaryId, ...(beneficiaryEvidence && {beneficiaryEvidence}) },
      { headers: { 'Idempotency-Key': idempotencyKey } },
    ),

  getPayouts: () => axiosClient.get('/payment/wallet/payouts'),
  getPayout: (payoutId) => axiosClient.get(`/payment/wallet/payouts/${encodeURIComponent(payoutId)}`),
  cancelPayout: (payoutId) => axiosClient.post(`/payment/wallet/payouts/${encodeURIComponent(payoutId)}/cancel`),
  getPayoutReceipt: (key) => axiosClient.get('/payment/wallet/payouts/receipt', { params: { key } }),
  getBeneficiaries: () => axiosClient.get('/payment/wallet/beneficiaries'),
  verifyBeneficiary: (body) => axiosClient.post('/payment/wallet/beneficiaries/verify', body),
  createBeneficiary: ({ verifiedBeneficiaryId, bankCode, accountName, accountNumber, beneficiaryEvidence }) => {
    if (!verifiedBeneficiaryId || !beneficiaryEvidence?.signature) throw new Error('Verified bank evidence is required');
    return axiosClient.post('/payment/wallet/beneficiaries', {
      verifiedBeneficiaryId, bankCode, accountName, accountNumber, beneficiaryEvidence,
    });
  },
  getCashReturn: (orderId) => axiosClient.get(`/payment/wallet/cash-returns/${encodeURIComponent(orderId)}`),
  confirmCashReturn: (decisionId,amount) => axiosClient.post(`/payment/wallet/cash-returns/${encodeURIComponent(decisionId)}/confirm`,{amount}),
};

// The MOCK gateway has no hosted page; it only exists while payment-service runs
// with the "dev" profile. Shown outside production builds unless turned off with
// NEXT_PUBLIC_ENABLE_MOCK_PAYMENT=false (or forced on with "true").
const MOCK_FLAG = process.env.NEXT_PUBLIC_ENABLE_MOCK_PAYMENT;
export const MOCK_PAYMENT_ENABLED = MOCK_FLAG ? MOCK_FLAG === 'true' : process.env.NODE_ENV !== 'production';

// payment-service error codes → messages the user can act on. Its 3xxx codes
// overlap order-service's, so keep the two maps apart.
const ERROR_MESSAGES = {
  get 1005(){ return clientMessage('c969472ff81'); },
  get 1008(){ return clientMessage('cb91451e61d'); },
  get 2001(){ return clientMessage('c0ec1a85728'); },
  get 2002(){ return clientMessage('cc79692a1d9'); },
  get 3001(){ return clientMessage('c08dac69bff'); },
  get 3002(){ return clientMessage('c6c9e2971cb'); },
  get 3003(){ return clientMessage('c217c91e3b7'); },
  get 3004(){ return clientMessage('c07f226b83a'); },
  get 3005(){ return clientMessage('c2ba24ce73d'); },
  get 3007(){ return clientMessage('cdb686fb43f'); },
  get 3009(){ return clientMessage('cbb020510f9'); },
  get 3012(){ return clientMessage('c49e357f1a4'); },
  get 3014(){ return clientMessage('c8394aa48c9'); },
  get 3015(){ return clientMessage('cb32ee93d19'); },
  get 3101(){ return clientMessage('c674997eb2f'); },
  get 3301(){ return clientMessage('c55030c101f'); },
  get 3402(){ return clientMessage('cfcb6b2cb7a'); },
  get 3501(){ return clientMessage('c768d9997a0'); },
  get 3502(){ return clientMessage('cef6564cbab'); },
  get 3503(){ return clientMessage('c1c961427be'); },
  get 3505(){ return clientMessage('cc42bc43aa3'); },
  get 3506(){ return clientMessage('c4d639208ed'); },
  get 3701(){ return clientMessage('cc6865d8735'); },
  get 3702(){ return clientMessage('ca4d0c77709'); },
  get 3703(){ return clientMessage('c7c7aefc5f8'); },
  get 3704(){ return clientMessage('c6639f97610'); },
  get 3705(){ return clientMessage('c02c3f7d847'); },
  get 3706(){ return clientMessage('c915f8d0689'); },
  get 3707(){ return clientMessage('ccd99ebc16b'); },
  get 3708(){ return clientMessage('c1646806328'); },
};

export const paymentErrorMessage = (err) =>
  ERROR_MESSAGES[err?.code] || err?.message || clientMessage('cb0795da006');

export default paymentApi;
