/** @param {string} input */
function percentage(input) {
  if (!/^(?:\d+|\d*\.\d{1,2})$/.test(input.trim())) return null;
  const [whole, fraction = ""] = input.trim().split(".");
  const hundredths = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return hundredths <= 5000 ? hundredths / 10000 : null;
}

/** @param {string} success @param {string} cancellation @param {string} cap */
export function feeAmounts(success, cancellation, cap) {
  const successFeeRate = percentage(success);
  const cancellationFeeRate = percentage(cancellation);
  const cancellationFeeCap = Number(cap);
  if (successFeeRate === null || cancellationFeeRate === null ||
      !/^\d+$/.test(cap.trim()) || !Number.isSafeInteger(cancellationFeeCap)) return null;
  return { successFeeRate, cancellationFeeRate, cancellationFeeCap };
}

/** @param {string} status @param {number} page @param {number} size */
export function supportPageParams(status, page, size) {
  return { page, size, ...(status ? { status } : {}) };
}

/** @param {string} text */
export function recipientQuery(text) {
  return text.trim().replace(/^US-(?=[0-9a-f]{6}$)/i, "");
}

/**
 * Support returns a bare page, while audit APIs also report totalPages.
 * @template T
 * @param {(page: number, size: number) => Promise<{data:T[], totalPages?:number}>} fetchPage
 * @param {AbortSignal} [signal]
 * @returns {Promise<T[]>}
 */
export async function collectPages(fetchPage, signal) {
  const size = 100;
  const rows = [];
  for (let page = 0; ; page++) {
    signal?.throwIfAborted();
    const { data, totalPages } = await fetchPage(page, size);
    rows.push(...data);
    if (!data.length || (totalPages == null ? data.length < size : page + 1 >= totalPages)) return rows;
  }
}

/**
 * @template {{userId:string}} T
 * @param {T[]} selected
 * @param {T} user
 */
export function toggleRecipient(selected, user) {
  return selected.some(item => item.userId === user.userId)
    ? selected.filter(item => item.userId !== user.userId)
    : [...selected, user];
}
