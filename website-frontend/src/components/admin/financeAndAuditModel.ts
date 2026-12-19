export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const AUDIT_SOURCES = [
  "identity",
  "catalog",
  "payment",
  "order",
  "communication",
  "job",
  "trust",
] as const;

export type AuditSource = (typeof AUDIT_SOURCES)[number];

// Backends that parse `targetId` as UUID and reject non-UUID strings with 400.
export const UUID_TARGET_AUDIT_SOURCES: ReadonlySet<AuditSource> = new Set<AuditSource>([
  "communication",
  "job",
  "trust",
]);

export const ESCROW_STATUSES = [
  "HOLDING",
  "FROZEN",
  "RELEASED",
  "REFUNDED",
  "PARTIALLY_REFUNDED",
  "PENDING",
] as const;

export const PAYMENT_STATUSES = [
  "INITIATED",
  "PENDING",
  "SUCCEEDED",
  "FAILED",
  "EXPIRED",
  "CANCELLED",
] as const;

export const PAYMENT_METHODS = ["QR", "WALLET", "ATM_CARD", "INTL_CARD", "CASH"] as const;

export const TOPUP_STATUSES = ["INITIATED", "PENDING", "SUCCEEDED", "FAILED", "UNKNOWN"] as const;

export const PAYMENT_GATEWAYS = ["MOMO", "VNPAY", "MOCK"] as const;

export const REFUND_STATUSES = ["PENDING", "PROCESSING", "COMPLETED", "FAILED"] as const;

export const MAX_BROADCAST_RECIPIENTS = 100;
export const MAX_BROADCAST_TITLE = 160;
export const MAX_BROADCAST_BODY = 1000;
export const MAX_BROADCAST_REASON = 500;
export const MAX_SECURITY_NOTE = 1000;

export const DEFAULT_TRACE_TARGET_SIZE = 50;
export const DEFAULT_TRACE_CORRELATION_SIZE = 100;
export const DEFAULT_MAX_CORRELATION_PAGES = 3;

export type QueryBuildError =
  | "invalidOrderId"
  | "invalidUserId"
  | "invalidDate"
  | "invalidDateRange"
  | "traceQueryRequired";

export type QueryBuildResult = {
  params: Record<string, string | number>;
  error: QueryBuildError | null;
};

function optionalUuid(raw?: string): { value: string | null; invalid: boolean } {
  const clean = (raw ?? "").trim();
  if (!clean) return { value: null, invalid: false };
  if (!UUID_RE.test(clean)) return { value: null, invalid: true };
  return { value: clean, invalid: false };
}

export function buildEscrowQueryParams({
  status = "ALL",
  orderId = "",
  page = 0,
  size = 20,
}: {
  status?: string;
  orderId?: string;
  page?: number;
  size?: number;
}): QueryBuildResult {
  const id = optionalUuid(orderId);
  if (id.invalid) return { params: {}, error: "invalidOrderId" };
  const params: Record<string, string | number> = { page, size };
  if (status && status !== "ALL") params.status = status;
  if (id.value) params.orderId = id.value;
  return { params, error: null };
}

export function buildPaymentQueryParams({
  status = "ALL",
  orderId = "",
  paymentMethod = "ALL",
  page = 0,
  size = 20,
}: {
  status?: string;
  orderId?: string;
  paymentMethod?: string;
  page?: number;
  size?: number;
}): QueryBuildResult {
  const id = optionalUuid(orderId);
  if (id.invalid) return { params: {}, error: "invalidOrderId" };
  const params: Record<string, string | number> = { page, size };
  if (status && status !== "ALL") params.status = status;
  if (paymentMethod && paymentMethod !== "ALL") params.paymentMethod = paymentMethod;
  if (id.value) params.orderId = id.value;
  return { params, error: null };
}

