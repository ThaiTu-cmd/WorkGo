import { clientMessage } from '../i18n/clientMessages.js';
import axiosClient from './axiosClient.js';

export const newIdempotencyKey = () => {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  } catch {
    // insecure context: fall through
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

// order-service endpoints via gateway (/api/v1/order/**).
export const orderApi = {
  listPreviews: (id) => axiosClient.get(`/order/orders/${encodeURIComponent(id)}/previews`),
  getPreview: (id, previewId) => axiosClient.get(`/order/orders/${encodeURIComponent(id)}/previews/${encodeURIComponent(previewId)}`),
  requestPreview: (id, body) => axiosClient.post(`/order/orders/${encodeURIComponent(id)}/previews`, body),
  commandPreview: (id, previewId, body) => axiosClient.post(`/order/orders/${encodeURIComponent(id)}/previews/${encodeURIComponent(previewId)}/commands`, body),
  createPreviewRoom: (id, previewId, expectedVersion) => axiosClient.post(`/order/orders/${encodeURIComponent(id)}/previews/${encodeURIComponent(previewId)}/room`, { expectedVersion }),
  reconcilePreviewRoom: (id, previewId, expectedVersion, spaceName) => axiosClient.post(`/order/orders/${encodeURIComponent(id)}/previews/${encodeURIComponent(previewId)}/room/reconcile`, { expectedVersion, spaceName }),
  startMeetAuthorization: () => axiosClient.post('/order/meet/authorization'),
  completeMeetAuthorization: (state, code) => axiosClient.post('/order/meet/authorization/complete', { state, code }),
  disconnectMeetAuthorization: () => axiosClient.delete('/order/meet/authorization'),
  getTimer: (id) => axiosClient.get(`/order/orders/${encodeURIComponent(id)}/timer`),
  extendTimer: (id, expectedVersion, reason) => axiosClient.post(`/order/orders/${encodeURIComponent(id)}/timer/extension`, { expectedVersion, reason }),
  getLateness: (id) => axiosClient.get(`/order/orders/${encodeURIComponent(id)}/lateness`),
  submitLateProgress: (id, body) => axiosClient.post(`/order/orders/${encodeURIComponent(id)}/lateness/progress`, body),
  submitLateExplanation: (id, body) => axiosClient.post(`/order/orders/${encodeURIComponent(id)}/lateness/explanation`, body),
  getRewardQuote: (body) => axiosClient.post('/order/orders/reward-quote',body),
  getAmendmentRewardQuote: (id,amendmentId) => axiosClient.get(`/order/orders/${encodeURIComponent(id)}/amendments/${encodeURIComponent(amendmentId)}/reward-quote`),
  getOrderRewardQuote: (id) => axiosClient.get(`/order/orders/${encodeURIComponent(id)}/reward-quote`),
  // roleName: 'CLIENT' | 'PROVIDER' — which side of the order the caller is on.
  getMyOrders: (roleName, page = 0, size = 10, status) =>
    axiosClient.get('/order/orders', { params: { roleName, page, size, ...(status ? { status } : {}) } }),

  // OrderDetailResponse { order, items: OrderItemResponse[], snapshot, execution }.
  // snapshot.requirementValues holds what the client sent for a DIGITAL order.
  getOrder: (orderId) => axiosClient.get(`/order/orders/${orderId}`),
  getWorkspaceOrder: async (orderId) => {
    const res = await orderApi.getOrder(orderId);
    const order = res?.result?.order;
    if (!order || order.orderId !== orderId) throw new Error(clientMessage('c36c9df820d'));
    return order;
  },

  getOrderHistory: (orderId, page = 0, size = 10) =>
    axiosClient.get(`/order/orders/${orderId}/history`, { params: { page, size } }),

  getAgreement: (orderId) => axiosClient.get(`/order/orders/${orderId}/agreement`),
  getInputs: (orderId) => axiosClient.get(`/order/orders/${orderId}/inputs`),
  proposeInputs: (orderId, body) => axiosClient.post(`/order/orders/${orderId}/inputs`, body),
  confirmInputs: (orderId, body) => axiosClient.post(`/order/orders/${orderId}/inputs/confirm`, body),
  submitInputs: (orderId, body) => axiosClient.post(`/order/orders/${orderId}/inputs/submit`, body),
  reviewInputs: (orderId, body) => axiosClient.post(`/order/orders/${orderId}/inputs/review`, body),
  getAmendments: (orderId) => axiosClient.get(`/order/orders/${orderId}/amendments`),
  proposeAmendment: (orderId, body) => axiosClient.post(`/order/orders/${orderId}/amendments`, body),
  respondAmendment: (orderId, amendmentId, action) =>
    axiosClient.post(`/order/orders/${orderId}/amendments/${amendmentId}/${action}`),

  uploadFile: (orderId, context, file) => {
    const body = new FormData();
    body.set('context', context);
    body.set('file', file);
    return axiosClient.post(`/order/orders/${orderId}/files`, body);
  },
  downloadFile: async (orderId, fileId) => {
    const { result } = await axiosClient.get(`/order/orders/${orderId}/files/${fileId}/download-url`);
    if (!result?.url?.startsWith(`/orders/files/${fileId}/content?`)) throw new Error();
    return axiosClient.get(`/order${result.url}`, { responseType: 'blob' });
  },

  // ExecutionResponse { executionType, startedAt, deliveredAt, completedAt,
  //   digital: { status, deadlineAt, revisionLimit, revisionsUsed, requirementSubmittedAt },
  //   onsite:  { status, addressSnapshot, scheduledStart, scheduledEnd, bookingSlotId, ... } }
  getExecution: (orderId) => axiosClient.get(`/order/orders/${orderId}/execution`),

  // body: { serviceId, packageId, addonIds } — pricing is computed server-side.
  // ONSITE also needs { bookingSlotId, address }; order-service holds the slot itself.
  createOrder: (body, idempotencyKey = newIdempotencyKey()) =>
    axiosClient.post('/order/orders', body, {
      headers: { 'Idempotency-Key': idempotencyKey },
    }),
  acceptOrder: (orderId) => axiosClient.post(`/order/orders/${encodeURIComponent(orderId)}/accept`),

  // Payment goes through payment-service (see paymentApi.js); once it succeeds,
  // payment-service confirms the order here (PENDING_PAYMENT → CONFIRMED).

  // ONSITE, client only, while CONFIRMED: CheckinCodeResponse { orderId, checkinCode, scheduledStart }.
  // Error 3020 until the payment has reached order-service.
  getCheckinCode: (orderId) => axiosClient.get(`/order/orders/onsite/${orderId}/checkin-code`),

  // ONSITE flow. Provider: checkin (CONFIRMED → IN_PROGRESS, needs the client's code),
  // complete (IN_PROGRESS → DELIVERED, needs an AFTER evidence). Client: accept (→ COMPLETED).
  checkin: (orderId, code) => axiosClient.post(`/order/orders/onsite/${orderId}/checkin`, { code }),
  completeOnsite: (orderId) => axiosClient.post(`/order/orders/onsite/${orderId}/complete`),
  acceptOnsite: (orderId) => axiosClient.post(`/order/orders/onsite/${orderId}/accept`),
  confirmCashReceived: (orderId, amount) => axiosClient.post(`/order/orders/onsite/${orderId}/cash-received`, {amount}),
  recordCashPaid: (orderId, amount) => axiosClient.post(`/order/orders/onsite/${orderId}/cash-paid`, {amount}),

  // DIGITAL flow. Client sends requirements (CONFIRMED → IN_PROGRESS), then on the
  // latest delivery either asks for a revision (DELIVERED → IN_PROGRESS) or accepts it
  // (DELIVERED → COMPLETED); provider submits deliveries (IN_PROGRESS → DELIVERED).
  // An unanswered DELIVERED order auto-completes after 72 hours.
  submitRequirements: (orderId, values) =>
    axiosClient.post(`/order/orders/digital/${orderId}/requirements`, { values }),

  // body: { message, files: [{ fileId }] }
  submitDelivery: (orderId, body) => axiosClient.post(`/order/orders/digital/${orderId}/submissions`, body),

  // DeliveryPackageResponse[] newest version first:
  //   { deliveryPackageId, versionNo, message, status, deliveredAt, files: [...] }
  getDeliveries: (orderId) => axiosClient.get(`/order/orders/digital/${orderId}/submissions`),

  requestRevision: (orderId, body) =>
    axiosClient.post(`/order/orders/digital/${orderId}/revisions`, body),
  respondRevision: (orderId, revisionId, body) =>
    axiosClient.post(`/order/orders/digital/${orderId}/revisions/${revisionId}/respond`, body),
  confirmRepairDeadline: (orderId, revisionId, proposedRepairDeadline) =>
    axiosClient.post(`/order/orders/digital/${orderId}/revisions/${revisionId}/confirm-deadline`, { proposedRepairDeadline }),

  // RevisionRequestResponse[] newest first: { revisionRequestId, deliveryPackageId, reason, status, createdAt, resolvedAt }
  getRevisions: (orderId) => axiosClient.get(`/order/orders/digital/${orderId}/revisions`),

  acceptDigital: (orderId) => axiosClient.post(`/order/orders/digital/${orderId}/accept`),

  // Unpaid orders cancel at once (AUTO_APPROVED); paid ones wait for the other side.
  // body: { reasonCode, note, expectedAttemptId? }
  cancelOrder: (orderId, body, idempotencyKey) =>
    axiosClient.post(
      `/order/orders/${orderId}/cancel`,
      body,
      idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined,
    ),

  // body: { accept }
  respondCancellation: (orderId, body) => axiosClient.post(`/order/orders/${orderId}/cancel/respond`, body),

  // CancellationRequestResponse { status, requestedByRole, reasonCode, note, refundPercent, createdAt, ... }
  getCancellation: (orderId) => axiosClient.get(`/order/orders/${orderId}/cancellation`),

  // Work evidence (BEFORE / AFTER photos of an ONSITE order)
  createEvidence: (orderId, body) => axiosClient.post(`/order/orders/${orderId}/evidence`, body),
  getEvidence: (orderId, params) => axiosClient.get(`/order/orders/${orderId}/evidence`, { params }),
};

export const ORDERABLE_EXECUTION_TYPES = ['DIGITAL', 'ONSITE'];
export const isOrderable = (executionType) => ORDERABLE_EXECUTION_TYPES.includes(executionType);
export const NOT_ORDERABLE_MESSAGE =
  clientMessage('c85fc7cc51d');

// order-service error codes of the execution flows → messages the user can act on.
const ERROR_MESSAGES = {
  get 1008(){ return clientMessage('cd00dda2503'); },
  get 2002(){ return clientMessage('cb52a9e61bd'); },
  get 2004(){ return clientMessage('ccc0f87e45a'); },
  get 2005(){ return clientMessage('cfd9098ba48'); },
  get 2020(){ return clientMessage('c40eb7529be'); },
  get 3001(){ return clientMessage('c4da481d583'); },
  get 3002(){ return clientMessage('cb53bea919d'); },
  get 3003(){ return clientMessage('cd18ab8e087'); },
  get 3004(){ return clientMessage('cb73112b43e'); },
  get 3005(){ return clientMessage('c5ddd4c9fc8'); },
  get 3006(){ return clientMessage('c8603997289'); },
  get 3007(){ return clientMessage('c8c25b0aafc'); },
  get 3008(){ return clientMessage('ce31b784382'); },
  get 3009(){ return clientMessage('c938670907e'); },
  get 3010(){ return clientMessage('c342b0931e7'); },
  get 3011(){ return clientMessage('ca5b13ce750'); },
  get 3012(){ return clientMessage('c6084b1ef00'); },
  get 3013(){ return clientMessage('ccf95734f2c'); },
  get 3014(){ return clientMessage('c86b0b239c3'); },
  get 3015(){ return clientMessage('c1a55396618'); },
  get 3016(){ return clientMessage('c30998f6bf7'); },
  get 3017(){ return clientMessage('ce28100ae2b'); },
  get 3018(){ return clientMessage('c1449b66265'); },
  get 3019(){ return clientMessage('c309c88a898'); },
  get 3020(){ return clientMessage('ccf445a15cd'); },
  get 3021(){ return clientMessage('c6e0262c25a'); },
  get 3022(){ return clientMessage('cfc6313ce2b'); },
  get 3023(){ return clientMessage('cdb085d90e6'); },
  get 3024(){ return clientMessage('c1eb628e7ca'); },
  get 3068(){ return clientMessage('orderCancelDispute'); },
  get 3069(){ return clientMessage('orderCancelTrustDown'); },
  get 3072(){ return clientMessage('orderCancelKeyInvalid'); },
  get 3073(){ return clientMessage('orderCancelKeyConflict'); },
};

export const orderErrorMessage = (err) =>
  ERROR_MESSAGES[err?.code] || err?.message || clientMessage('c1adf154292');

export default orderApi;
