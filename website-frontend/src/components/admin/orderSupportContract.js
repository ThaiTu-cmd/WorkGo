export function previewSupportReceipt(response, orderId, previewId) {
  const session = response?.result?.session;
  if (session?.orderId !== orderId || session?.id !== previewId || session?.status !== 'SUPPORT_CLOSED') {
    throw new Error('Invalid preview support receipt');
  }
  return session;
}

export const supportActions = {
  input: ['SEND_REMINDER', 'RESOLVE_CLEARED', 'CANCEL_PRE_WORK'],
  revision: ['MEDIATE_NOTE', 'CLOSE_RESOLVED'],
};

export async function submitSupportAction(api, queue, row, action, note) {
  const reason = note.trim();
  const expectedVersion = queue === 'input' ? row.orderVersion : row.expectedVersion;
  if (!supportActions[queue]?.includes(action) || !row.orderId || !reason || reason.length > 1000 ||
      !Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
    throw new Error('Invalid support action');
  }
  const body = { action, reason, expectedVersion };
  if (queue === 'input') {
    const response = await api.actionInputSupport(row.orderId, body);
    if (response?.result?.orderId === row.orderId) return;
  } else if (row.revisionRequestId) {
    const response = await api.actionRevisionSupport(row.orderId, row.revisionRequestId, body);
    if (response?.result?.revisionRequestId === row.revisionRequestId) return;
  }
  throw new Error('Invalid support receipt');
}

export function previewSupportPage(response, page) {
  const rows = response?.result;
  if (!Array.isArray(rows) || rows.some(row => !row?.id || !row?.orderId || row?.status !== 'SUPPORT_REQUIRED')) {
    throw new Error('Invalid preview support queue');
  }
  return { ...response, result: { data: rows, currentPage: page, totalElements: page * 50 + rows.length,
    totalPages: rows.length === 50 ? page + 2 : page + 1 } };
}
