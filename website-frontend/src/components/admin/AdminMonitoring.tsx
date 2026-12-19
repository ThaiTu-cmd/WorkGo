"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { GitMerge, Loader2 } from "lucide-react";
import { adminApi, useAuthToken } from "@/components/shell/backend";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import OrderContextCard from "./OrderContextCard";
import { UUID_RE } from "./catalogModerationModel";
import {
  AUDIT_SOURCES,
  DEFAULT_MAX_CORRELATION_PAGES,
  DEFAULT_TRACE_CORRELATION_SIZE,
  DEFAULT_TRACE_TARGET_SIZE,
  runCrossServiceTrace,
  type AuditLogEntry,
  type AuditSource,
  type TraceResult,
} from "./financeAndAuditModel";
import { shouldShowEmptyState } from "./identityWorkspaceModel";
import { canMutateAdminSection } from "./adminPolicy";
import {
  ActorBadge,
  AdminTable,
  FilterBar,
  ListState,
  Notice,
  PageHeader,
  StatusBadge,
  cx,
  downloadAdminFile,
  errorMessage,
  formatDate,
  formatMoney,
  useAdminList,
} from "./ui";
import styles from "./admin.module.css";

const ORDER_STATUSES = ["PENDING_PAYMENT", "CONFIRMED", "IN_PROGRESS", "DELIVERED", "COMPLETED", "CANCELLED"];
const EXECUTION_TYPES = ["DIGITAL", "ONSITE"];

type Order = {
  orderId: string;
  orderNumber?: string;
  title?: string;
  clientId: string;
  providerId: string;
  orderStatus: string;
  paymentStatus?: string;
  paymentMethod?: string;
  executionType: string;
  totalAmount: number;
  currency: string;
  createdAt: string;
};

function readFilters(form: HTMLFormElement) {
  const values: Record<string, string> = {};
  new FormData(form).forEach((value, key) => {
    if (typeof value !== "string" || !value.trim()) return;
    values[key] = key === "from" || key === "to" ? new Date(value).toISOString() : value.trim();
  });
  return values;
}

export function OrderMonitoring() {
  const t = useTranslations("adminOperations");
  const locale = useLocale();
  const [filters, setFilters] = useState<Record<string, string>>({});
  const search = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const candidate = search.get("orderId") ?? "";
  const orderId = UUID_RE.test(candidate) ? candidate : null;
  const setOrderId = (id: string | null) => {
    const next = new URLSearchParams(search.toString());
    if (id) next.set("orderId", id);
    else next.delete("orderId");
    router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
  };
  const list = useAdminList<Order>((page) => adminApi.listOrders({ ...filters, page }), JSON.stringify(filters));
  const filterOrders = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setOrderId(null);
    setFilters(readFilters(event.currentTarget));
    list.setPage(0);
    list.reload();
  };

  return (
    <section className={styles.stack}>
      <PageHeader title={t("monitoring")} />
      <form className={styles.filters} onSubmit={filterOrders}>
        <label className={styles.field}>
          {t("status")}
          <select name="status">
            <option value="">{t("all")}</option>
            {ORDER_STATUSES.map((status) => <option key={status}>{status}</option>)}
          </select>
        </label>
        <label className={styles.field}>
          {t("execution")}
          <select name="executionType">
            <option value="">{t("all")}</option>
            {EXECUTION_TYPES.map((type) => <option key={type}>{type}</option>)}
          </select>
        </label>
        <label className={styles.field}>{t("clientId")}<input name="clientId" /></label>
        <label className={styles.field}>{t("providerId")}<input name="providerId" /></label>
        <label className={styles.field}>{t("from")}<input name="from" type="datetime-local" /></label>
        <label className={styles.field}>{t("to")}<input name="to" type="datetime-local" /></label>
        <button className={styles.btn} type="submit">{t("filter")}</button>
      </form>
      <AdminTable list={list} headers={[t("order"), t("clientId"), t("providerId"), t("execution"), t("status"), t("amount"), t("createdAt"), t("actions")]}>
        {list.items.map((order) => (
          <tr key={order.orderId}>
            <td>
              <div className={styles.cellMain}>{order.orderNumber ?? order.orderId}</div>
              <div className={styles.cellSub}>{order.title}</div>
            </td>
            <td><ActorBadge id={order.clientId} /></td>
            <td><ActorBadge id={order.providerId} /></td>
            <td>{order.executionType}</td>
            <td><StatusBadge status={order.orderStatus} /></td>
            <td>{formatMoney(locale, order.totalAmount, order.currency)}</td>
            <td>{formatDate(order.createdAt, locale)}</td>
            <td><button className={styles.btn} type="button" aria-pressed={orderId === order.orderId} onClick={() => setOrderId(order.orderId)}>{t("view")}</button></td>
          </tr>
        ))}
      </AdminTable>
      {orderId && <><button className={styles.btn} type="button" onClick={() => setOrderId(null)}>{t("close")}</button>
        <OrderContextCard key={orderId} orderId={orderId} /></>}
    </section>
  );
}

