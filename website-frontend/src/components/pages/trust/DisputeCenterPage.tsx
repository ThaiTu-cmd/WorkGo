"use client";

// Trung Tâm Khiếu Nại Demo
import { useTranslations , useTranslations as useUiCopy } from "next-intl";
import { useEffect, useState, useRef } from "react";
import ScoreReviewHistory from "../provider/ScoreReviewHistory";
import PrivateAttachments from "../../common/PrivateAttachments";
import {
  ShieldAlert,
  FileText,
  Award,
  AlertTriangle,
  CheckCircle,
  Clock,
  Upload,
  ChevronDown,
  ChevronUp,
  Scale,
  RefreshCw,
  Send,
} from "lucide-react";
import type { CatalogFilterParams, PageKey } from "../../shell/MarketplaceShell";
import {
  trustApi,
  orderApi,
  useAuthToken,
  decodeToken,
} from "../../shell/backend";
import type {
  Dispute,
  DisputeKind,
  DisputeStatus,
  ReportTargetType,
  ReputationLedgerEntry,
  ProviderSanction,
  SanctionAppeal,
} from "./types";
import styles from "./DisputeCenterPage.module.css";

export type PageProps = {
  onNavigate: (page: PageKey, params?: CatalogFilterParams) => void;
  onShowToast: (message: string) => void;
  orderId?: string;
};

function stripHtml(s: unknown): string {
  return String(s ?? "").replace(/<[^>]*>/g, "");
}

function sanitizeText(s: unknown): string {
  return stripHtml(s).replace(/\s+/g, " ").trim();
}

// Only server-issued http(s) links may be rendered as evidence. Legacy data
// URLs from the old local-storage demo are never treated as business evidence.
function isSafeHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export const QUOTA_ERROR_MESSAGE = "storageQuota";

