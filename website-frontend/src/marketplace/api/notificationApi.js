import axiosClient from './axiosClient.js';

export const isUnread = (item) => !item.readAt;

// Backend notification `type` values mapped to i18n keys under the
// `notifications` namespace. A missing content key means the backend content
// is dynamic (admin note, payout/report status) and must be shown verbatim.
const TYPE_TEXT = {
  ORDER_PROVIDER_ACCEPTED: { title: 'orderAcceptedTitle', content: 'orderAcceptedContent' },
  ORDER_CANCEL_REQUESTED: { title: 'orderCancelRequestedTitle', content: 'orderCancelRequestedContent' },
  ORDER_CANCEL_REMINDER: { title: 'orderCancelReminderTitle', content: 'orderCancelReminderContent' },
  ORDER_CANCEL_EXPIRED: { title: 'orderCancelExpiredTitle', content: 'orderCancelExpiredContent' },

  // Order lifecycle (order-service)
  ORDER_CREATED: { title: 'orderCreatedTitle', content: 'orderCreatedContent' },
  ORDER_PAYMENT_CONFIRMED: { title: 'orderPaymentConfirmedTitle', content: 'orderPaymentConfirmedContent' },
  ORDER_CANCELLED: { title: 'orderCancelledTitle', content: 'orderCancelledContent' },
  ORDER_DELIVERED: { title: 'orderDeliveredTitle', content: 'orderDeliveredContent' },
  ORDER_IN_PROGRESS: { title: 'orderInProgressTitle', content: 'orderInProgressContent' },
  ORDER_REVISION_REQUESTED: { title: 'orderRevisionRequestedTitle', content: 'orderRevisionRequestedContent' },
  ORDER_REVISION_RESPONDED: { title: 'orderRevisionRespondedTitle', content: 'orderRevisionRespondedContent' },
  ORDER_REVISION_DEADLINE_AGREED: { title: 'orderRevisionDeadlineAgreedTitle', content: 'orderRevisionDeadlineAgreedContent' },
  ORDER_LATENESS_VERIFICATION: { title: 'orderLatenessTitle', content: 'orderLatenessContent' },
  ORDER_INPUT_REMINDER_24H: { title: 'orderInputReminderTitle', content: 'orderInputReminder24Content' },
  ORDER_INPUT_REMINDER_72H: { title: 'orderInputReminderTitle', content: 'orderInputReminder72Content' },
  ORDER_INPUT_ADMIN_REMINDER: { title: 'orderInputAdminTitle' },
  ORDER_REVIEW_START: { title: 'orderReviewStartTitle', content: 'orderReviewStartContent' },
  ORDER_REVIEW_BEFORE_24H: { title: 'orderReviewSoonTitle', content: 'orderReviewBefore24Content' },
  ORDER_REVIEW_BEFORE_6H: { title: 'orderReviewSoonTitle', content: 'orderReviewBefore6Content' },
  ORDER_REVIEW_BEFORE_1H: { title: 'orderReviewSoonTitle', content: 'orderReviewBefore1Content' },
  ORDER_REVISION_ADMIN_MEDIATION: { title: 'orderRevisionMediationTitle' },

  // Jobs / applications / proposals (job-service)
  APPLICATION_NEW: { title: 'applicationNewTitle', content: 'applicationNewContent' },
  APPLICATION_REJECTED: { title: 'applicationRejectedTitle', content: 'applicationRejectedContent' },
  PROPOSAL_SUBMITTED: { title: 'proposalSubmittedTitle', content: 'proposalSubmittedContent' },
  PROPOSAL_REJECTED: { title: 'proposalRejectedTitle', content: 'proposalRejectedContent' },

  // Provider verification & sanctions (identity-service)
  PROVIDER_APPLICATION_APPROVED: { title: 'providerApprovedTitle', content: 'providerApprovedContent' },
  PROVIDER_APPLICATION_REJECTED: { title: 'providerRejectedTitle', content: 'providerRejectedContent' },
  SANCTION_CREATED: { title: 'sanctionCreatedTitle', content: 'sanctionCreatedContent' },
  SANCTION_APPEAL_REVIEWED: { title: 'sanctionAppealTitle', content: 'sanctionAppealContent' },
  SANCTION_REVOKED: { title: 'sanctionRevokedTitle', content: 'sanctionRevokedContent' },
  SECURITY_SUPPORT_REQUEST_INFO: { title: 'securityInfoTitle', content: 'securityInfoContent' },
  SECURITY_SUPPORT_RESOLVE: { title: 'securityResolvedTitle', content: 'securityResolvedContent' },
  SECURITY_SUPPORT_REJECT: { title: 'securityRejectedTitle', content: 'securityRejectedContent' },

  // Payments (payment-service)
  PAYOUT_STATUS_CHANGED: { title: 'payoutStatusTitle' },
  CANCELLATION_FEE_REMINDER_24H: { title: 'feeReminderTitle', content: 'feeReminder24Content' },
  CANCELLATION_FEE_REMINDER_7D: { title: 'feeReminderTitle', content: 'feeReminder7Content' },

  // Reviews & disputes (trust-service)
  REVIEW_REMINDER: { title: 'reviewReminderTitle', content: 'reviewReminderContent' },
  REVIEW_PUBLISHED: { title: 'reviewPublishedTitle', content: 'reviewPublishedContent' },
  DISPUTE_OPENED: { title: 'disputeOpenedTitle', content: 'disputeOpenedContent' },
  ONSITE_CONTACT_REQUIRED: { title: 'onsiteContactTitle', content: 'onsiteContactContent' },
  DISPUTE_EVIDENCE_REQUESTED: { title: 'disputeEvidenceTitle', content: 'disputeEvidenceContent' },
  DISPUTE_EVIDENCE_EXTENDED: { title: 'disputeEvidenceExtendedTitle', content: 'disputeEvidenceExtendedContent' },
  DISPUTE_DECIDED: { title: 'disputeDecidedTitle', content: 'disputeDecidedContent' },
  DISPUTE_SLA_INTAKE_OVERDUE: { title: 'disputeSlaTitle', content: 'disputeSlaIntakeContent' },
  DISPUTE_SLA_DECISION_OVERDUE: { title: 'disputeSlaTitle', content: 'disputeSlaDecisionContent' },
  REPORT_STATUS_CHANGED: { title: 'reportStatusTitle' },
};

