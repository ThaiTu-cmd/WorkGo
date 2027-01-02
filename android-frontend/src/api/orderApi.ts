import { http } from './client';
import type { RewardQuoteDto, ApiResponse, CancellationBody, CancellationDto, ExecutionDto, OrderAgreementVersion, OrderAmendment, OrderAmendmentDraft, OrderCreationRequest, OrderDelivery, OrderDetailDto, OrderDto, OrderHistoryDto, OrderRevision, OrderRole, Paged } from './types';

export type OrderTimerDto = { orderId: string; timerVersion: number; paused: boolean; resumeAt: string | null;
  remainingSeconds: number; requiresNewDelivery: boolean; extensionUsed: boolean; extensionReason: string | null };
export type LatenessDto = { orderId: string; digitalLatenessApplicable: boolean; late: boolean; deadlineAt: string | null;
  responsibleLateHours: number; projectedPenaltyPoints: number; officialProgressResponded: boolean;
  progressResponseDueAt: string | null; progressSummary: string | null; verificationOpened: boolean;
  explanationDueAt: string | null; explanationSubmitted: boolean; explanationText: string | null };
export type PreviewDto = { id: string; orderId: string; version: number; activeSlot?: number | null; requesterId: string;
  hostUserId: string; scheduleProposerId: string; status: string; scheduledAt: string; pauseActive: boolean;
  roomStatus: string; meetingUri?: string | null; spaceName?: string | null; lastError?: string | null };
export type PreviewDetailDto = { session: PreviewDto; events: { id: string; type: string; actorId?: string; note?: string; occurredAt: string }[] };

