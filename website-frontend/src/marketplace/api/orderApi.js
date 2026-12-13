import axiosClient from './axiosClient.js';

const newIdempotencyKey = () => {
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
  getMyOrders: (roleName, page = 0, size = 10) =>
    axiosClient.get('/order/orders', { params: { roleName, page, size } }),

  // OrderDetailResponse { order, items: OrderItemResponse[], snapshot, execution }.
  // snapshot.requirementValues holds what the client sent for a DIGITAL order.
  getOrder: (orderId) => axiosClient.get(`/order/orders/${orderId}`),
  getWorkspaceOrder: async (orderId) => {
    const res = await orderApi.getOrder(orderId);
    const order = res?.result?.order;
    if (!order || order.orderId !== orderId) throw new Error('Không tìm thấy đơn hàng.');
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
  // body: { reasonCode, note }
  cancelOrder: (orderId, body) => axiosClient.post(`/order/orders/${orderId}/cancel`, body),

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
  'Hiện WorkGo chỉ hỗ trợ đặt dịch vụ online (Digital) và tại nhà (Onsite).';

// order-service error codes of the execution flows → messages the user can act on.
const ERROR_MESSAGES = {
  1008: 'Bạn không có quyền thực hiện thao tác này trên đơn.',
  2002: 'Trạng thái hiện tại của đơn không cho phép thao tác này.',
  2004: 'Thao tác này không áp dụng cho loại dịch vụ của đơn.',
  2005: 'Không thể hủy đơn ở trạng thái hiện tại.',
  2020: 'Đơn chưa có thông tin thực hiện.',
  3001: 'Vui lòng chọn khung giờ hẹn.',
  3002: 'Vui lòng chọn địa chỉ thực hiện.',
  3003: 'Mã check-in không đúng. Hãy hỏi lại khách hàng.',
  3004: 'Chưa tới giờ check-in (chỉ được check-in sớm tối đa 30 phút).',
  3005: 'Cần ít nhất một ảnh "Sau khi làm" trước khi báo hoàn thành.',
  3006: 'Yêu cầu của đơn này đã được gửi.',
  3007: 'Cần ít nhất một file bàn giao.',
  3008: 'Chưa có bản bàn giao nào.',
  3009: 'Đơn đã dùng hết lượt chỉnh sửa.',
  3010: 'Không tìm thấy khung giờ đã chọn.',
  3011: 'Khung giờ này vừa có người đặt. Vui lòng chọn khung giờ khác.',
  3012: 'Khung giờ không thuộc dịch vụ này.',
  3013: 'Khung giờ đã hết hạn giữ chỗ. Vui lòng đặt lại đơn mới.',
  3014: 'Vui lòng chọn lý do hủy.',
  3015: 'Đơn này đã có yêu cầu hủy.',
  3016: 'Đơn này chưa có yêu cầu hủy.',
  3017: 'Yêu cầu hủy này đã được xử lý.',
  3018: 'Bạn không thể tự phản hồi yêu cầu hủy của mình.',
  3019: 'Vui lòng chọn đồng ý hoặc từ chối.',
  3020: 'Mã check-in chưa sẵn sàng. Mã có sau khi thanh toán được xác nhận.',
  3021: 'Thiếu mã giao dịch thanh toán.',
  3022: 'Yêu cầu tạo đơn từ đề xuất không hợp lệ.',
  3023: 'Đề xuất này đã được tạo đơn với nội dung khác.',
  3024: 'Dịch vụ việc làm đang bận. Vui lòng thử lại sau.',
};

export const orderErrorMessage = (err) =>
  ERROR_MESSAGES[err?.code] || err?.message || 'Không thực hiện được thao tác. Vui lòng thử lại.';

export default orderApi;