export default function DisputeCenterPage(props:PageProps){const token=useAuthToken();return <DisputeCenterContent key={String(decodeToken(token)?.userId??'guest')} {...props}/>;}
function DisputeCenterContent({
  onShowToast,
  orderId: initialOrderId,
}: PageProps) {
  const uiCopy = useUiCopy('ui');

  const tr = useTranslations("misc");
  const token = useAuthToken();
  const decoded = decodeToken(token);
  const providerId = (decoded as { providerId?: string })?.providerId;

  // Eligible orders for dispute/report picker
  const [eligibleDisputeOrders, setEligibleDisputeOrders] = useState<string[]>([]);
  const [loadingDisputeOrders, setLoadingDisputeOrders] = useState(Boolean(token && !initialOrderId));

  useEffect(() => {
    if (!token || initialOrderId) return undefined;
    let cancelled = false;
    orderApi
      .getMyOrders("CLIENT", 0, 50)
      .then((res: unknown) => {
        if (cancelled) return;
        const data = (res as { result?: { data?: unknown[] } })?.result?.data;
        const list = Array.isArray(data) ? data : [];
        const ids = list
          .map((o: unknown) => {
            const order = (o as { order?: { orderId?: string } })?.order ?? (o as { orderId?: string });
            return String(order?.orderId ?? "");
          })
          .filter(Boolean);
        setEligibleDisputeOrders(Array.from(new Set(ids)));
      })
      .catch(() => {
        if (!cancelled) setEligibleDisputeOrders([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingDisputeOrders(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, initialOrderId]);

  // Active tab
  const [activeTab, setActiveTab] = useState<"disputes" | "reputation" | "sanctions">("disputes");

  // Dispute / Report state
  const [items, setItems] = useState<Dispute[]>([]);
  const [filter, setFilter] = useState<"ALL" | DisputeStatus>("ALL");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [kind, setKind] = useState<DisputeKind>("DISPUTE");
  const [orderId, setOrderId] = useState(initialOrderId ?? "");
  const [targetType, setTargetType] = useState<ReportTargetType>("USER");
  const [targetId, setTargetId] = useState("");
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [supplementFile, setSupplementFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  // Supplement evidence state (per dispute)
  const [supplementingTicket, setSupplementingTicket] = useState<string | null>(null);
  const [submittingSupplement, setSubmittingSupplement] = useState(false);

  // Reputation & Ledger state
  const [reputationScore, setReputationScore] = useState<number | null>(null);
  const [reputationLedger, setReputationLedger] = useState<ReputationLedgerEntry[]>([]);

  // Sanctions & Appeal state
  const [sanctions, setSanctions] = useState<ProviderSanction[]>([]);
  const [appealRefId, setAppealRefId] = useState("");
  const [appealReason, setAppealReason] = useState("");
  const [appealExplanation, setAppealExplanation] = useState("");
  const [submittingAppeal, setSubmittingAppeal] = useState(false);
  const [submittedAppeals, setSubmittedAppeals] = useState<SanctionAppeal[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const supplementFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if(!expanded || !token)return;
    let active=true;
    trustApi.listEvidence(expanded).then((r: {result?: Array<{id:string;originalName:string;createdAt:string}>}) => {
      if(!active)return;
      setItems(old=>old.map(d=>d.id===expanded?{...d,supplementaryEvidences:(r.result??[]).map(f=>({fileId:f.id,evidenceUrl:'',note:f.originalName,submittedAt:f.createdAt}))}:d));
    }).catch(e=>{if(active)setError((e as Error).message);});
    trustApi.getDecisionProgress(expanded).then((r:{result?:Dispute['progress']})=>{if(active&&r.result)setItems(old=>old.map(d=>d.id===expanded?{...d,progress:r.result}:d));}).catch(()=>undefined);
    return ()=>{active=false;};
  },[expanded,token]);


  // 1. Fetch user disputes
  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;

    Promise.allSettled([trustApi.getMyDisputes({ size: 50 }), trustApi.getMyReports({ size: 50 })])
      .then(([disputesResponse, reportsResponse]) => {
        if (cancelled) return;
        const res = disputesResponse.status === 'fulfilled' ? disputesResponse.value as { result?: { data?: unknown[] } } : null;
        const apiDisputes = (res?.result?.data || (Array.isArray(res?.result) ? res.result : [])) as Array<{
          disputeId?: string;
          orderId?: string;
          reason?: string;
          description?: string;
          evidenceUrl?: string;
          status?: string;
          resolution?: string;
          createdAt?: string;
          resolvedAt?: string;
          openedBy?: string;
          openedByRole?: string;
        }>;

        if (Array.isArray(apiDisputes)) {
          const disputeItems: Dispute[] = apiDisputes
              .filter(d => Boolean(d.disputeId))
              .map(d => {
                const status = (d.status as DisputeStatus) || "OPEN";

                return {
                  id: d.disputeId!,
                  ticketId: d.disputeId!,
                  kind: "DISPUTE",
                  orderId: d.orderId || "",
                  openedBy: d.openedBy,
                  openedByRole: (d.openedByRole as "CLIENT" | "PROVIDER") || "CLIENT",
                  reason: d.reason || d.description || "",
                  description: d.description || "",
                  evidenceUrl: d.evidenceUrl || undefined,
                  status,
                  resolution: d.resolution,
                  resolvedAt: d.resolvedAt,
                  createdAt: d.createdAt ? d.createdAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
                };
              });
          const reportResult = reportsResponse.status === 'fulfilled' ? reportsResponse.value as { result?: { data?: unknown[] } } : null;
          const reports = (reportResult?.result?.data ?? []) as Array<{
            reportId: string; targetType: ReportTargetType; targetId: string; reason: string;
            description?: string; status: string; createdAt?: string; resolvedAt?: string;
          }>;
          const reportItems: Dispute[] = reports.filter(report => Boolean(report.reportId)).map(report => ({
            id: report.reportId, ticketId: report.reportId, kind: 'REPORT',
            orderId: `TARGET-${report.targetId}`, targetType: report.targetType, targetId: report.targetId,
            reason: report.reason, description: report.description,
            status: (report.status === 'PENDING' ? 'OPEN' : report.status === 'REVIEWING' ? 'UNDER_REVIEW' : report.status) as DisputeStatus,
            createdAt: report.createdAt?.slice(0, 10) ?? '', resolvedAt: report.resolvedAt,
          }));
          setItems([...disputeItems, ...reportItems]);
        }
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  // 2. Fetch Provider Reputation & Sanctions
  useEffect(() => {
    if (!token || !providerId) return undefined;
    let cancelled = false;

    // Fetch provider profile or reputation
    trustApi
      .getReputation(providerId)
      .then((res: { result?: { score?: number; ledger?: ReputationLedgerEntry[] } } | null) => {
        if (cancelled || !res?.result) return;
        if (typeof res.result.score === "number") setReputationScore(res.result.score);
        if (Array.isArray(res.result.ledger) && res.result.ledger.length > 0) {
          setReputationLedger(res.result.ledger);
        }
      })
      .catch(() => { if (!cancelled) { setReputationScore(null); setReputationLedger([]); } });
    trustApi.getReputationLedger(providerId).then((res: { result?: {content?: Array<{id:string;createdAt:string;kind:string;requestedDelta:number;appliedDelta:number;afterScore:number;orderId?:string;reason?:string}>} }) => {
      if (cancelled) return;
      setReputationLedger((res.result?.content ?? []).map(e => ({id:e.id,timestamp:e.createdAt,event:e.kind,
        source:'ADMIN_ADJUSTMENT',delta:e.appliedDelta,balance:e.afterScore,referenceId:e.orderId ?? '',note:e.reason})));
    }).catch(() => { if (!cancelled) setReputationLedger([]); });

    trustApi.getMyAppeals().then((r:{result?:Array<{id:string;sanctionId:string;explanation:string;status:'PENDING'|'ACCEPTED'|'REJECTED';submittedAt:string}>})=>{if(!cancelled&&Array.isArray(r.result))setSubmittedAppeals(r.result.map(a=>({...a,reason:uiCopy('cd191e6b2fe')})));}).catch(()=>undefined);
    // Fetch provider sanctions
    trustApi
      .getSanctions(providerId)
      .then((res: { result?: ProviderSanction[] } | null) => {
        if (cancelled || !res?.result) return;
        if (Array.isArray(res.result)) setSanctions(res.result.map((s: ProviderSanction & {effectiveAt?:string;actorId?:string;revokedAt?:string})=>({...s,type:'RESTRICTED',issuedAt:s.effectiveAt??s.issuedAt,issuedBy:s.actorId??s.issuedBy,status:s.revokedAt?'LIFTED':'ACTIVE'})));
      })
      .catch(() => {
        if (!cancelled) setSanctions([]);
      });

    return () => {
      cancelled = true;
    };
  }, [token, providerId, uiCopy]);

  const handleEvidenceFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEvidenceFile(e.target.files?.[0] ?? null);
  };
  const handleSupplementFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSupplementFile(e.target.files?.[0] ?? null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOrder = sanitizeText(orderId);
    const cleanTargetId = sanitizeText(targetId);
    const cleanReason = sanitizeText(reason);
    const cleanDesc = sanitizeText(description);

    if (!token) {
      setError(uiCopy('c186afb3178'));
      return;
    }

    if (kind === "DISPUTE") {
      if (cleanOrder.length < 2) {
        setError(tr("m1400")); // "Vui lòng nhập mã đơn hàng!"
        return;
      }
    } else if (cleanTargetId.length < 2) {
      setError(uiCopy('c92346c372f'));
      return;
    }

    // Reason must be >= 20 characters
    if (cleanReason.length < 20) {
      setError(uiCopy('cc9190d916f'));
      return;
    }

    setError("");
    setSubmitting(true);

    try {
      let newId = "";
      if (kind === "DISPUTE") {
        const res = await trustApi.createDispute({
          orderId: cleanOrder,
          reason: cleanReason,
          description: cleanDesc || cleanReason,
        });
        newId = res?.result?.disputeId ?? "";
      } else {
        const res = await trustApi.submitReport({
          targetType,
          targetId: cleanTargetId,
          reason: cleanReason,
          description: cleanDesc || cleanReason,
        });
        newId = res?.result?.reportId ?? "";
      }

      if (!newId) throw new Error("Invalid server case receipt");
      const newDispute: Dispute = {
        id: newId,
        ticketId: newId,
        kind,
        orderId: kind === "DISPUTE" ? cleanOrder : `TARGET-${cleanTargetId}`,
        targetType: kind === "REPORT" ? targetType : undefined,
        targetId: cleanTargetId,
        openedByRole: "CLIENT",
        reason: cleanReason,
        description: cleanDesc,
        status: "OPEN",
        createdAt: new Date().toISOString().slice(0, 10),
      };

      setItems(prev => [newDispute, ...prev]);

      // The case exists only after the server returns its ID. Evidence is then
      // uploaded as a real multipart file to the private evidence endpoint;
      // a failure here must never be reported as a successful submission.
      let evidenceError = "";
      if (evidenceFile && kind === "DISPUTE") {
        try {
          await trustApi.supplementEvidence(newId, evidenceFile);
        } catch (err) {
          evidenceError = (err as Error)?.message || uiCopy('c752cb37592');
        }
      }

      setEvidenceFile(null);
      setOrderId("");
      setTargetId("");
      setReason("");
      setDescription("");
      setShowCreateForm(false);
      setExpanded(newId);

      if (evidenceError) {
        const msg = uiCopy('c072b140fe1', { p0: (newId), p1: (evidenceError) });
        setError(msg);
        onShowToast(msg);
        return;
      }
      onShowToast(tr("m1403")); // "Đã gửi phiếu hỗ trợ, WorkGo sẽ phản hồi sớm!"
    } catch (err: unknown) {
      const msg = (err as Error)?.message || tr("m1140");
      setError(msg);
      onShowToast(msg);
    } finally {
      setSubmitting(false);
    }
  };

  // Cancel dispute
  const cancelDispute = async (id: string) => {
    try {
      await trustApi.cancelDispute(id, { reason: uiCopy('c1046ae5735') });
      setItems(prev =>
        prev.map(d =>
          d.id === id
            ? {
                ...d,
                status: "CANCELLED",
                resolution: uiCopy('ceebb761cac'),
                resolvedAt: new Date().toISOString().slice(0, 10),
              }
            : d
        )
      );
      onShowToast(uiCopy('c6b7fbf90d4'));
    } catch (err: unknown) {
      onShowToast((err as Error)?.message || uiCopy('ca1a046ffd8'));
    }
  };

  // Submit supplementary evidence on admin request
  const submitSupplement = async (ticketId: string) => {

    if (!supplementFile) {
      onShowToast(uiCopy('c1aac17eb72'));
      return;
    }

    setSubmittingSupplement(true);
    try {
      if (!supplementFile) throw new Error('Select an evidence file');
      await trustApi.supplementEvidence(ticketId, supplementFile);
      const evidence = await trustApi.listEvidence(ticketId) as { result?: Array<{ id: string; originalName: string; createdAt: string }> };
      if (!Array.isArray(evidence.result)) throw new Error(uiCopy('ca3035476db'));
      setItems(old => old.map(dispute => dispute.id === ticketId ? {
        ...dispute,
        supplementaryEvidences: (evidence.result ?? []).map(file => ({
          fileId: file.id, evidenceUrl: '', note: file.originalName, submittedAt: file.createdAt,
        })),
      } : dispute));
      setSupplementFile(null);
      setSupplementingTicket(null);
      onShowToast(uiCopy('c7167ac8533'));
    } catch (err: unknown) {
      onShowToast((err as Error)?.message || uiCopy('c0c27538fa2'));
    } finally {
      setSubmittingSupplement(false);
    }
  };

  // Submit Sanction Appeal
  const submitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRef = sanitizeText(appealRefId);
    const cleanReason = sanitizeText(appealReason);
    const cleanExp = sanitizeText(appealExplanation);

    if (cleanReason.length < 20) {
      onShowToast(uiCopy('c23a55a8eb7'));
      return;
    }

    setSubmittingAppeal(true);
    try {
      const res = await trustApi.submitAppeal({
        sanctionId: cleanRef,
        reason: cleanReason,
        explanation: cleanExp,
      });

      const appealId = res?.result?.id;
      if (!appealId) throw new Error("Invalid appeal receipt");
      setSubmittedAppeals(prev => [
        {
          id: appealId,
          sanctionId: cleanRef,
          reason: cleanReason,
          explanation: cleanExp,
          status: "PENDING",
          submittedAt: res.result.submittedAt,
        },
        ...prev,
      ]);

      setAppealRefId("");
      setAppealReason("");
      setAppealExplanation("");
      onShowToast(uiCopy('c407045ae69'));
    } catch (err: unknown) {
      onShowToast((err as Error)?.message || uiCopy('cff072745a8'));
    } finally {
      setSubmittingAppeal(false);
    }
  };

  const visible = items.filter(t => (filter === "ALL" ? true : t.status === filter));

  // Determine reputation tier
  const getReputationTier = (score: number) => {
    if (score >= 80) return { label: uiCopy('c5b85a1c20d'), cls: styles.tierA, maxOrders: uiCopy('cbf06a571c0') };
    if (score >= 60) return { label: uiCopy('c4d4d13a9c4'), cls: styles.tierB, maxOrders: uiCopy('cb65a84d121') };
    if (score >= 40) return { label: uiCopy('c03a89802b4'), cls: styles.tierC, maxOrders: uiCopy('cbc06a58967') };
    if (score >= 20) return { label: uiCopy('ccc094d1e02'), cls: styles.tierD, maxOrders: uiCopy('c0b2dd73bc1') };
    return { label: score < 5 ? uiCopy('c4e840d1e5a') : uiCopy('c4a2d6d2df6'), cls: styles.tierE, maxOrders: uiCopy('ccf02e11692') };
  };

  const currentTier = reputationScore === null ? {label:uiCopy('c9fba1e5033'),cls:styles.tierE,maxOrders:uiCopy('c1ca3202d89')} : getReputationTier(reputationScore);

  return (
    <main className={styles.wrap}>
      <h1 className={styles.title}>
        <ShieldAlert size={28} className={styles.titleIcon} aria-hidden="true" />
        {tr("m1410")}
      </h1>
      <p className={styles.sub}>{tr("m1412")}</p>

      {/* Tabs */}
      <nav className={styles.tabs} aria-label={uiCopy('cc26d181ce4')}>
        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === "disputes" ? styles.tabBtnActive : ""}`}
          onClick={() => setActiveTab("disputes")}
        >
          <FileText size={18} />
          {uiCopy('c419a62684c')}{items.length})
        </button>
        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === "reputation" ? styles.tabBtnActive : ""}`}
          onClick={() => setActiveTab("reputation")}
        >
          <Award size={18} />
          {uiCopy('cb0cfc73f1e')}{reputationScore ?? "?"}/100)
        </button>
        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === "sanctions" ? styles.tabBtnActive : ""}`}
          onClick={() => setActiveTab("sanctions")}
        >
          <AlertTriangle size={18} />
          {uiCopy('c1554397fc3')}{sanctions.length})
        </button>
      </nav>

      {/* TAB 1: DISPUTES & REPORTS */}
      {activeTab === "disputes" && (
        <>
          <div className={styles.actionBar}>
            <div className={styles.filterRow} role="group" aria-label={tr("m1405")}>
              {(["ALL", "OPEN", "UNDER_REVIEW", "RESOLVED", "CANCELLED"] as const).map(s => (
                <button
                  key={s}
                  type="button"
                  className={s === filter ? `${styles.chip} ${styles.chipActive}` : styles.chip}
                  aria-pressed={s === filter}
                  onClick={() => setFilter(s)}
                >
                  {s === "ALL"
                    ? uiCopy('c49c73a3150')
                    : s === "OPEN"
                    ? uiCopy('c98235c77e6')
                    : s === "UNDER_REVIEW"
                    ? uiCopy('c79928bd7d1')
                    : s === "RESOLVED"
                    ? uiCopy('c1c5b11f283')
                    : uiCopy('c2f777a90af')}
                </button>
              ))}
            </div>

            <button
              type="button"
              className={styles.toggleBtn}
              onClick={() => setShowCreateForm(prev => !prev)}
            >
              {showCreateForm ? uiCopy('c05f2c5c467') : uiCopy('cde54d019a9')}
            </button>
          </div>

          {/* Form */}
          {showCreateForm && (
            <form onSubmit={submit} noValidate className={styles.form}>
              <div className={styles.formHeader}>
                <h2 className={styles.formTitle}>
                  {kind === "DISPUTE" ? uiCopy('c5dce0419dd') : uiCopy('c2ac9037736')}
                </h2>
              </div>
              <div className={styles.row}>
                <label className={styles.field}>
                  <span>{tr("m1413")}</span>
                  <select value={kind} onChange={e => setKind(e.target.value as DisputeKind)}>
                    <option value="DISPUTE">{tr("m59")}</option>
                    <option value="REPORT">{tr("m1408")}</option>
                  </select>
                </label>

                {kind === "DISPUTE" ? (
                  <label className={styles.field}>
                    <span>{tr("m1416")}</span>
                    {initialOrderId || eligibleDisputeOrders.length === 0 ? (
                      <input
                        value={orderId}
                        onChange={e => setOrderId(e.target.value)}
                        placeholder={uiCopy('c20ebf597a4')}
                        disabled={Boolean(initialOrderId)}
                      />
                    ) : (
                      <select
                        value={orderId}
                        onChange={e => setOrderId(e.target.value)}
                        disabled={loadingDisputeOrders}
                      >
                        <option value="">{loadingDisputeOrders ? uiCopy('ca7f61c775a') : uiCopy('cef3c5fd865')}</option>
                        {eligibleDisputeOrders.map(id => (
                          <option key={id} value={id}>
                            {id}
                          </option>
                        ))}
                      </select>
                    )}
                  </label>
                ) : (
                  <label className={styles.field}>
                    <span>{uiCopy('cfc1303ea5c')}</span>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <select
                        value={targetType}
                        onChange={e => setTargetType(e.target.value as ReportTargetType)}
                        style={{ maxWidth: "120px" }}
                      >
                        <option value="USER">{uiCopy('cb512d97e7c')}</option>
                        <option value="JOB">{uiCopy('cad617a0fdd')}</option>
                        <option value="SERVICE">{uiCopy('c99785e73d2')}</option>
                        <option value="ORDER">{uiCopy('cdeb0a01de6')}</option>
                        <option value="REVIEW">{uiCopy('c5592bc3c9a')}</option>
                        <option value="MESSAGE">{uiCopy('c983ddc5027')}</option>
                      </select>
                      <input
                        value={targetId}
                        onChange={e => setTargetId(e.target.value)}
                        placeholder={uiCopy('cfbbcb8161f')}
                      />
                    </div>
                  </label>
                )}
              </div>

              <label className={styles.field}>
                <span>{tr("m1417")}</span>
                <input
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  placeholder={uiCopy('c3eb78c3306')}
                />
              </label>

              <label className={styles.field}>
                <span>{uiCopy('c1c5cb5a073')}</span>
                <textarea
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  rows={4}
                  placeholder={tr("m1404")}
                />
              </label>

              <div className={styles.uploadRow}>
                <label className={styles.field}>
                  <span>{tr("m1418")}</span>
                  <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                    <input
                      value={evidenceFile?.name ?? uiCopy('c08f35ed8c5')}
                      readOnly
                      aria-label={uiCopy('ce5ec08669a')}
                    />
                    <button
                      type="button"
                      className={styles.uploadBtn}
                      onClick={() => fileInputRef.current?.click()}
                      disabled={submitting || kind !== "DISPUTE"}
                    >
                      <Upload size={16} style={{ display: "inline", verticalAlign: "middle", marginRight: 4 }} />
                      {uiCopy('ccbddf25db8')}</button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*,.pdf"
                      className={styles.fileInput}
                      onChange={handleEvidenceFile}
                    />
                  </div>
                  <small>{uiCopy('cd4c8908152')}</small>
                </label>
              </div>

              {error ? <em className={styles.error}>{error}</em> : null}
              <div style={{ display: "flex", gap: "10px" }}>
                <button type="submit" className={styles.submit} disabled={submitting}>
                  {submitting ? uiCopy('cabf01d43de') : tr("m1419")}
                </button>
                <button
                  type="button"
                  className={styles.ghost}
                  onClick={() => setShowCreateForm(false)}
                >
                  {uiCopy('c74fcd3522b')}</button>
              </div>
            </form>
          )}

          {/* Dispute List */}
          {visible.length === 0 ? (
            <p className={styles.empty}>{tr("m1421")}</p>
          ) : (
            <ul className={styles.list}>
              {visible.map(t => (
                <li key={t.ticketId} className={styles.item}>
                  <button
                    type="button"
                    className={styles.itemHead}
                    aria-expanded={expanded === t.ticketId}
                    onClick={() => setExpanded(expanded === t.ticketId ? null : t.ticketId)}
                  >
                    <span className={styles.ticketId}>{t.ticketId}</span>
                    <span
                      className={`${styles.kind} ${t.kind === "REPORT" ? styles.kindReport : ""}`}
                    >
                      {t.kind === "REPORT" ? tr("m1408") : tr("m59")}
                    </span>
                    <span className={styles.order}>{uiCopy('c1299159003')}{" "}{t.orderId}</span>
                    <span className={styles.status} data-status={t.status}>
                      {t.status === "OPEN"
                        ? uiCopy('c98235c77e6')
                        : t.status === "UNDER_REVIEW"
                        ? uiCopy('c79928bd7d1')
                        : t.status === "RESOLVED" ||
                          t.status === "RESOLVED_CLIENT" ||
                          t.status === "RESOLVED_PROVIDER"
                        ? uiCopy('c1c5b11f283')
                        : uiCopy('c062dcc5b62')}
                    </span>
                    {expanded === t.ticketId ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </button>

                  {expanded === t.ticketId && (
                    <div className={styles.detail}>
                      <div className={styles.detailMeta}>
                        <span>{uiCopy('c8d6e9f11af')}{" "}{t.openedByRole || uiCopy('c2dfff33ef9')}</span>
                        <span>{uiCopy('c4572c8880b')}{" "}{t.createdAt}</span>
                        {t.resolvedAt && <span>{uiCopy('c2ae2c3ceb3')}{" "}{t.resolvedAt}</span>}
                      </div>

                      <p className={styles.reason}>{t.reason}</p>
                      {t.description && <p className={styles.description}>{t.description}</p>}

                      {t.evidenceUrl && isSafeHttpUrl(t.evidenceUrl) && (
                        <div className={styles.evidenceSection}>
                          <strong>{uiCopy('ce318895633')}{" "}</strong>
                          <a href={t.evidenceUrl} target="_blank" rel="noreferrer" className={styles.evidenceLink}>
                            {t.evidenceUrl}
                          </a>
                        </div>
                      )}

                      {t.progress&&<p>{uiCopy('c49552eede9')}{" "}{t.progress.operation} {" "}{uiCopy('c028cdc474b')}{" "}{t.progress.paymentStatus} {" "}{uiCopy('c9a544f86de')}{" "}{t.progress.orderStatus} {" "}{uiCopy('cc974d762d1')}{" "}{t.progress.timerStatus} {" "}{uiCopy('ce1b43b9ae8')}{" "}{t.progress.executionStatus} {t.progress.lastError}</p>}
                      {/* Supplementary Evidences List */}
                      {t.supplementaryEvidences && t.supplementaryEvidences.length > 0 && (
                        <div className={styles.evidenceSection}>
                          <strong>{uiCopy('c689d7b1113')}</strong>
                          <ul style={{ margin: "6px 0 0 16px", padding: 0 }}>
                            {t.supplementaryEvidences.map((ev, idx) => (
                              <li key={idx} style={{ marginBottom: 6 }}>
                                <span>[{ev.submittedAt}] </span>{ev.fileId && <button type="button" onClick={async()=>{try{const blob=await trustApi.downloadEvidence(ev.fileId);const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=ev.note??'evidence';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(err){onShowToast((err as Error).message);}}}>{uiCopy('cdbe6d2b515')}</button>}
                                <em>{ev.note || uiCopy('c6b12712907')}</em>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* DISPUTE TIMELINE */}
                      <div className={styles.timelineCard}>
                        <h3 className={styles.timelineTitle}>
                          <Clock size={16} /> {" "}{uiCopy('cf1ed56ed57')}</h3>
                        <div className={styles.timeline}>
                          <div className={styles.timelineItem}>
                            <span className={`${styles.timelineMarker} ${styles.markerDone}`} />
                            <h4 className={styles.timelineStepTitle}>{uiCopy('c8303aada60')}</h4>
                            <p className={styles.timelineStepDesc}>
                              {uiCopy('c59ed5a8924')}</p>
                            <span className={styles.timelineStepTime}>{t.createdAt}</span>
                          </div>

                          <div className={styles.timelineItem}>
                            <span
                              className={`${styles.timelineMarker} ${
                                t.status !== "OPEN" ? styles.markerDone : styles.markerActive
                              }`}
                            />
                            <h4 className={styles.timelineStepTitle}>{uiCopy('c0349e41089')}</h4>
                            <p className={styles.timelineStepDesc}>
                              {uiCopy('ca92a760798')}</p>
                          </div>

                          <div className={styles.timelineItem}>
                            <span
                              className={`${styles.timelineMarker} ${
                                t.supplementaryEvidences && t.supplementaryEvidences.length > 0
                                  ? styles.markerDone
                                  : t.status === "UNDER_REVIEW"
                                  ? styles.markerActive
                                  : ""
                              }`}
                            />
                            <h4 className={styles.timelineStepTitle}>{uiCopy('c9572a527e0')}</h4>
                            <p className={styles.timelineStepDesc}>
                              {uiCopy('c17588a64fa')}</p>
                          </div>

                          <div className={styles.timelineItem}>
                            <span
                              className={`${styles.timelineMarker} ${
                                t.status === "RESOLVED" ||
                                t.status === "RESOLVED_CLIENT" ||
                                t.status === "RESOLVED_PROVIDER"
                                  ? styles.markerDone
                                  : ""
                              }`}
                            />
                            <h4 className={styles.timelineStepTitle}>{uiCopy('ca03611be24')}</h4>
                            <p className={styles.timelineStepDesc}>
                              {uiCopy('c77bdeda242')}</p>
                            {t.resolvedAt && <span className={styles.timelineStepTime}>{t.resolvedAt}</span>}
                          </div>
                        </div>
                      </div>

                      {/* 3-WAY ADMIN DECISION & FINANCIAL SETTLEMENT */}
                      <div className={styles.decisionBox}>
                        <div className={styles.decisionHeader}>
                          <h4 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
                            <Scale size={18} /> {" "}{uiCopy('cee322becb0')}</h4>
                          {t.decision ? (
                            <span
                              className={`${styles.settlementBadge} ${
                                t.decision.settlementStatus === "SETTLED"
                                  ? styles.settlementSETTLED
                                  : t.decision.settlementStatus === "REFUNDED"
                                  ? styles.settlementREFUNDED
                                  : t.decision.settlementStatus === "SPLIT_COMPLETED"
                                  ? styles.settlementSPLIT
                                  : styles.settlementFROZEN
                              }`}
                            >
                              {uiCopy('c569c82cabe')}{" "}{t.decision.settlementStatus}
                            </span>
                          ) : (
                            <span className={`${styles.settlementBadge} ${styles.settlementFROZEN}`}>
                              {uiCopy('c274017e731')}</span>
                          )}
                        </div>

                        <div className={styles.decisionThreeGrid}>
                          <div
                            className={`${styles.decisionItem} ${
                              t.decision?.type === "RELEASE" ? styles.decisionSelected : ""
                            }`}
                          >
                            <span className={styles.decisionTypeTitle} style={{ color: "#16a34a" }}>
                              <CheckCircle size={16} /> {" "}{uiCopy('cf4161cc792')}</span>
                            <span className={styles.decisionTypeDesc}>
                              {uiCopy('c6c2eb105fb')}</span>
                          </div>

                          <div
                            className={`${styles.decisionItem} ${
                              t.decision?.type === "REFUND" ? styles.decisionSelected : ""
                            }`}
                          >
                            <span className={styles.decisionTypeTitle} style={{ color: "#0284c7" }}>
                              <RefreshCw size={16} /> {" "}{uiCopy('ce8fc9f3339')}</span>
                            <span className={styles.decisionTypeDesc}>
                              {uiCopy('c01e9dde168')}</span>
                          </div>

                          <div
                            className={`${styles.decisionItem} ${
                              t.decision?.type === "REJECT" ? styles.decisionSelected : ""
                            }`}
                          >
                            <span className={styles.decisionTypeTitle} style={{ color: "#9333ea" }}>
                              <Scale size={16} /> {" "}{uiCopy('c1041e83610')}</span>
                            <span className={styles.decisionTypeDesc}>
                              {uiCopy('ca87e1a7290')}</span>
                          </div>
                        </div>

                        {t.decision ? (
                          <div style={{ marginTop: 10, padding: "10px 12px", background: "#ffffff", borderRadius: 8, border: "1px solid var(--wg-border)" }}>
                            <strong>{uiCopy('ce2c4c5f86e')}{t.decision.type}): </strong>
                            <span>{t.decision.reason}</span>
                            <div style={{ fontSize: "0.8rem", color: "#64748b", marginTop: 4 }}>
                              {uiCopy('cb8b14ca210')}{" "}{t.decision.decidedAt}
                            </div>
                          </div>
                        ) : (
                          <div style={{ fontSize: "0.85rem", color: "#64748b", fontStyle: "italic", marginTop: 6 }}>
                            {uiCopy('c08a9fd702c')}</div>
                        )}
                      </div>

                      {/* SUPPLEMENT EVIDENCE ACCORDION */}
                      {supplementingTicket === t.ticketId ? (
                        <div className={styles.supplementBox}>
                          <h4 className={styles.supplementTitle}>
                            <Send size={16} style={{ display: "inline", verticalAlign: "middle", marginRight: 6 }} />
                            {uiCopy('cb571f4f8a4')}</h4>
                          <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                            {supplementFile && <span>{supplementFile.name}</span>}
                            <button
                              type="button"
                              className={styles.uploadBtn}
                              onClick={() => supplementFileInputRef.current?.click()}
                            >
                              {uiCopy('c68de73a59c')}</button>
                            <input
                              ref={supplementFileInputRef}
                              type="file"
                              accept="image/*,.pdf"
                              style={{ display: "none" }}
                              onChange={handleSupplementFile}
                            />
                          </div>
                          <div style={{ display: "flex", gap: "10px", marginTop: 6 }}>
                            <button
                              type="button"
                              className={styles.submit}
                              onClick={() => submitSupplement(t.ticketId)}
                              disabled={submittingSupplement}
                            >
                              {submittingSupplement ? uiCopy('cabf01d43de') : uiCopy('c9c5552ca9a')}
                            </button>
                            <button
                              type="button"
                              className={styles.ghost}
                              onClick={() => setSupplementingTicket(null)}
                            >
                              {uiCopy('c5d54c2a1a3')}</button>
                          </div>
                        </div>
                      ) : null}

                      {/* Actions */}
                      <div className={styles.actionRow}>
                        {t.status === "OPEN" || t.status === "UNDER_REVIEW" ? (
                          <>
                            <button
                              type="button"
                              className={styles.ghost}
                              onClick={() => setSupplementingTicket(t.ticketId)}
                            >
                              {uiCopy('c4a5955514b')}</button>
                            <button
                              type="button"
                              className={styles.dangerBtn}
                              onClick={() => cancelDispute(t.id)}
                            >
                              {uiCopy('c521e620770')}</button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {/* TAB 2: PROVIDER REPUTATION (0..100) & HISTORY LEDGER */}
      {activeTab === "reputation" && (
        <div className={styles.reputationWrap}>
          {providerId && <ScoreReviewHistory providerId={providerId} />}
          {/* Reputation Card */}
          <div className={styles.reputationCard}>
            <div className={styles.scoreCircle}>
              <span className={styles.scoreNum}>{reputationScore ?? "?"}</span>
              <span className={styles.scoreMax}>{uiCopy('c4e300788ec')}</span>
            </div>

            <div className={styles.reputationDetails}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 700 }}>{uiCopy('c78e9245ee5')}</h2>
                <span className={`${styles.tierBadge} ${currentTier.cls}`}>
                  {currentTier.label}
                </span>
              </div>
              <p style={{ margin: "4px 0 0 0", color: "var(--wg-text-secondary)", fontSize: "0.9rem" }}>
                {uiCopy('c15cf518bce')}{" "}<strong>{currentTier.maxOrders}</strong>{uiCopy('cc0296fbe0e')}</p>

              {/* Policy Quick Cards */}
              <div className={styles.policyGrid}>
                <div className={styles.policyItem}>
                  <span>{uiCopy('c1bc92ecd88')}</span>
                  <strong style={{ color: "#16a34a" }}>{uiCopy('cc15eeecc12')}</strong>
                </div>
                <div className={styles.policyItem}>
                  <span>{uiCopy('c37a66b244b')}</span>
                  <strong>{uiCopy('caead33851d')}</strong>
                </div>
                <div className={styles.policyItem}>
                  <span>{uiCopy('cb244989539')}</span>
                  <strong style={{ color: "#dc2626" }}>{uiCopy('cdd2a106a8a')}</strong>
                </div>
                <div className={styles.policyItem}>
                  <span>{uiCopy('c252fb0ca22')}</span>
                  <strong style={{ color: "#dc2626" }}>{uiCopy('c608448c9d0')}</strong>
                </div>
                <div className={styles.policyItem}>
                  <span>{uiCopy('cc92e089c8f')}</span>
                  <strong style={{ color: "#dc2626" }}>{uiCopy('c9bafa1bc90')}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* History Ledger Table */}
          <div className={styles.ledgerCard}>
            <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>
              {uiCopy('c591cce7df3')}</h3>
            <p style={{ margin: "4px 0 12px 0", color: "var(--wg-text-secondary)", fontSize: "0.85rem" }}>
              {uiCopy('c203ba41c6e')}</p>

            <table className={styles.ledgerTable}>
              <thead>
                <tr>
                  <th>{uiCopy('cb295fd620d')}</th>
                  <th>{uiCopy('c56d0748695')}</th>
                  <th>{uiCopy('cf235d93f10')}</th>
                  <th>{uiCopy('c8882206cbf')}</th>
                  <th>{uiCopy('ce3c491da64')}</th>
                </tr>
              </thead>
              <tbody>
                {reputationLedger.map(entry => (
                  <tr key={entry.id}>
                    <td>{entry.timestamp}</td>
                    <td>
                      <div>{entry.event}</div>
                      {entry.note && (
                        <small style={{ color: "var(--wg-text-secondary)" }}>{entry.note}</small>
                      )}
                    </td>
                    <td>
                      <span className={styles.refBadge}>{entry.referenceId}</span>
                    </td>
                    <td>
                      <span className={entry.delta >= 0 ? styles.deltaPos : styles.deltaNeg}>
                        {entry.delta >= 0 ? `+${entry.delta}` : entry.delta}
                      </span>
                    </td>
                    <td>
                      <strong>{entry.balance}</strong> / 100
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SANCTIONS CARD & APPEAL FORM */}
      {activeTab === "sanctions" && (
        <div className={styles.sanctionsWrap}>
          {/* Active Sanction Card */}
          <div
            className={`${styles.sanctionCard} ${
              sanctions.length === 0 ? styles.cleanCard : styles.warningCard
            }`}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {sanctions.length === 0 ? (
                  <CheckCircle size={28} color="#10b981" />
                ) : (
                  <AlertTriangle size={28} color="#ef4444" />
                )}
                <div>
                  <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>
                    {sanctions.length === 0
                      ? uiCopy('c7edc79c199')
                      : uiCopy('c1324ca17f7')}
                  </h3>
                  <p style={{ margin: "2px 0 0 0", color: "var(--wg-text-secondary)", fontSize: "0.85rem" }}>
                    {sanctions.length === 0
                      ? uiCopy('c185e7fc79f')
                      : uiCopy('c48026257f7')}
                  </p>
                </div>
              </div>
            </div>

            {sanctions.length > 0 && (
              <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 12 }}>
                {sanctions.map(s => (
                  <div key={s.id} style={{ padding: 12, border: "1px solid var(--wg-border)", borderRadius: 10, background: "#fef2f2" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "0.95rem" }}>
                      <span>{uiCopy('ca6b0862f73')}{" "}{s.id}</span>
                      <span style={{ color: "#b91c1c" }}>{uiCopy('ce860692be4')}{" "}{s.type} {" "}{uiCopy('cf8a1766198')}{" "}{s.scope})</span>
                    </div>
                    <p style={{ margin: "6px 0", fontSize: "0.9rem" }}>{uiCopy('c3596071bbe')}{" "}{s.reason}</p>
                    <div style={{ fontSize: "0.8rem", color: "#64748b" }}>
                      {uiCopy('cb8b14ca210')}{" "}{s.issuedAt} {s.expiresAt ? uiCopy('cc6455d1487', { p0: (s.expiresAt) }) : uiCopy('c6492eb0430')} {" "}{uiCopy('c6ecdc7588f')}{" "}{s.issuedBy}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sanction Appeal Form */}
          <div className={styles.appealCard}>
            <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
              <Scale size={20} color="var(--wg-primary)" /> {" "}{uiCopy('c6e06fdbb67')}</h3>
            <p style={{ margin: "4px 0 16px 0", color: "var(--wg-text-secondary)", fontSize: "0.88rem" }}>
              {uiCopy('c0a898e5a54')}</p>

            {/^[0-9a-f-]{36}$/i.test(appealRefId) && <PrivateAttachments key={appealRefId} kind="sanction" id={appealRefId} />}
            <form onSubmit={submitAppeal} noValidate className={styles.form} style={{ marginTop: 0, boxShadow: "none", border: "none", padding: 0 }}>
              <div className={styles.row}>
                <label className={styles.field}>
                  <span>{uiCopy('c183d0648fd')}</span>
                  <input
                    value={appealRefId}
                    onChange={e => setAppealRefId(e.target.value)}
                    placeholder={uiCopy('c113cf14d4b')}
                  />
                </label>
              </div>

              <label className={styles.field}>
                <span>{uiCopy('c9ee6f0c955')}</span>
                <input
                  value={appealReason}
                  onChange={e => setAppealReason(e.target.value)}
                  placeholder={uiCopy('ceba8e690db')}
                />
              </label>

              <label className={styles.field}>
                <span>{uiCopy('c577245c91b')}</span>
                <textarea
                  value={appealExplanation}
                  onChange={e => setAppealExplanation(e.target.value)}
                  rows={4}
                  placeholder={uiCopy('c634b9bfcad')}
                />
              </label>

              <button type="submit" className={styles.submit} disabled={submittingAppeal}>
                {submittingAppeal ? uiCopy('c7a1ff20ae8') : uiCopy('c1c357dad89')}
              </button>
            </form>

            {/* List of submitted appeals */}
            {submittedAppeals.length > 0 && (
              <div style={{ marginTop: 20 }}>
                <h4 style={{ margin: "0 0 10px 0", fontSize: "0.95rem" }}>{uiCopy('c48b918977c')}</h4>
                <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
                  {submittedAppeals.map(a => (
                    <li key={a.id} style={{ padding: 12, border: "1px solid var(--wg-border)", borderRadius: 8, background: "#f8fafc" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "0.9rem" }}>
                        <span>{uiCopy('ce8e7011c9d')}{a.id} {" "}{uiCopy('cd49e2fa6ab')}{" "}{a.sanctionId || uiCopy('c4162aa31ad')})</span>
                        <span style={{ color: "#d97706" }}>{uiCopy('c7c5bb10db3')}{" "}{a.status}</span>
                      </div>
                      <p style={{ margin: "4px 0", fontSize: "0.88rem" }}>{a.reason}</p>
                      <small style={{ color: "#94a3b8" }}>{uiCopy('c450468ba11')}{" "}{a.submittedAt}</small>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