// order-service endpoints via gateway (/api/v1/order/**).
export const orderApi = {
  listPreviews: (id: string) => http.get<ApiResponse<PreviewDto[]>>(`/order/orders/${id}/previews`),
  getPreview: (id: string, previewId: string) => http.get<ApiResponse<PreviewDetailDto>>(`/order/orders/${id}/previews/${previewId}`),
  requestPreview: (id: string, body: { requestKey: string; expectedOrderVersion: number; scheduledAt: string }) => http.post<ApiResponse<PreviewDto>>(`/order/orders/${id}/previews`, body),
  commandPreview: (id: string, previewId: string, body: { expectedVersion: number; action: string; scheduledAt?: string; note?: string }) => http.post<ApiResponse<PreviewDto>>(`/order/orders/${id}/previews/${previewId}/commands`, body),
  createPreviewRoom: (id: string, previewId: string, expectedVersion: number) => http.post<ApiResponse<PreviewDto>>(`/order/orders/${id}/previews/${previewId}/room`, { expectedVersion }),
  reconcilePreviewRoom: (id: string, previewId: string, expectedVersion: number, spaceName: string) => http.post<ApiResponse<PreviewDto>>(`/order/orders/${id}/previews/${previewId}/room/reconcile`, { expectedVersion, spaceName }),
  startMeetAuthorization: () => http.post<ApiResponse<{ authorizationUrl: string }>>('/order/meet/authorization', {}),
  completeMeetAuthorization: (state: string, code: string) => http.post<ApiResponse<boolean>>('/order/meet/authorization/complete', { state, code }),
  disconnectMeetAuthorization: () => http.delete<ApiResponse<boolean>>('/order/meet/authorization'),
  getTimer: (id: string) => http.get<ApiResponse<OrderTimerDto>>(`/order/orders/${id}/timer`),
  extendTimer: (id: string, expectedVersion: number, reason: string) =>
    http.post<ApiResponse<OrderTimerDto>>(`/order/orders/${id}/timer/extension`, { expectedVersion, reason }),
  getLateness: (id: string) => http.get<ApiResponse<LatenessDto>>(`/order/orders/${id}/lateness`),
  submitLateProgress: (id: string, body: { progressSummary: string; evidenceRef: string; proposedRemedy: string; proposedRemedyAt: string }) =>
    http.post<ApiResponse<LatenessDto>>(`/order/orders/${id}/lateness/progress`, body),
  submitLateExplanation: (id: string, body: { explanationText: string; evidenceRef?: string }) =>
    http.post<ApiResponse<LatenessDto>>(`/order/orders/${id}/lateness/explanation`, body),
  getRewardQuote: (body:Pick<OrderCreationRequest,'serviceId'|'packageId'|'addonIds'>)=>http.post<ApiResponse<RewardQuoteDto>>('/order/orders/reward-quote',body),
  getAmendmentRewardQuote:(id:string,amendmentId:string)=>http.get<ApiResponse<RewardQuoteDto>>(`/order/orders/${id}/amendments/${amendmentId}/reward-quote`),
  getOrderRewardQuote: (id:string)=>http.get<ApiResponse<RewardQuoteDto>>(`/order/orders/${id}/reward-quote`),
  getInputs: (id: string) => http.get<ApiResponse<import('./types').OrderInputChecklist>>(`/order/orders/${id}/inputs`),
  proposeInputs: (id: string, body: { agreementVersion: number; requirements: string[] }) => http.post(`/order/orders/${id}/inputs`, body),
  confirmInputs: (id: string, body: { checklistVersion: number; expectedVersion: number }) => http.post(`/order/orders/${id}/inputs/confirm`, body),
  submitInputs: (id: string, body: { checklistVersion: number; expectedVersion: number; values: Record<string, string> }) => http.post(`/order/orders/${id}/inputs/submit`, body),
  reviewInputs: (id: string, body: { checklistVersion: number; expectedVersion: number; sufficient: boolean; missingReason?: string }) => http.post(`/order/orders/${id}/inputs/review`, body),
  // roleName: which side of the order the caller is on.
  getMyOrders: (roleName: OrderRole, page = 0, size = 10) =>
    http.get<Paged<OrderDto>>('/order/orders', { params: { roleName, page, size } }),

  getOrder: (orderId: string) => http.get<ApiResponse<OrderDetailDto>>(`/order/orders/${orderId}`),

  getHistory: (orderId: string) => http.get<ApiResponse<OrderHistoryDto[]> | Paged<OrderHistoryDto>>(`/order/orders/${orderId}/history`),

  getExecution: (orderId: string) => http.get<ApiResponse<ExecutionDto>>(`/order/orders/${orderId}/execution`),

  uploadFile: (orderId: string, context: 'WORK_EVIDENCE' | 'DELIVERY', body: FormData) => {
    body.append('context', context);
    return http.post<ApiResponse<{ storedFileId: string }>>(`/order/orders/${orderId}/files`, body, { timeoutMs: 120000 });
  },

  getDownloadUrl: (orderId: string, fileId: string) =>
    http.get<ApiResponse<{ url: string; expiresAt: string }>>(`/order/orders/${orderId}/files/${fileId}/download-url`),

  getDeliveries: (orderId: string) => http.get<ApiResponse<OrderDelivery[]>>(`/order/orders/digital/${orderId}/submissions`),

  submitDelivery: (orderId: string, body: { message?: string | null; files: { fileId?: string; fileUrl?: string }[] }) =>
    http.post<ApiResponse<OrderDelivery>>(`/order/orders/digital/${orderId}/submissions`, body),

  submitRequirements: (orderId: string, values: { description: string; references: string[] }) =>
    http.post<ApiResponse<void>>(`/order/orders/digital/${orderId}/requirements`, { values }),

  getRevisions: (orderId: string) => http.get<ApiResponse<OrderRevision[]>>(`/order/orders/digital/${orderId}/revisions`),

  requestRevision: (orderId: string, body: { reason: string; deliveryVersion: number; agreementVersion: number; criterionRefs: string[]; scopeChange: boolean }) =>
    http.post<ApiResponse<OrderRevision>>(`/order/orders/digital/${orderId}/revisions`, body),
  respondRevision: (orderId: string, revisionId: string, body: { response: string; proposedRepairDeadline: string }) =>
    http.post<ApiResponse<OrderRevision>>(`/order/orders/digital/${orderId}/revisions/${revisionId}/respond`, body),
  confirmRepairDeadline: (orderId: string, revisionId: string, proposedRepairDeadline: string) =>
    http.post<ApiResponse<OrderRevision>>(`/order/orders/digital/${orderId}/revisions/${revisionId}/confirm-deadline`, { proposedRepairDeadline }),

  acceptDelivery: (orderId: string) =>
    http.post<ApiResponse<ExecutionDto['digital']>>(`/order/orders/digital/${orderId}/accept`),

  getAgreement: (orderId: string) => http.get<ApiResponse<OrderAgreementVersion[]>>(`/order/orders/${orderId}/agreement`),

  getAmendments: (orderId: string) => http.get<ApiResponse<OrderAmendment[]>>(`/order/orders/${orderId}/amendments`),

  proposeAmendment: (orderId: string, body: OrderAmendmentDraft) =>
    http.post<ApiResponse<OrderAmendment>>(`/order/orders/${orderId}/amendments`, body),

  respondAmendment: (orderId: string, amendmentId: string, action: 'accept' | 'reject') =>
    http.post<ApiResponse<OrderAmendment>>(`/order/orders/${orderId}/amendments/${amendmentId}/${action}`),

  settleAmendment: (orderId: string, amendmentId: string) =>
    http.post<ApiResponse<OrderAmendment>>(`/order/orders/${orderId}/amendments/${amendmentId}/settle`),

  recordCashPaid: (orderId:string,amount:number)=>http.post<ApiResponse<NonNullable<ExecutionDto['onsite']>>>(`/order/orders/onsite/${orderId}/cash-paid`,{amount}),
  confirmCashReceived: (orderId: string, amount:number) =>
    http.post<ApiResponse<NonNullable<ExecutionDto['onsite']>>>(`/order/orders/onsite/${orderId}/cash-received`, {amount}),

  getCheckinCode: (orderId: string) =>
    http.get<ApiResponse<{ checkinCode: string }>>(`/order/orders/onsite/${orderId}/checkin-code`),

  checkInOnsite: (orderId: string, code: string) =>
    http.post<ApiResponse<NonNullable<ExecutionDto['onsite']>>>(`/order/orders/onsite/${orderId}/checkin`, { code }),

  completeOnsite: (orderId: string) =>
    http.post<ApiResponse<NonNullable<ExecutionDto['onsite']>>>(`/order/orders/onsite/${orderId}/complete`),

  acceptOnsite: (orderId: string) =>
    http.post<ApiResponse<NonNullable<ExecutionDto['onsite']>>>(`/order/orders/onsite/${orderId}/accept`),

  // Pricing is computed server-side. ONSITE requires bookingSlotId + address.
  createOrder: (body: OrderCreationRequest, idempotencyKey?: string) =>
    http.post<ApiResponse<OrderDto>>('/order/orders', body, idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {}),
  acceptOrder: (orderId: string) => http.post<ApiResponse<OrderDto>>(`/order/orders/${orderId}/accept`, {}),

  // 404 until someone asks to cancel. Answers AUTO_APPROVED for an unpaid
  // order, PENDING for a paid one until the other side responds.
  getCancellation: (orderId: string) => http.get<ApiResponse<CancellationDto>>(`/order/orders/${orderId}/cancellation`),

  cancelOrder: (orderId: string, body: CancellationBody, idempotencyKey?: string) =>
    http.post<ApiResponse<CancellationDto>>(
      `/order/orders/${orderId}/cancel`,
      body,
      idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {},
    ),

  respondCancellation: (orderId: string, body: { accept: boolean; expectedAttemptId?: string }) =>
    http.post<ApiResponse<CancellationDto>>(`/order/orders/${orderId}/cancel/respond`, body),
};