export function notificationText(item, translate) {
  const mapping = item?.type ? TYPE_TEXT[item.type] : undefined;
  if (mapping) {
    let title = item.title;
    let content = item.content;
    try {
      title = translate(mapping.title);
    } catch {
      // Keep backend title if a dictionary key is missing.
    }
    if (mapping.content) {
      try {
        content = translate(mapping.content);
      } catch {
        // Keep backend content if a dictionary key is missing.
      }
    }
    return { title, content: content || '' };
  }
  return { title: item.title, content: item.content };
}

export function notificationTarget(item) {
  if (!item.referenceId) return null;
  switch (item.referenceType) {
    case 'ORDER':
    case 'DELIVERY':
      return { page: 'orders', params: { orderId: item.referenceId } };
    case 'SERVICE': return { page: 'detail', params: { serviceId: item.referenceId } };
    case 'POST':
    case 'JOB': return { page: 'job-detail', params: { jobId: item.referenceId } };
    case 'APPLICATION': return { page: 'job-list', params: {} };
    case 'PROPOSAL':
    case 'REPORT':
    case 'PAYOUT':
    case 'SANCTION': return { page: 'notification-detail', params: { referenceType: item.referenceType, referenceId: item.referenceId } };
    case 'DISPUTE': return { page: 'dispute-center', params: {} };
    case 'PAYMENT': return { page: 'finance', params: { tab: 'deposit' } };
    case 'REVIEW': return { page: 'orders', params: {} };
    case 'PROVIDER': return { page: 'provider-onboarding', params: {} };
    // Public support cases have no authenticated customer detail route.
    case 'SECURITY_SUPPORT': return null;
    default: return null;
  }
}

// communication-service notification endpoints via gateway (/api/v1/communication/**).
export const notificationApi = {
  getInbox: async () => {
    const [list, unread] = await Promise.all([
      notificationApi.listNotifications({ size: 15 }),
      notificationApi.listNotifications({ unreadOnly: true, size: 1 }),
    ]);
    const items = list?.result?.data;
    const unreadCount = unread?.result?.totalElements;
    if (!Array.isArray(items) || !Number.isSafeInteger(unreadCount) || unreadCount < 0) {
      throw new Error('Invalid notification inbox response');
    }
    return { items, unreadCount };
  },
  listNotifications: ({ unreadOnly = false, page = 0, size = 20, sort = 'createdAt,desc' } = {}) =>
    axiosClient.get('/communication/notifications', {
      params: { unreadOnly, page, size, sort },
    }),

  markRead: (notificationId) =>
    axiosClient.post(`/communication/notifications/${notificationId}/read`),

  readAll: () =>
    axiosClient.post('/communication/notifications/read-all'),
};

export default notificationApi;
