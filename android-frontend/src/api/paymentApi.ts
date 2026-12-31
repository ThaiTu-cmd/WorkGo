import { http } from './client';
import type {
  ApiResponse,
  EscrowDto,
  PaymentDto,
  WalletDto,
  FeeAssessmentDto,
  TopUpCreationRequest,
  TopUpDto,
  PayoutRequest,
  PayoutDto,
  CashReturnDto,
  PaymentGateway,
} from './types';

// payment-service endpoints via gateway (/api/v1/payment/**).
//
// Orders are paid directly from the WorkGo wallet via POST /payment/wallet/orders/{orderId}/pay.
// Legacy gateway receipts remain readable via GET /payment/payments/*.
export const paymentApi = {
  getCashReturn:(orderId:string)=>http.get<CashReturnDto>(`/payment/wallet/cash-returns/${orderId}`),
  confirmCashReturn:(decisionId:string,amount:number)=>http.post<CashReturnDto>(`/payment/wallet/cash-returns/${decisionId}/confirm`,{amount}),

  getPayment: (paymentId: string) => http.get<ApiResponse<PaymentDto>>(`/payment/payments/${paymentId}`),

  getPaymentsOfOrder: (orderId: string) => http.get<ApiResponse<PaymentDto[]>>('/payment/payments', { params: { orderId } }),

  // 404 (code 3101) until the order has been paid.
  getEscrow: (orderId: string) => http.get<ApiResponse<EscrowDto>>(`/payment/escrows/orders/${orderId}`),

  // The backend returns the existing wallet escrow when this order ID is retried.
  payOrder: (orderId: string) => http.post<ApiResponse<EscrowDto>>(`/payment/wallet/orders/${orderId}/pay`),

  // DEV ONLY (payment-service profile "dev"): settle a MOCK payment as a gateway would.
  simulateMock: (paymentCode: string, success: boolean) =>
    http.post<ApiResponse<PaymentDto>>(`/payment/dev/payments/${paymentCode}/${success ? 'success' : 'fail'}`),

  // ---- Wallet & Ledger endpoints (FE-12) ----
  getWallet: () => http.get<ApiResponse<WalletDto>>('/payment/wallet'),
  getCurrentFeePolicy: () => http.get<ApiResponse<{ cancellationFeeRate: number; cancellationFeeCap: number }>>('/payment/fee-policies/current'),

  getTopUps: () => http.get<ApiResponse<TopUpDto[]>>('/payment/wallet/top-ups'),
  getBeneficiaries: () => http.get<ApiResponse<{id:string;bankCode:string;accountName:string;accountNumber:string}[]>>('/payment/wallet/beneficiaries'),
  verifyBeneficiary: (body: {verifiedBeneficiaryId:string;bankCode:string;accountName:string;accountNumber:string}) => http.post<ApiResponse<{id:string;bankCode:string;accountName:string;accountNumber:string}>>('/payment/wallet/beneficiaries/verify', body),
  createBeneficiary: (body: { verifiedBeneficiaryId: string; bankCode: string; accountName: string; accountNumber: string; beneficiaryEvidence: Record<string, string> }) => {
    if (!body.verifiedBeneficiaryId || !body.beneficiaryEvidence?.signature) throw new Error('Verified bank evidence is required');
    return http.post<ApiResponse<{ id: string }>>('/payment/wallet/beneficiaries', body);
  },
  getPayoutReceipt: (key:string) => http.get<ApiResponse<PayoutDto>>('/payment/wallet/payouts/receipt',{params:{key}}),
  getPayouts: () => http.get<ApiResponse<PayoutDto[]>>('/payment/wallet/payouts'),
  getPayout: (payoutId: string) => http.get<ApiResponse<PayoutDto>>(`/payment/wallet/payouts/${encodeURIComponent(payoutId)}`),
  cancelPayout: (payoutId: string) => http.post<ApiResponse<PayoutDto>>(`/payment/wallet/payouts/${encodeURIComponent(payoutId)}/cancel`),
  getFees: () => http.get<ApiResponse<FeeAssessmentDto[]>>('/payment/wallet/fees'),

  createTopUp: (body: TopUpCreationRequest, idempotencyKey: string) =>
    http.post<ApiResponse<TopUpDto>>('/payment/wallet/top-ups', body, {
      headers: { 'Idempotency-Key': idempotencyKey }
    }),

  getTopUp: (topUpId: string) => http.get<ApiResponse<TopUpDto>>(`/payment/wallet/top-ups/${topUpId}`),

  // Gateways configured on the server, e.g. ['VNPAY', 'MOMO'].
  getTopUpGateways: () => http.get<ApiResponse<PaymentGateway[]>>('/payment/wallet/top-up-gateways'),

  // Asks the gateway for the latest status. Too frequent calls return the current status.
  syncTopUp: (topUpId: string) => http.post<ApiResponse<TopUpDto>>(`/payment/wallet/top-ups/${topUpId}/sync`),

  simulateMockTopUp: (topUpCode: string, success: boolean) =>
    http.post<ApiResponse<TopUpDto>>(`/payment/dev/payments/top-ups/${topUpCode}/${success ? 'success' : 'fail'}`),

  requestPayout: (body: PayoutRequest, idempotencyKey: string) =>
    http.post<ApiResponse<PayoutDto>>('/payment/wallet/payouts', body, {
      headers: { 'Idempotency-Key': idempotencyKey }
    }),
};
