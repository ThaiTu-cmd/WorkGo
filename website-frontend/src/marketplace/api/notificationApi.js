import axiosClient from './axiosClient.js';

export const isUnread = (item) => !item.readAt;

export function notificationText(item, translate) {
  return item.type === 'ORDER_PROVIDER_ACCEPTED'
    ? { title: translate('orderAcceptedTitle'), content: translate('orderAcceptedContent') }
    : { title: item.title, content: item.content };
}
export function notificationTarget(item) {
  if (!item.referenceId) return null;
  switch (item.referenceType) {
    case 'ORDER': return { page: 'orders', params: { orderId: item.referenceId } };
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
