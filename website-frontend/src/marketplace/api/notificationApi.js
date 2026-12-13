import axiosClient from './axiosClient.js';

export const isUnread = (item) => !item.readAt;
export function notificationTarget(item) {
  if (!item.referenceId) return null;
  switch (item.referenceType) {
    case 'ORDER': return { page: 'orders', params: { orderId: item.referenceId } };
    case 'SERVICE': return { page: 'detail', params: { serviceId: item.referenceId } };
    case 'POST':
    case 'JOB': return { page: 'job-detail', params: { jobId: item.referenceId } };
    case 'APPLICATION':
    case 'PROPOSAL': return { page: 'job-list', params: {} };
    case 'DISPUTE':
    case 'REPORT': return { page: 'dispute-center', params: {} };
    case 'PAYMENT': return { page: 'finance', params: { tab: 'deposit' } };
    case 'PAYOUT': return { page: 'payout-settings', params: {} };
    case 'REVIEW': return { page: 'orders', params: {} };
    case 'SANCTION': return { page: 'provider-profile', params: {} };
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
    return { items: list?.result?.data ?? [], unreadCount: unread?.result?.totalElements ?? 0 };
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