export function buildTopUpQueryParams({
  status = "ALL",
  userId = "",
  gateway = "ALL",
  page = 0,
  size = 20,
}: {
  status?: string;
  userId?: string;
  gateway?: string;
  page?: number;
  size?: number;
}): QueryBuildResult {
  const id = optionalUuid(userId);
  if (id.invalid) return { params: {}, error: "invalidUserId" };
  const params: Record<string, string | number> = { page, size };
  if (status && status !== "ALL") params.status = status;
  if (gateway && gateway !== "ALL") params.gateway = gateway;
  if (id.value) params.userId = id.value;
  return { params, error: null };
}

export function buildRefundQueryParams({
  status = "ALL",
  orderId = "",
  page = 0,
  size = 20,
}: {
  status?: string;
  orderId?: string;
  page?: number;
  size?: number;
}): QueryBuildResult {
  const id = optionalUuid(orderId);
  if (id.invalid) return { params: {}, error: "invalidOrderId" };
  const params: Record<string, string | number> = { page, size };
  if (status && status !== "ALL") params.status = status;
  if (id.value) params.orderId = id.value;
  return { params, error: null };
}

export function buildPayoutQueryParams({
  status = "REQUESTED",
  query = "",
  userId = "",
}: {
  status?: string;
  query?: string;
  userId?: string;
}): QueryBuildResult {
  const id = optionalUuid(userId);
  if (id.invalid) return { params: {}, error: "invalidUserId" };
  const params: Record<string, string | number> = { status };
  const cleanQuery = query.trim();
  if (cleanQuery) params.query = cleanQuery;
  if (id.value) params.userId = id.value;
  return { params, error: null };
}

export type FeePolicyVersionLike = {
  feePolicyVersionId: string;
  versionNo: number;
  successFeeRate: number;
  cancellationFeeRate: number;
  cancellationFeeCap: number;
  effectiveFrom: string;
  reason?: string;
};

export function resolveActiveFeePolicy<T extends FeePolicyVersionLike>(
  versions: readonly T[],
  nowMs = Date.now(),
): T | null {
  let active: T | null = null;
  let activeEff = -Infinity;
  for (const version of versions) {
    if (!version?.effectiveFrom) continue;
    const eff = Date.parse(version.effectiveFrom);
    if (!Number.isFinite(eff) || eff > nowMs) continue;
    if (
      active === null ||
      eff > activeEff ||
      (eff === activeEff && version.versionNo > active.versionNo)
    ) {
      active = version;
      activeEff = eff;
    }
  }
  return active;
}

export function summarizePayouts(
  payouts: readonly { amount?: number | null; currency?: string | null }[],
): { count: number; totalAmount: number; currency: string } {
  let totalAmount = 0;
  for (const payout of payouts) {
    if (typeof payout.amount === "number" && Number.isFinite(payout.amount)) {
      totalAmount += payout.amount;
    }
  }
  return {
    count: payouts.length,
    totalAmount,
    currency: payouts[0]?.currency || "VND",
  };
}

export type ParsedRecipients = {
  ids: string[];
  invalidTokens: string[];
  duplicateCount: number;
  exceedsLimit: boolean;
  ok: boolean;
};

