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

/** @param {string} date @param {number} [offset] */
export function adminDayStart(date, offset = 0) {
  return new Date(Date.parse(date + "T00:00:00+07:00") + offset * 86400000).toISOString();
}

/** @param {number} ts @param {string} from @param {string} to */
export function inAdminRange(ts, from, to) {
  return (!from || ts >= Date.parse(adminDayStart(from))) &&
    (!to || ts < Date.parse(adminDayStart(to, 1)));
}

/**
 * Support returns a bare page, while audit APIs also report totalPages.
 * @template T
 * @param {(page: number, size: number) => Promise<{data?:T[], totalPages?:number} | undefined | null>} fetchPage
 * @param {AbortSignal} [signal]
 * @param {number} [maxPages]
 * @returns {Promise<T[]>}
 */
export async function collectPages(fetchPage, signal, maxPages = 100) {
  const size = 100;
  const rows = [];
  for (let page = 0; page < maxPages; page++) {
    signal?.throwIfAborted();
    const { data, totalPages } = (await fetchPage(page, size)) ?? {};
    if (!Array.isArray(data)) return rows;
    rows.push(...data);
    if (!data.length || (totalPages == null ? data.length < size : page + 1 >= totalPages)) return rows;
  }
  throw new RangeError("Page limit exceeded");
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
