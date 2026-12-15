"use client";

// Prototype Mode
// Đánh Giá & Duyệt Đề Xuất - Proposal Review with Lock & Order Creation Sync
import { useTranslations , useTranslations as useUiCopy } from "next-intl";
import { useEffect, useMemo, useState, useRef, useCallback } from "react";
import { CheckCircle2, XCircle, RefreshCw, ShoppingCart, Loader2, FileText } from "lucide-react";
import type { CatalogFilterParams, PageKey } from "../../shell/MarketplaceShell";
import { jobApi, useAuthToken } from "../../shell/backend";
import { type JobSummary, type ProposalItem, type OrderSyncStatus } from "./types";
import styles from "./ProposalReviewPage.module.css";

export type PageProps = {
  onNavigate: (page: PageKey, params?: CatalogFilterParams) => void;
  onShowToast: (message: string) => void;
  jobId?: string;
};

export default function ProposalReviewPage(props:PageProps){const token=useAuthToken();return <ProposalReviewContent key={token??'guest'} {...props}/>;}
function ProposalReviewContent({
  onNavigate,
  onShowToast,
  jobId
}: PageProps) {
  const uiCopy = useUiCopy('ui');

  const tr = useTranslations("misc");
  const lifecycle = useTranslations("jobLifecycle");
  const token = useAuthToken();
  const [jobs, setJobs] = useState<JobSummary[]>([]);
  const [selectedJobId, setSelectedJobId] = useState(jobId ?? "");
  const [proposals, setProposals] = useState<ProposalItem[]>([]);
  const [applications, setApplications] = useState<Array<{ applicationId: string; jobId: string; message?: string; status: string; provider?: { displayName?: string } }>>([]);
  const [section, setSection] = useState<"proposals" | "applications">("proposals");
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  // Concurrency & action locks
  const [rewardQuotes,setRewardQuotes]=useState<Record<string,{reference:string;points:number;expiresAt:string;remainingPairCap:number;remainingProviderCap:number}>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Order sync states for accepted proposal: { [proposalId]: { status, orderId } }
  const [syncStates, setSyncStates] = useState<Record<string, { status: OrderSyncStatus; orderId?: string }>>({});
  const pollingTimersRef = useRef<Record<string, NodeJS.Timeout>>({});

  // Clean up polling timers on unmount
  useEffect(() => {
    const timers = pollingTimersRef.current;
    return () => {
      Object.values(timers).forEach(t => clearTimeout(t));
    };
  }, []);

  // Order sync status polling
  const syncRef = useRef<(proposalId: string, attempt?: number) => void>(() => {});

  const checkOrderSync = useCallback(async (proposalId: string, attempt = 1) => {
    try {
      const res = await jobApi.orderSync(proposalId);
      const r = (res as { result?: { orderSyncStatus?: OrderSyncStatus; status?: OrderSyncStatus; orderId?: string } })?.result;
      const status: OrderSyncStatus = r?.orderSyncStatus || r?.status || "PENDING";
      const orderId = r?.orderId;

      setSyncStates(prev => ({
        ...prev,
        [proposalId]: { status, orderId }
      }));

      // Poll while order sync is in progress
      if (["PENDING", "PROCESSING", "RETRY"].includes(status) && attempt < 6) {
        if (pollingTimersRef.current[proposalId]) {
          clearTimeout(pollingTimersRef.current[proposalId]);
        }
        // Bounded backoff; timers are cleared on unmount, and manual retry
        // restarts from attempt 1 against the same proposal identity.
        const delayMs = Math.min(8000, 1000 * 2 ** (attempt - 1));
        pollingTimersRef.current[proposalId] = setTimeout(() => {
          syncRef.current(proposalId, attempt + 1);
        }, delayMs);
      }
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    syncRef.current = checkOrderSync;
  }, [checkOrderSync]);

  // 1. Fetch Client's Jobs (prioritize getMyJobs if logged in, fallback to searchJobs)
  useEffect(() => {
    let cancelled = false;

    const fetchJobs = async () => {
      try {
        let jobList: JobSummary[] = [];

        if (token) {
          try {
            const myRes = await jobApi.getMyJobs({ page: 0, size: 50 });
            const pageData = (myRes as { result?: { data?: unknown[] } })?.result?.data;
            if (Array.isArray(pageData)) {
              jobList = pageData.map(j => {
                const item = j as Record<string, unknown>;
                return {
                  jobId: String(item.jobId),
                  title: String(item.title ?? uiCopy('c91d0a9361c')),
                  description: String(item.description ?? ""),
                  budgetMin: Number(item.budgetMin ?? 0),
                  budgetMax: Number(item.budgetMax ?? 0),
                  currency: String(item.currency ?? "VND"),
                  executionType: (item.executionType as JobSummary["executionType"]) || "DIGITAL",
                  status: String(item.status ?? "OPEN"),
                  applicationCount: Number(item.applicationCount ?? 0),
                  createdAt: String(item.createdAt ?? "").slice(0, 10)
                };
              });
            }
          } catch {
            jobList = [];
          }
        }

        if (!cancelled) {
          setJobs(jobList);
          if (!selectedJobId && jobList.length > 0) {
            setSelectedJobId(jobList[0].jobId);
          }
        }
      } catch {
        if (!cancelled) setJobs([]);
      }
    };

    fetchJobs();

    return () => {
      cancelled = true;
    };
  }, [token, selectedJobId, uiCopy]);

  // 2. Fetch Proposals for Selected Job
  useEffect(() => {
    if (!selectedJobId) {
      return;
    }
    let cancelled = false;

    const fetchProposals = async () => {
      try {
        const [propResult, appsResult] = await Promise.allSettled([
          jobApi.getJobProposals(selectedJobId, { page: 0, size: 50 }),
          jobApi.getJobApplications(selectedJobId, { page: 0, size: 50 }),
        ]);
        if (cancelled) return;
        setApplications(appsResult.status === "fulfilled" && Array.isArray(appsResult.value?.result?.data)
          ? appsResult.value.result.data : []);
        if (propResult.status !== "fulfilled") {
          setProposals([]);
          return;
        }
        const res = propResult.value;
        const providerNameByProviderId = new Map<string, string>();
        const providerNameByAppId = new Map<string, string>();
        if (appsResult.status === "fulfilled") {
          const appsData = (appsResult.value as { result?: { data?: Array<{
            applicationId?: string;
            providerId?: string;
            provider?: { providerId?: string; displayName?: string };
          }> } })?.result?.data;
          if (Array.isArray(appsData)) {
            for (const app of appsData) {
              const displayName = app.provider?.displayName;
              const pid = app.provider?.providerId || app.providerId;
              if (displayName && pid) providerNameByProviderId.set(pid, displayName);
              if (displayName && app.applicationId) providerNameByAppId.set(app.applicationId, displayName);
            }
          }
        }

        const apiData = (res as { result?: { data?: unknown[] } | unknown[] })?.result;
        const rawList = (apiData && typeof apiData === "object" && "data" in apiData
          ? (apiData as { data?: unknown[] }).data
          : apiData ?? (Array.isArray(res) ? res : [])) as Array<{
          proposalId: string;
          jobId: string;
          applicationId?: string;
          providerId?: string;
          price?: number;
          currency?: string;
          estimatedDays?: number;
          message?: string;
          terms?: string;
          status?: string;
          createdAt?: string;
          expiresAt?: string;
          provider?: {
            businessName?: string;
            providerProfileId?: string;
          };
        }>;

        if (Array.isArray(rawList)) {
          const mapped: ProposalItem[] = rawList.map(p => {
            const pid = p.providerId || p.provider?.providerProfileId;
            const resolvedName =
              (p.applicationId && providerNameByAppId.get(p.applicationId)) ||
              (pid && providerNameByProviderId.get(pid)) ||
              p.provider?.businessName ||
              tr("m1174");
            return {
              proposalId: p.proposalId,
              jobId: p.jobId,
              applicationId: p.applicationId,
              providerId: pid,
              providerName: resolvedName,
              price: Number(p.price || 0),
              currency: p.currency || "VND",
              estimatedDays: Number(p.estimatedDays || 1),
              message: p.message || "",
              terms: p.terms || undefined,
              status: (p.status as ProposalItem["status"]) || "PENDING",
              createdAt: p.createdAt ? p.createdAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
              expiresAt: p.expiresAt ? p.expiresAt.slice(0, 10) : undefined
            };
          });

          setProposals(mapped);

          // Check if there is already an accepted proposal, initiate order sync check
          const accepted = mapped.find(p => p.status === "ACCEPTED");
          if (accepted) {
            checkOrderSync(accepted.proposalId);
          }
        } else {
          setProposals([]);
        }
      } catch {
        if (!cancelled) setProposals([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchProposals();

    return () => {
      cancelled = true;
    };
  }, [selectedJobId, tr, checkOrderSync]);

  // Filter & sort proposals
  const list = useMemo(() => {
    return proposals.filter(p => {
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      return true;
    }).sort((a, b) => a.price - b.price);
  }, [proposals, statusFilter]);

  const hasAccepted = useMemo(
    () => proposals.some(p => p.status === "ACCEPTED"),
    [proposals]
  );

  // Accept Proposal
  const accept = async (id: string) => {
    if (!token) {
      onShowToast(uiCopy('c7033d4ec16'));
      return;
    }

    if (processingId) return; // Concurrency lock
    setProcessingId(id);

    try {
      const shownQuote = rewardQuotes[id];
      const quoteIsFresh = Boolean(shownQuote && Number.isFinite(Date.parse(shownQuote.expiresAt)) && Date.parse(shownQuote.expiresAt) > Date.now());
      if (!quoteIsFresh) {
        // First click only reveals the server quote; no mutation of proposal state.
        const receipt = await jobApi.getProposalRewardQuote(id);
        const next = receipt?.result;
        if (!next?.reference || !Number.isInteger(next.points) || !(Date.parse(next.expiresAt) > Date.now())) {
          throw new Error('Invalid or expired reward quote receipt');
        }
        setRewardQuotes(old => ({ ...old, [id]: next }));
        return;
      }

      // The proposal/job may have changed since the quote was displayed. Always
      // re-read the server quote immediately before accepting so a stale quote
      // can never be used to create an Order.
      const receipt = await jobApi.getProposalRewardQuote(id);
      const fresh = receipt?.result;
      if (!fresh?.reference || !Number.isInteger(fresh.points) || !(Date.parse(fresh.expiresAt) > Date.now())) {
        throw new Error('Invalid or expired reward quote receipt');
      }
      setRewardQuotes(old => ({ ...old, [id]: fresh }));

      const res = await jobApi.acceptProposal(id);
      const resResult = (res as { result?: { orderSyncStatus?: OrderSyncStatus; status?: OrderSyncStatus; orderId?: string } })?.result;
      const initialStatus: OrderSyncStatus = resResult?.orderSyncStatus || resResult?.status || "PENDING";
      const initialOrderId = resResult?.orderId;

      // Update proposal statuses locally
      setProposals(prev =>
        prev.map(p => (
          p.proposalId === id
            ? { ...p, status: "ACCEPTED" }
            : p.status === "PENDING"
            ? { ...p, status: "REJECTED" }
            : p
        ))
      );

      setSyncStates(prev => ({
        ...prev,
        [id]: { status: initialStatus, orderId: initialOrderId }
      }));

      onShowToast(tr("m1227"));

      // Poll sync status to see when Order is created in outbox
      checkOrderSync(id);
    } catch (err: unknown) {
      const code = (err as { code?: number | string })?.code;
      onShowToast(code === 3020 || code === 'ACCEPTANCE_DISABLED' ? tr('acceptanceDisabled') : (err as Error)?.message || tr("m1140"));
    } finally {
      setProcessingId(null);
    }
  };

  // Reject Proposal
  const reject = async (id: string) => {
    if (!token) {
      onShowToast(uiCopy('c7033d4ec16'));
      return;
    }

    if (processingId) return; // Concurrency lock
    setProcessingId(id);

    try {
      await jobApi.rejectProposal(id);
      setProposals(prev =>
        prev.map(p => (p.proposalId === id ? { ...p, status: "REJECTED" } : p))
      );
      onShowToast(tr("m1228"));
    } catch (err: unknown) {
      onShowToast((err as Error)?.message || tr("m1140"));
    } finally {
      setProcessingId(null);
    }
  };

  // Retry Order Creation if outbox failed
  const retryOrder = async (proposalId: string) => {
    setProcessingId(proposalId);
    try {
      await jobApi.retryOrder(proposalId);
      onShowToast(uiCopy('c6839a4e1e4'));
      checkOrderSync(proposalId);
    } catch (err: unknown) {
      onShowToast((err as Error)?.message || uiCopy('c22b76e9d14'));
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <main className={styles.wrap}>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>{tr("m1224")}</h1>
          <p className={styles.sub}>{tr("m1234")}</p>
        </div>

        <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
          <select
            value={selectedJobId}
            onChange={e => setSelectedJobId(e.target.value)}
            aria-label={tr("m1232")}
            className={styles.jobSelect}
            style={{
              minHeight: "44px",
              border: "1px solid var(--wg-border)",
              borderRadius: "10px",
              padding: "8px 12px",
              background: "var(--wg-surface)",
              fontWeight: 600,
              fontSize: "0.95rem"
            }}
          >
            {jobs.length === 0 ? (
              <option value="">{tr("m1217")}</option>
            ) : (
              jobs.map(j => (
                <option key={j.jobId} value={j.jobId}>
                  {j.title} ({j.applicationCount} {" "}{uiCopy('c3f550aab16')}</option>
              ))
            )}
          </select>

          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            aria-label={uiCopy('c59cee44999')}
            style={{
              minHeight: "44px",
              border: "1px solid var(--wg-border)",
              borderRadius: "10px",
              padding: "8px 12px",
              background: "var(--wg-surface)",
              fontSize: "0.92rem"
            }}
          >
            <option value="ALL">{uiCopy('c53b0861c2e')}</option>
            <option value="PENDING">{uiCopy('c1f3977950b')}</option>
            <option value="ACCEPTED">{uiCopy('c7846e1ac56')}</option>
            <option value="REJECTED">{uiCopy('c29bbbe234b')}</option>
          </select>
        </div>
      </div>

      <div role="tablist" style={{ display: "flex", gap: 12, marginBottom: 16 }}>
        <button type="button" role="tab" aria-selected={section === "proposals"} onClick={() => setSection("proposals")}>{lifecycle("proposals")}</button>
        <button type="button" role="tab" aria-selected={section === "applications"} onClick={() => setSection("applications")}>{lifecycle("applications")}</button>
      </div>

      {section === "applications" ? applications.length ? <ul className={styles.list}>
        {applications.map(app => <li key={app.applicationId} className={styles.item}>
          <strong>{app.provider?.displayName || app.applicationId}</strong><p>{app.message}</p><span>{app.status}</span>
        </li>)}
      </ul> : <p className={styles.empty}>{lifecycle("noApplications")}</p> : loading ? (
        <div style={{ textAlign: "center", padding: "40px 0" }}>
          <Loader2 size={32} className="spin" style={{ animation: "spin 1s linear infinite", color: "var(--wg-primary)" }} />
          <p className={styles.empty}>{tr("m1161")}</p>
        </div>
      ) : list.length === 0 ? (
        <p className={styles.empty}>{tr("m1235")}</p>
      ) : (
        <ul className={styles.list}>
          {list.map(p => {
            const sync = syncStates[p.proposalId];
            const isRowLocked = processingId === p.proposalId;

            return (
              <li key={p.proposalId} className={styles.item}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                  <div>
                    <strong className={styles.provider}>{p.providerName}</strong>
                    <div style={{ fontSize: "0.8rem", color: "var(--wg-text-muted)" }}>
                      {uiCopy('c41230105d9')}{" "}{p.createdAt}
                      {p.expiresAt && uiCopy('c0112218c51', { p0: (p.expiresAt) })}
                    </div>
                  </div>
                  <span
                    className={styles.status}
                    data-status={p.status}
                    style={{
                      padding: "4px 10px",
                      borderRadius: "6px",
                      background:
                        p.status === "ACCEPTED"
                          ? "#dcfce7"
                          : p.status === "REJECTED"
                          ? "#fee2e2"
                          : "#fef3c7",
                      color:
                        p.status === "ACCEPTED"
                          ? "#166534"
                          : p.status === "REJECTED"
                          ? "#991b1b"
                          : "#92400e"
                    }}
                  >
                    {p.status === "PENDING"
                      ? tr("m1237")
                      : p.status === "ACCEPTED"
                      ? tr("m1238")
                      : p.status === "REJECTED"
                      ? tr("m1239")
                      : p.status}
                  </span>
                </div>

                <div style={{ display: "flex", gap: "16px", alignItems: "baseline", marginTop: "4px" }}>
                  <span className={styles.bid}>{p.price.toLocaleString("vi-VN")} ₫</span>
                  <span style={{ fontSize: "0.88rem", color: "var(--wg-text-secondary)" }}>
                    {tr("m1236", { p0: p.estimatedDays })}
                  </span>
                </div>

                <p className={styles.msg}>{p.message}</p>

                {p.terms && (
                  <div className={styles.termsBox}>
                    <FileText size={14} style={{ display: "inline", marginRight: "4px", verticalAlign: "middle" }} />
                    <strong>{uiCopy('c9596c0a356')}</strong> {p.terms}
                  </div>
                )}

                {/* Order Outbox Sync Status Banner when proposal is accepted */}
                {p.status === "ACCEPTED" && (
                  <div
                    className={`${styles.syncBanner} ${
                      sync?.status === "SUCCEEDED"
                        ? styles.syncSuccess
                        : sync?.status === "FAILED"
                        ? styles.syncFailed
                        : styles.syncPending
                    }`}
                  >
                    {sync?.status === "SUCCEEDED" ? (
                      <>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <CheckCircle2 size={18} />
                          <span>{uiCopy('cffb8b53feb')}{" "}{sync.orderId ? uiCopy('cd96cd7ba0d', { p0: (sync.orderId.slice(0, 8)) }) : ""}</span>
                        </div>
                        {sync.orderId && (
                          <button
                            type="button"
                            className={styles.syncAction}
                            style={{ background: "#166534", color: "#ffffff" }}
                            onClick={() => onNavigate("order-payment", { orderId: sync.orderId })}
                          >
                            <ShoppingCart size={14} style={{ display: "inline", marginRight: "4px" }} />
                            {uiCopy('c087a45e3f6')}</button>
                        )}
                      </>
                    ) : sync?.status === "FAILED" ? (
                      <>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <XCircle size={18} />
                          <span>{uiCopy('c1a28277241')}</span>
                        </div>
                        <button
                          type="button"
                          className={styles.syncAction}
                          style={{ background: "#dc2626", color: "#ffffff" }}
                          disabled={isRowLocked}
                          onClick={() => retryOrder(p.proposalId)}
                        >
                          <RefreshCw size={14} style={{ display: "inline", marginRight: "4px" }} />
                          {uiCopy('cb179c96d87')}</button>
                      </>
                    ) : (
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <Loader2 size={16} className="spin" style={{ animation: "spin 1s linear infinite" }} />
                        <span>{uiCopy('c229b2af5e1')}</span>
                      </div>
                    )}
                  </div>
                )}

                {rewardQuotes[p.proposalId]&&<p role="status">{uiCopy('c7ce5c0f3ef')}{" "}{rewardQuotes[p.proposalId].points} {" "}{uiCopy('cc9b9f4ba4a')}{" "}{rewardQuotes[p.proposalId].remainingPairCap}{uiCopy('c0c82c667fe')}{" "}{rewardQuotes[p.proposalId].remainingProviderCap}{uiCopy('c88944d3f08')}</p>}
                {/* Accept & Reject Action buttons (with concurrency lock) */}
                {p.status === "PENDING" && !hasAccepted && (
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className={styles.primary}
                      disabled={Boolean(processingId)}
                      onClick={() => accept(p.proposalId)}
                      style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                    >
                      {isRowLocked ? (
                        <Loader2 size={16} className="spin" style={{ animation: "spin 1s linear infinite" }} />
                      ) : (
                        <CheckCircle2 size={16} aria-hidden="true" />
                      )}
                      {rewardQuotes[p.proposalId]?tr("m1240"):uiCopy('c6143fea77c')}
                    </button>
                    <button
                      type="button"
                      className={styles.ghost}
                      disabled={Boolean(processingId)}
                      onClick={() => reject(p.proposalId)}
                      style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                    >
                      <XCircle size={16} aria-hidden="true" />
                      {tr("m1241")}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