export function parseBroadcastRecipients(
  rawText: string,
  selectedIds: readonly string[] = [],
): ParsedRecipients {
  const tokens = [
    ...selectedIds,
    ...rawText.split(/[\s,;]+/),
  ]
    .map((item) => item.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const invalidSet = new Set<string>();
  const ids: string[] = [];
  let duplicateCount = 0;

  for (const token of tokens) {
    if (!UUID_RE.test(token)) {
      invalidSet.add(token);
      continue;
    }
    const normalized = token.toLowerCase();
    if (seen.has(normalized)) {
      duplicateCount += 1;
      continue;
    }
    seen.add(normalized);
    ids.push(normalized);
  }

  const invalidTokens = Array.from(invalidSet);
  const exceedsLimit = ids.length > MAX_BROADCAST_RECIPIENTS;
  return {
    ids,
    invalidTokens,
    duplicateCount,
    exceedsLimit,
    ok: ids.length > 0 && invalidTokens.length === 0 && !exceedsLimit,
  };
}

export type BroadcastPayload = {
  recipientIds: string[];
  title: string;
  body: string;
  reason: string;
};

export type BroadcastValidationError =
  | "recipientsRequired"
  | "tooManyRecipients"
  | "invalidRecipientIds"
  | "titleRequired"
  | "titleTooLong"
  | "bodyRequired"
  | "bodyTooLong"
  | "reasonRequired"
  | "reasonTooLong";

export function buildBroadcastPayload({
  recipientIds,
  title,
  body,
  reason,
}: BroadcastPayload):
  | { ok: true; payload: BroadcastPayload }
  | { ok: false; error: BroadcastValidationError } {
  const parsed = parseBroadcastRecipients("", recipientIds);
  if (parsed.invalidTokens.length > 0) return { ok: false, error: "invalidRecipientIds" };
  if (parsed.ids.length === 0) return { ok: false, error: "recipientsRequired" };
  if (parsed.exceedsLimit) return { ok: false, error: "tooManyRecipients" };

  const cleanTitle = title.trim();
  if (!cleanTitle) return { ok: false, error: "titleRequired" };
  if (cleanTitle.length > MAX_BROADCAST_TITLE) return { ok: false, error: "titleTooLong" };

  const cleanBody = body.trim();
  if (!cleanBody) return { ok: false, error: "bodyRequired" };
  if (cleanBody.length > MAX_BROADCAST_BODY) return { ok: false, error: "bodyTooLong" };

  const cleanReason = reason.trim();
  if (!cleanReason) return { ok: false, error: "reasonRequired" };
  if (cleanReason.length > MAX_BROADCAST_REASON) return { ok: false, error: "reasonTooLong" };

  return {
    ok: true,
    payload: {
      recipientIds: parsed.ids,
      title: cleanTitle,
      body: cleanBody,
      reason: cleanReason,
    },
  };
}

export function createIdempotencyKey(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  const rand = Math.random().toString(16).slice(2, 10);
  return `bc-${Date.now().toString(16)}-${rand}`;
}

export type AuditLogEntry = {
  adminActionLogId: string;
  actorId: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string;
  reason?: string;
  beforeState?: string;
  afterState?: string;
  correlationId?: string;
  createdAt: string;
};

export type TraceAuditEvent = AuditLogEntry & {
  source: AuditSource;
};

export type TraceServiceStatus = {
  source: AuditSource;
  status: "ok" | "skipped" | "error";
  matchedCount: number;
  scannedCount: number;
  truncated: boolean;
  reason?: "invalidUuid";
  error?: string;
};

export type TraceResult = {
  events: TraceAuditEvent[];
  statuses: TraceServiceStatus[];
  truncated: boolean;
  error: QueryBuildError | null;
};

type FetchAuditPage = (
  source: AuditSource,
  params: Record<string, string | number>,
) => Promise<{
  result?: {
    data?: AuditLogEntry[];
    content?: AuditLogEntry[];
    totalPages?: number;
  };
}>;

function parseOptionalInstant(raw?: string): { iso: string | null; invalid: boolean } {
  const clean = (raw ?? "").trim();
  if (!clean) return { iso: null, invalid: false };
  const ms = Date.parse(clean);
  if (!Number.isFinite(ms)) return { iso: null, invalid: true };
  return { iso: new Date(ms).toISOString(), invalid: false };
}

export async function runCrossServiceTrace({
  mode,
  query,
  from = "",
  to = "",
  fetchAuditLogs,
  maxCorrelationPages = DEFAULT_MAX_CORRELATION_PAGES,
}: {
  mode: "targetId" | "correlationId";
  query: string;
  from?: string;
  to?: string;
  fetchAuditLogs: FetchAuditPage;
  maxCorrelationPages?: number;
}): Promise<TraceResult> {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return { events: [], statuses: [], truncated: false, error: "traceQueryRequired" };
  }

  const fromParsed = parseOptionalInstant(from);
  const toParsed = parseOptionalInstant(to);
  if (fromParsed.invalid || toParsed.invalid) {
    return { events: [], statuses: [], truncated: false, error: "invalidDate" };
  }
  if (fromParsed.iso && toParsed.iso && fromParsed.iso >= toParsed.iso) {
    return { events: [], statuses: [], truncated: false, error: "invalidDateRange" };
  }

  const isUuid = UUID_RE.test(cleanQuery);
  const baseRange: Record<string, string> = {};
  if (fromParsed.iso) baseRange.from = fromParsed.iso;
  if (toParsed.iso) baseRange.to = toParsed.iso;

  const settled = await Promise.allSettled(
    AUDIT_SOURCES.map(async (source): Promise<{
      status: TraceServiceStatus;
      matched: TraceAuditEvent[];
    }> => {
      if (mode === "targetId") {
        if (!isUuid && UUID_TARGET_AUDIT_SOURCES.has(source)) {
          return {
            status: {
              source,
              status: "skipped",
              matchedCount: 0,
              scannedCount: 0,
              truncated: false,
              reason: "invalidUuid",
            },
            matched: [],
          };
        }
        const res = await fetchAuditLogs(source, {
          ...baseRange,
          targetId: cleanQuery,
          page: 0,
          size: DEFAULT_TRACE_TARGET_SIZE,
        });
        const rows = res?.result?.data ?? res?.result?.content ?? [];
        const totalPages = res?.result?.totalPages ?? 1;
        const matched = rows.map((row) => ({ ...row, source }));
        return {
          status: {
            source,
            status: "ok",
            matchedCount: matched.length,
            scannedCount: rows.length,
            truncated: totalPages > 1,
          },
          matched,
        };
      }

      // correlationId mode: backends do not accept `correlationId` query param;
      // scan bounded recent pages and filter strictly client-side.
      const matched: TraceAuditEvent[] = [];
      let scannedCount = 0;
      let truncated = false;
      const pageLimit = Math.max(1, maxCorrelationPages);

      for (let page = 0; page < pageLimit; page += 1) {
        const res = await fetchAuditLogs(source, {
          ...baseRange,
          page,
          size: DEFAULT_TRACE_CORRELATION_SIZE,
        });
        const rows = res?.result?.data ?? res?.result?.content ?? [];
        const totalPages = res?.result?.totalPages ?? 1;
        scannedCount += rows.length;
        for (const row of rows) {
          if (row?.correlationId === cleanQuery) {
            matched.push({ ...row, source });
          }
        }
        if (rows.length === 0 || page + 1 >= totalPages) {
          break;
        }
        if (page + 1 === pageLimit && totalPages > pageLimit) {
          truncated = true;
        }
      }

      return {
        status: {
          source,
          status: "ok",
          matchedCount: matched.length,
          scannedCount,
          truncated,
        },
        matched,
      };
    }),
  );

  const statuses: TraceServiceStatus[] = [];
  const dedup = new Map<string, TraceAuditEvent>();

  settled.forEach((outcome, index) => {
    const source = AUDIT_SOURCES[index];
    if (outcome.status === "fulfilled") {
      statuses.push(outcome.value.status);
      for (const evt of outcome.value.matched) {
        const key = `${source}:${evt.adminActionLogId}`;
        if (!dedup.has(key)) dedup.set(key, evt);
      }
      return;
    }
    const message =
      outcome.reason instanceof Error
        ? outcome.reason.message
        : String(outcome.reason ?? "Request failed");
    statuses.push({
      source,
      status: "error",
      matchedCount: 0,
      scannedCount: 0,
      truncated: false,
      error: message,
    });
  });

  const events = Array.from(dedup.values()).sort((a, b) => {
    const tA = Date.parse(a.createdAt);
    const tB = Date.parse(b.createdAt);
    const nA = Number.isFinite(tA) ? tA : Number.MAX_SAFE_INTEGER;
    const nB = Number.isFinite(tB) ? tB : Number.MAX_SAFE_INTEGER;
    if (nA !== nB) return nA - nB;
    if (a.source !== b.source) return a.source.localeCompare(b.source);
    return a.adminActionLogId.localeCompare(b.adminActionLogId);
  });

  return {
    events,
    statuses,
    truncated: statuses.some((s) => s.truncated),
    error: null,
  };
}