type AuditMode = "single" | "trace";
type TraceQueryMode = "targetId" | "correlationId";

export function AdminAudit() {
  const t = useTranslations("adminOperations");
  const locale = useLocale();
  const token = useAuthToken();
  const canExport = canMutateAdminSection(token, "audit-export");

  const [auditMode, setAuditMode] = useState<AuditMode>("single");
  const [source, setSource] = useState<AuditSource>("identity");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const [traceMode, setTraceMode] = useState<TraceQueryMode>("correlationId");
  const [traceQuery, setTraceQuery] = useState("");
  const [traceFrom, setTraceFrom] = useState("");
  const [traceTo, setTraceTo] = useState("");
  const [traceBusy, setTraceBusy] = useState(false);
  const [traceState, setTraceState] = useState<{ mode: TraceQueryMode; result: TraceResult } | null>(null);
  const traceReqRef = useRef(0);
  const traceResult = traceState?.result ?? null;
  const executedTraceMode = traceState?.mode ?? traceMode;

  useEffect(() => {
    const ref = traceReqRef;
    return () => {
      ref.current += 1;
    };
  }, []);

  const list = useAdminList<AuditLogEntry>(
    (page) => adminApi.listAuditLogs(source, { ...filters, page }),
    source + JSON.stringify(filters),
  );

  const filterLogs = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFilters(readFilters(event.currentTarget));
    list.setPage(0);
    list.reload();
  };

  const exportLogs = async (form: HTMLFormElement) => {
    if (!canExport || exporting) return;
    const params = readFilters(form);
    if (!params.from || !params.to || params.from >= params.to) {
      setExportError(t("exportDateRange"));
      return;
    }
    setExporting(true);
    setExportError(null);
    try {
      const blob = await adminApi.exportAuditLogs(source, params);
      if (!(blob instanceof Blob)) throw new Error(t("downloadFailed"));
      downloadAdminFile(blob, `${source}-audit-logs.csv`);
      list.reload();
    } catch (err) {
      setExportError(errorMessage(err, t));
    } finally {
      setExporting(false);
    }
  };

  const executeTrace = async (mode: TraceQueryMode, query: string, fromVal = traceFrom, toVal = traceTo) => {
    const reqId = traceReqRef.current + 1;
    traceReqRef.current = reqId;
    setTraceBusy(true);
    try {
      const res = await runCrossServiceTrace({
        mode,
        query,
        from: fromVal,
        to: toVal,
        fetchAuditLogs: (svc, params) => adminApi.listAuditLogs(svc, params),
      });
      if (traceReqRef.current !== reqId) return;
      setTraceState({ mode, result: res });
    } finally {
      if (traceReqRef.current === reqId) setTraceBusy(false);
    }
  };

  const handleTraceSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void executeTrace(traceMode, traceQuery, traceFrom, traceTo);
  };

  const jumpToTrace = (mode: TraceQueryMode, value: string) => {
    setAuditMode("trace");
    setTraceMode(mode);
    setTraceQuery(value);
    setTraceFrom("");
    setTraceTo("");
    void executeTrace(mode, value, "", "");
  };

  const traceErrorText = (code: TraceResult["error"]) => {
    if (code === "traceQueryRequired") return t("traceErrQueryRequired");
    if (code === "invalidDate") return t("modErrInvalidDate");
    if (code === "invalidDateRange") return t("modErrInvalidDateRange");
    return null;
  };

  return (
    <section className={styles.stack}>
      <PageHeader title={t("audit")} sub={canExport ? undefined : t("ownAudit")} />

      <div className={styles.tabs} role="tablist" aria-label={t("audit")}>
        <button
          type="button"
          role="tab"
          aria-selected={auditMode === "single"}
          className={cx(styles.tab, auditMode === "single" && styles.tabActive)}
          onClick={() => setAuditMode("single")}
        >
          {t("auditTabExplorer")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={auditMode === "trace"}
          className={cx(styles.tab, auditMode === "trace" && styles.tabActive)}
          onClick={() => setAuditMode("trace")}
        >
          <GitMerge size={14} aria-hidden="true" /> {t("auditTabTrace")}
        </button>
      </div>

      {auditMode === "single" ? (
        <>
          <form className={styles.filters} onSubmit={filterLogs}>
            <label className={styles.field}>
              {t("source")}
              <select value={source} onChange={(e) => setSource(e.target.value as AuditSource)}>
                {AUDIT_SOURCES.map((svc) => (
                  <option key={svc} value={svc}>{t(`auditSource_${svc}`)}</option>
                ))}
              </select>
            </label>
            {canExport && <label className={styles.field}>{t("actorId")}<input name="actorId" /></label>}
            <label className={styles.field}>{t("auditAction")}<input name="action" /></label>
            <label className={styles.field}>{t("targetType")}<input name="targetType" /></label>
            <label className={styles.field}>{t("targetId")}<input name="targetId" /></label>
            <label className={styles.field}>{t("from")}<input name="from" type="datetime-local" /></label>
            <label className={styles.field}>{t("to")}<input name="to" type="datetime-local" /></label>
            <button className={styles.btn} type="submit">{t("filter")}</button>
            {canExport && (
              <button
                className={styles.btn}
                type="button"
                disabled={exporting}
                onClick={(e) => {
                  if (e.currentTarget.form) void exportLogs(e.currentTarget.form);
                }}
              >
                {t("exportCsv")}
              </button>
            )}
          </form>
          {exportError && <Notice tone="error">{exportError}</Notice>}
          <AdminTable list={list} headers={[t("createdAt"), t("actor"), t("auditAction"), t("target"), t("reason"), t("actions")]}>
            {list.items.map((log) => (
              <tr key={log.adminActionLogId}>
                <td>{formatDate(log.createdAt, locale)}</td>
                <td>
                  <div className={styles.actorRoleLine}>{log.actorRole}</div>
                  <ActorBadge id={log.actorId} />
                </td>
                <td>{log.action}</td>
                <td>
                  <div>{log.targetType}</div>
                  <div className={cx(styles.cellSub, styles.mono)}>{log.targetId || "—"}</div>
                </td>
                <td>{log.reason || "—"}</td>
                <td>
                  <details>
                    <summary>{t("view")}</summary>
                    <p>{t("beforeState")}</p>
                    <pre className={styles.stateDetails}>{log.beforeState || "—"}</pre>
                    <p>{t("afterState")}</p>
                    <pre className={styles.stateDetails}>{log.afterState || "—"}</pre>
                    <p>{t("correlationId")}: {log.correlationId || "—"}</p>
                    <div className={styles.badgeRow}>
                      {log.correlationId && (
                        <button
                          type="button"
                          className={styles.btn}
                          onClick={() => jumpToTrace("correlationId", log.correlationId!)}
                        >
                          {t("traceByCorrelation")}
                        </button>
                      )}
                      {log.targetId && (
                        <button
                          type="button"
                          className={styles.btn}
                          onClick={() => jumpToTrace("targetId", log.targetId!)}
                        >
                          {t("traceByTarget")}
                        </button>
                      )}
                    </div>
                  </details>
                </td>
              </tr>
            ))}
          </AdminTable>
        </>
      ) : (
        <div className={styles.stack}>
          <Notice>
            {t("traceHint", {
              p0: DEFAULT_TRACE_CORRELATION_SIZE * DEFAULT_MAX_CORRELATION_PAGES,
              p1: DEFAULT_TRACE_TARGET_SIZE,
            })}
          </Notice>

          <FilterBar onSubmit={handleTraceSubmit}>
            <label className={styles.field}>
              {t("traceModeLabel")}
              <select
                value={traceMode}
                onChange={(e) => setTraceMode(e.target.value as TraceQueryMode)}
              >
                <option value="correlationId">{t("traceModeCorrelation")}</option>
                <option value="targetId">{t("traceModeTarget")}</option>
              </select>
            </label>
            <label className={styles.field}>
              {traceMode === "correlationId" ? t("correlationId") : t("targetId")}
              <input
                value={traceQuery}
                onChange={(e) => setTraceQuery(e.target.value)}
                placeholder={
                  traceMode === "correlationId"
                    ? t("traceCorrelationPlaceholder")
                    : t("traceTargetPlaceholder")
                }
              />
            </label>
            <label className={styles.field}>
              {t("from")}
              <input
                type="datetime-local"
                value={traceFrom}
                onChange={(e) => setTraceFrom(e.target.value)}
              />
            </label>
            <label className={styles.field}>
              {t("to")}
              <input
                type="datetime-local"
                value={traceTo}
                onChange={(e) => setTraceTo(e.target.value)}
              />
            </label>
            <button type="submit" className={cx(styles.btn, styles.btnPrimary)} disabled={traceBusy}>
              {traceBusy && <Loader2 size={14} className={styles.spin} />}
              {t("traceRun")}
            </button>
          </FilterBar>

          {traceResult?.error && (
            <Notice tone="error">{traceErrorText(traceResult.error)}</Notice>
          )}

          {traceResult && !traceResult.error && (
            <>
              <div className={styles.statusChipRow}>
                {traceResult.statuses.map((st) => {
                  const chipTone =
                    st.status === "error"
                      ? styles.serviceChipError
                      : st.status === "skipped"
                        ? styles.serviceChipSkipped
                        : st.truncated
                          ? styles.serviceChipWarn
                          : styles.serviceChipOk;
                  return (
                    <div key={st.source} className={cx(styles.serviceChip, chipTone)}>
                      <strong>{t(`auditSource_${st.source}`)}</strong>
                      {st.status === "ok" && (
                        <span>
                          {t("traceChipMatched", { p0: st.matchedCount, p1: st.scannedCount })}
                          {st.truncated ? ` · ${t("traceChipTruncated")}` : ""}
                        </span>
                      )}
                      {st.status === "skipped" && <span>{t("traceChipSkippedUuid")}</span>}
                      {st.status === "error" && <span>{st.error || t("failedRequest")}</span>}
                    </div>
                  );
                })}
              </div>

              {traceResult.truncated && (
                <Notice tone="error">
                  {t("traceTruncatedWarning", {
                    p0:
                      executedTraceMode === "correlationId"
                        ? DEFAULT_TRACE_CORRELATION_SIZE * DEFAULT_MAX_CORRELATION_PAGES
                        : DEFAULT_TRACE_TARGET_SIZE,
                  })}
                </Notice>
              )}

              <div className={styles.card}>
                {traceBusy ? (
                  <ListState loading error={null} empty={false} />
                ) : shouldShowEmptyState({
                    loading: traceBusy,
                    error: traceResult.error,
                    count: traceResult.events.length,
                  }) ? (
                  <ListState loading={false} error={null} empty />
                ) : (
                  <div className={styles.tableWrap}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th scope="col">{t("createdAt")}</th>
                          <th scope="col">{t("source")}</th>
                          <th scope="col">{t("actor")}</th>
                          <th scope="col">{t("auditAction")}</th>
                          <th scope="col">{t("target")}</th>
                          <th scope="col">{t("reason")}</th>
                          <th scope="col">{t("actions")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {traceResult.events.map((evt) => (
                          <tr key={`${evt.source}:${evt.adminActionLogId}`}>
                            <td>{formatDate(evt.createdAt, locale)}</td>
                            <td>
                              <span className={cx(styles.badge, styles.badgeInfo)}>
                                {t(`auditSource_${evt.source}`)}
                              </span>
                            </td>
                            <td>
                              <div className={styles.actorRoleLine}>{evt.actorRole}</div>
                              <ActorBadge id={evt.actorId} />
                            </td>
                            <td>{evt.action}</td>
                            <td>
                              <div>{evt.targetType}</div>
                              <div className={cx(styles.cellSub, styles.mono)}>{evt.targetId || "—"}</div>
                            </td>
                            <td>{evt.reason || "—"}</td>
                            <td>
                              <details>
                                <summary>{t("view")}</summary>
                                <p>{t("beforeState")}</p>
                                <pre className={styles.stateDetails}>{evt.beforeState || "—"}</pre>
                                <p>{t("afterState")}</p>
                                <pre className={styles.stateDetails}>{evt.afterState || "—"}</pre>
                                <p>{t("correlationId")}: {evt.correlationId || "—"}</p>
                              </details>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
