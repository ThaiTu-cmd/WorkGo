export function previewSupportReceipt(response, orderId, previewId) {
  const session = response?.result?.session;
  if (session?.orderId !== orderId || session?.id !== previewId || session?.status !== 'SUPPORT_CLOSED') {
    throw new Error('Invalid preview support receipt');
  }
  return session;
}

export function previewSupportPage(response, page) {
  const rows = response?.result;
  if (!Array.isArray(rows) || rows.some(row => !row?.id || !row?.orderId || row?.status !== 'SUPPORT_REQUIRED')) {
    throw new Error('Invalid preview support queue');
  }
  return { ...response, result: { data: rows, currentPage: page, totalElements: page * 50 + rows.length,
    totalPages: rows.length === 50 ? page + 2 : page + 1 } };
}
