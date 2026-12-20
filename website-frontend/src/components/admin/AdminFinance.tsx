"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations, useTranslations as useUiCopy } from "next-intl";
import { useState, type FormEvent } from "react";
import { Banknote, CheckCircle2, Hash } from "lucide-react";
import { adminApi, decodeToken, useAuthToken } from "@/components/shell/backend";
import { canMutateAdminSection, isReadOnlyOversight } from "./adminPolicy";
import { adminHref } from "./adminNav";
import {
  buildPayoutQueryParams,
  resolveActiveFeePolicy,
  summarizePayouts,
} from "./financeAndAuditModel";
import {
  ActorBadge,
  AdminTable,
  ConfirmDialog,
  FilterBar,
  IdBadge,
  KpiCard,
  Notice,
  PageHeader,
  ReadOnlyBanner,
  StatusBadge,
  cx,
  errorMessage,
  formatDate,
  formatMoney,
  useAdminArray,
} from "./ui";
import styles from "./admin.module.css";

type FeeVersion = {
  feePolicyVersionId: string;
  versionNo: number;
  successFeeRate: number;
  cancellationFeeRate: number;
  cancellationFeeCap: number;
  effectiveFrom: string;
  reason?: string;
};

type FeeAssessment = {
  feeAssessmentId: string;
  orderId: string;
  feeType: string;
  chargedParty: string;
  amount: number;
  outstandingAmount: number;
  status: string;
};

type Payout = {
  payoutId: string;
  payoutCode: string;
  userId?: string;
  amount: number;
  currency: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  status: string;
  verifiedBeneficiaryId?: string;
  externalReference?: string;
  manualConfirmation?: { id: string; proposedBy: string; reference: string; reason: string };
  failureReason?: string;
  createdAt: string;
};

type ReconciliationCase = {
  caseType: string;
  referenceId: string;
  code?: string;
  orderId?: string;
  amount?: number;
  status: string;
  committedSteps: string[];
  pendingStep: string;
  ledgerTransactionId?: string;
  since?: string;
};

const PAYOUT_STATUSES = ["REQUESTED", "PROCESSING", "UNKNOWN", "PAID", "FAILED", "CANCELLED"];
const PAYOUT_ACTIONS = {
  REQUESTED: ["processing", "failed"],
  PROCESSING: ["paid-manually", "paid", "failed", "unknown"],
  UNKNOWN: ["paid-manually", "paid", "failed"],
} as const;
type PayoutAction = (typeof PAYOUT_ACTIONS)[keyof typeof PAYOUT_ACTIONS][number];
const ASSESSMENT_STATUSES = ["OUTSTANDING", "COLLECTED", "WAIVED"];

function field(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}

export function FeePolicies() {
  const t = useTranslations("adminOperations");
  const locale = useLocale();
  const token = useAuthToken();
  const canMutate = canMutateAdminSection(token, "fees");
  const readOnly = isReadOnlyOversight(token, "fees");
  const rate = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  const versions = useAdminArray<FeeVersion>(adminApi.listFeeVersions, "feeVersions");
  const [assessmentStatus, setAssessmentStatus] = useState("OUTSTANDING");
  const assessments = useAdminArray<FeeAssessment>(() => adminApi.listFeeAssessments(assessmentStatus), assessmentStatus);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [successFeePct, setSuccessFeePct] = useState("10");
  const [cancelFeePct, setCancelFeePct] = useState("5");

  const activePolicy = resolveActiveFeePolicy(versions.items, nowMs);

  const toDecimalRate = (pctRaw: string) => {
    const parsed = Number(pctRaw);
    if (!Number.isFinite(parsed)) return NaN;
    return Number((parsed / 100).toFixed(6));
  };

  const successRatePayload = toDecimalRate(successFeePct);
  const cancelRatePayload = toDecimalRate(cancelFeePct);
  const exampleFee = Number.isFinite(successRatePayload) ? Math.round(1_000_000 * successRatePayload) : 0;

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canMutate || busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const effectiveFrom = field(data, "effectiveFrom");
    const reason = field(data, "reason");
    if (!reason) return setNotice({ tone: "error", message: t("reasonRequired") });
    setBusy(true);
    setNotice(null);
    try {
      await adminApi.createFeeVersion({
        successFeeRate: toDecimalRate(successFeePct),
        cancellationFeeRate: toDecimalRate(cancelFeePct),
        cancellationFeeCap: Number(field(data, "cancellationFeeCap")),
        ...(effectiveFrom ? { effectiveFrom: new Date(effectiveFrom).toISOString() } : {}),
        reason,
      });
      form.reset();
      setNowMs(Date.now());
      versions.reload();
      setNotice({ tone: "success", message: t("saved") });
    } catch (err) {
      setNotice({ tone: "error", message: errorMessage(err, t) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.stack}>
      <PageHeader title={t("fees")} />
      {readOnly && <ReadOnlyBanner />}

      <div className={cx(styles.card, styles.cardPad, styles.activePolicyCard)}>
        <div className={styles.sectionHeading}>
          <span className={styles.inlineLinks}>
            <CheckCircle2 size={18} aria-hidden="true" />
            {t("feeActiveTitle")}
          </span>
          {activePolicy && (
            <span className={cx(styles.badge, styles.badgeSuccess)}>
              {t("feeActiveBadge")} · v{activePolicy.versionNo}
            </span>
          )}
        </div>
        {activePolicy ? (
          <div className={styles.activePolicyGrid}>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("successRate")}</span>
              <span className={styles.activePolicyValue}>{rate.format(activePolicy.successFeeRate)}</span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("cancellationRate")}</span>
              <span className={styles.activePolicyValue}>{rate.format(activePolicy.cancellationFeeRate)}</span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("cancellationCap")}</span>
              <span className={styles.activePolicyValue}>{formatMoney(locale, activePolicy.cancellationFeeCap)}</span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("effectiveFrom")}</span>
              <span className={styles.detailValue}>{formatDate(activePolicy.effectiveFrom, locale)}</span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("reason")}</span>
              <span className={styles.detailValue}>{activePolicy.reason || "—"}</span>
            </div>
          </div>
        ) : (
          <p className={styles.pageSub}>{t("feeNoActivePolicy")}</p>
        )}
      </div>

      {canMutate && (
        <form className={cx(styles.card, styles.cardPad, styles.form)} onSubmit={create}>
          <h2>{t("newFeeVersion")}</h2>
          <p>{t("rateHint")}</p>
          <div className={styles.filters}>
            <label className={styles.field}>
              {t("feePercentLabel")}
              <input
                required
                name="successFeeRate"
                type="number"
                min="0"
                max="50"
                step="0.1"
                value={successFeePct}
                onChange={(e) => setSuccessFeePct(e.target.value)}
              />
              <span className={styles.cellSub}>
                {t("feeApiPayloadHint", { value: Number.isFinite(successRatePayload) ? successRatePayload : "—" })}
              </span>
            </label>
            <label className={styles.field}>
              {t("cancelPercentLabel")}
              <input
                required
                name="cancellationFeeRate"
                type="number"
                min="0"
                max="50"
                step="0.1"
                value={cancelFeePct}
                onChange={(e) => setCancelFeePct(e.target.value)}
              />
              <span className={styles.cellSub}>
                {t("feeApiPayloadHint", { value: Number.isFinite(cancelRatePayload) ? cancelRatePayload : "—" })}
              </span>
            </label>
            <label className={styles.field}>{t("cancellationCap")}<input required name="cancellationFeeCap" type="number" min="0" step="1" /></label>
            <label className={styles.field}>{t("effectiveFrom")}<input name="effectiveFrom" type="datetime-local" /></label>
          </div>
          <Notice>
            {t("feeExampleCalc", {
              fee: formatMoney(locale, exampleFee),
              net: formatMoney(locale, 1_000_000 - exampleFee),
            })}
          </Notice>
          <label className={styles.field}>{t("reason")}<textarea required name="reason" /></label>
          {notice && <Notice tone={notice.tone}>{notice.message}</Notice>}
          <div><button className={cx(styles.btn, styles.btnPrimary)} type="submit" disabled={busy}>{t("createVersion")}</button></div>
        </form>
      )}

      <AdminTable list={versions} paginate={false} headers={[t("version"), t("status"), t("successRate"), t("cancellationRate"), t("cancellationCap"), t("effectiveFrom"), t("reason")]}>
        {versions.items.map((version) => {
          const isCurrent = activePolicy?.feePolicyVersionId === version.feePolicyVersionId;
          const isFuture = Date.parse(version.effectiveFrom) > nowMs;
          return (
            <tr key={version.feePolicyVersionId}>
              <td>{version.versionNo}</td>
              <td>
                {isCurrent ? (
                  <span className={cx(styles.badge, styles.badgeSuccess)}>{t("feeActiveBadge")}</span>
                ) : isFuture ? (
                  <span className={cx(styles.badge, styles.badgeInfo)}>{t("feeScheduledBadge")}</span>
                ) : (
                  <span className={styles.badge}>{t("feeHistoricalBadge")}</span>
                )}
              </td>
              <td>{rate.format(version.successFeeRate)}</td>
              <td>{rate.format(version.cancellationFeeRate)}</td>
              <td>{formatMoney(locale, version.cancellationFeeCap)}</td>
              <td>{formatDate(version.effectiveFrom, locale)}</td>
              <td>{version.reason || "—"}</td>
            </tr>
          );
        })}
      </AdminTable>
      <PageHeader title={t("feeAssessments")} />
      <label className={styles.field}>
        {t("status")}
        <select value={assessmentStatus} onChange={(e) => setAssessmentStatus(e.target.value)}>
          {ASSESSMENT_STATUSES.map((status) => <option key={status}>{status}</option>)}
        </select>
      </label>
      <AdminTable list={assessments} paginate={false} headers={[t("order"), t("feeType"), t("chargedParty"), t("amount"), t("outstanding"), t("status")]}>
        {assessments.items.map((fee) => (
          <tr key={fee.feeAssessmentId}>
            <td><IdBadge id={fee.orderId} /></td><td>{fee.feeType}</td><td>{fee.chargedParty}</td>
            <td>{formatMoney(locale, fee.amount)}</td><td>{formatMoney(locale, fee.outstandingAmount)}</td>
            <td><StatusBadge status={fee.status} /></td>
          </tr>
        ))}
      </AdminTable>
    </section>
  );
}

export function AdminPayouts() {
  const searchParams = useSearchParams();
  const rawStatus = searchParams.get("status") ?? "";
  const initialStatus = PAYOUT_STATUSES.includes(rawStatus) ? rawStatus : "REQUESTED";
  return <AdminPayoutsContent key={initialStatus} initialStatus={initialStatus} />;
}

function AdminPayoutsContent({ initialStatus }: { initialStatus: string }) {
  const t = useTranslations("adminOperations");
  const locale = useLocale();
  const token = useAuthToken();
  const canMutate = canMutateAdminSection(token, "payouts");
  const readOnly = isReadOnlyOversight(token, "payouts");

  const [status, setStatus] = useState(initialStatus);
  const [queryInput, setQueryInput] = useState("");
  const [userIdInput, setUserIdInput] = useState("");
  const [applied, setApplied] = useState({ status: initialStatus, query: "", userId: "" });
  const [filterError, setFilterError] = useState<string | null>(null);

  const listKey = `payouts:${applied.status}:${applied.query}:${applied.userId}`;
  const list = useAdminArray<Payout>(() => {
    const built = buildPayoutQueryParams(applied);
    return adminApi.listPayouts(built.params);
  }, listKey);
  const [pending, setPending] = useState<{ payout: Payout; action: PayoutAction } | null>(null);
  const [saved, setSaved] = useState(false);
  const actorId = decodeToken(token)?.userId;
  const approval = pending?.action === "paid-manually" && pending.payout.manualConfirmation?.proposedBy !== actorId
    ? pending.payout.manualConfirmation : undefined;
  const manualActionLabel = (payout: Payout) => t(!payout.manualConfirmation ? "paid-manually"
    : payout.manualConfirmation.proposedBy === actorId ? "manualPayoutEdit" : "manualPayoutApprove");

  const summary = summarizePayouts(list.items);
  const showSummary = !list.loading && !list.error;

  const applyFilters = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const check = buildPayoutQueryParams({ status, query: queryInput, userId: userIdInput });
    if (check.error) {
      setFilterError(t("errInvalidUserId"));
      return;
    }
    setFilterError(null);
    setSaved(false);
    setApplied({ status, query: queryInput.trim(), userId: userIdInput.trim() });
  };

  const resetFilters = () => {
    setStatus("REQUESTED");
    setQueryInput("");
    setUserIdInput("");
    setFilterError(null);
    setSaved(false);
    setApplied({ status: "REQUESTED", query: "", userId: "" });
  };

  return (
    <section className={styles.stack}>
      <PageHeader title={t("payouts")} sub={t("payoutSub")} />
      {readOnly && <ReadOnlyBanner />}

      <div className={styles.ccKpiGrid}>
        <KpiCard
          label={t("payoutSummaryCount")}
          value={showSummary ? summary.count : "—"}
          hint={applied.status}
          icon={Hash}
          tone="info"
        />
        <KpiCard
          label={t("payoutSummaryAmount")}
          value={showSummary ? formatMoney(locale, summary.totalAmount, summary.currency) : "—"}
          hint={applied.status}
          icon={Banknote}
          tone="success"
        />
      </div>

      <FilterBar onSubmit={applyFilters} onReset={resetFilters}>
        <label className={styles.field}>
          {t("status")}
          <select
            value={status}
            onChange={(e) => {
              const next = e.target.value;
              setStatus(next);
              setSaved(false);
              const check = buildPayoutQueryParams({ status: next, query: queryInput, userId: userIdInput });
              if (!check.error) {
                setFilterError(null);
                setApplied({ status: next, query: queryInput.trim(), userId: userIdInput.trim() });
              }
            }}
          >
            {PAYOUT_STATUSES.map((state) => <option key={state}>{state}</option>)}
          </select>
        </label>
        <label className={styles.field}>
          {t("search")}
          <input
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder={t("payoutSearchPlaceholder")}
          />
        </label>
        <label className={styles.field}>
          {t("actorId")}
          <input
            value={userIdInput}
            onChange={(e) => setUserIdInput(e.target.value)}
            placeholder={t("uuidPlaceholder")}
          />
        </label>
        <button className={cx(styles.btn, styles.btnPrimary)} type="submit">{t("filter")}</button>
      </FilterBar>
      {filterError && <Notice tone="error">{filterError}</Notice>}
      {saved && <Notice tone="success">{t("saved")}</Notice>}

      <AdminTable
        list={list}
        paginate={false}
        headers={
          canMutate
            ? [t("reference"), t("actor"), t("bankAccount"), t("amount"), t("status"), t("createdAt"), t("actions")]
            : [t("reference"), t("actor"), t("bankAccount"), t("amount"), t("status"), t("createdAt")]
        }
      >
        {list.items.map((payout) => (
          <tr key={payout.payoutId}>
            <td>{payout.payoutCode}<div className={styles.cellSub}>{payout.externalReference}</div></td>
            <td><ActorBadge id={payout.userId} /></td>
            <td>{payout.bankCode} · {payout.accountNumber}<div className={styles.cellSub}>{payout.accountName}</div></td>
            <td>{formatMoney(locale, payout.amount, payout.currency)}</td>
            <td><StatusBadge status={payout.status} /><div className={styles.cellSub}>{payout.failureReason}</div>
              {payout.manualConfirmation && <div className={styles.cellSub}>{t("manualPayoutAwaitingApproval")}</div>}
            </td>
            <td>{formatDate(payout.createdAt, locale)}</td>
            {canMutate && (
              <td>
                <div className={styles.badgeRow}>
                  {PAYOUT_ACTIONS[payout.status as keyof typeof PAYOUT_ACTIONS]
                    ?.filter((action) => action !== "paid-manually" || payout.verifiedBeneficiaryId)
                    .map((action) => (
                      <button key={action} className={styles.btn} type="button" onClick={() => { setSaved(false); setPending({ payout, action }); }}>
                        {action === "paid-manually" ? manualActionLabel(payout) : t(action)}
                      </button>
                    ))}
                </div>
              </td>
            )}
          </tr>
        ))}
      </AdminTable>
      {canMutate && pending && <PaymentOperation
        title={pending.action === "paid-manually" ? manualActionLabel(pending.payout) : t(pending.action)}
        description={pending.payout.payoutCode + " · " + formatMoney(locale, pending.payout.amount, pending.payout.currency)}
        payoutSummary={{
          amount: formatMoney(locale, pending.payout.amount, pending.payout.currency),
          recipient: pending.payout.accountName,
          account: `${pending.payout.bankCode} · ${pending.payout.accountNumber}`,
        }}
        instructions={pending.action === "paid-manually" ? t(approval ? "manualPayoutApprovalInstructions" : "manualPayoutInstructions") : undefined}
        initialReference={pending.action === "paid-manually" ? pending.payout.manualConfirmation?.reference : undefined}
        initialReason={pending.action === "paid-manually" && !approval ? pending.payout.manualConfirmation?.reason : undefined}
        referenceReadOnly={Boolean(approval)}
        proposalReason={approval?.reason}
        requireReference={pending.action === "paid-manually" || pending.action === "paid" || pending.action === "failed"}
        requireEvidence={pending.action === "paid" || pending.action === "failed"}
        onSubmit={(input) => adminApi.markPayout(pending.payout.payoutId, pending.action,
          approval ? { ...input, manualConfirmationId: approval.id } : input)}
        onCancel={() => setPending(null)}
        onDone={() => {
          setPending(null);
          setSaved(true);
          if (pending.action === "processing") {
            setStatus("PROCESSING");
            setApplied((prev) => ({ ...prev, status: "PROCESSING" }));
          } else {
            list.reload();
          }
        }}
      />}
    </section>
  );
}

export function AdminReconciliation() {
  const t = useTranslations("adminOperations");
  const locale = useLocale();
  const token = useAuthToken();
  const canMutate = canMutateAdminSection(token, "reconciliation");
  const readOnly = isReadOnlyOversight(token, "reconciliation");
  const list = useAdminArray<ReconciliationCase>(adminApi.listReconciliationCases, "reconciliation");
  const [pending, setPending] = useState<ReconciliationCase | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const isTopUp = pending?.caseType === "TOP_UP_UNKNOWN";
  const start = (item: ReconciliationCase) => {
    setNotice(null);
    setPending(item);
  };

  return (
    <section className={styles.stack}>
      <PageHeader title={t("reconciliation")} />
      {readOnly && <ReadOnlyBanner />}
      {notice && <Notice tone="success">{notice}</Notice>}
      <AdminTable list={list} paginate={false} headers={[t("reference"), t("status"), t("amount"), t("committedSteps"), t("pendingStep"), t("createdAt"), t("actions")]}>
        {list.items.map((item) => (
          <tr key={item.referenceId}>
            <td><IdBadge id={item.code ?? item.orderId ?? item.referenceId} /><div className={styles.cellSub}>{item.caseType}</div></td>
            <td><StatusBadge status={item.status} /></td>
            <td>{formatMoney(locale, item.amount)}</td>
            <td>{item.committedSteps.join(", ")}<div className={styles.cellSub}>{item.ledgerTransactionId}</div></td>
            <td>{item.pendingStep}</td>
            <td>{formatDate(item.since, locale)}</td>
            <td>
              {canMutate && item.caseType === "TOP_UP_UNKNOWN" && <button className={styles.btn} type="button" onClick={() => start(item)}>{t("resolveTopUp")}</button>}
              {canMutate && item.caseType === "ORDER_SYNC_FAILED" && item.orderId && <button className={styles.btn} type="button" onClick={() => start(item)}>{t("retryOrderSync")}</button>}
              {item.caseType.startsWith("PAYOUT_") && <Link className={styles.btn} href={adminHref(locale, "payouts")}>{t("payouts")}</Link>}
            </td>
          </tr>
        ))}
      </AdminTable>
      {canMutate && pending && <PaymentOperation
        title={t(isTopUp ? "resolveTopUp" : "retryOrderSync")}
        description={pending.code ?? pending.orderId ?? pending.referenceId}
        requireOutcome={isTopUp}
        requireReference={isTopUp}
        requireEvidence={isTopUp}
        onSubmit={({ reason, result, externalReference, sourceEvidence }) => {
          if (isTopUp && result && externalReference) return adminApi.resolveTopUp(pending.referenceId, { reason, result, externalReference, sourceEvidence });
          if (!isTopUp && pending.orderId) return adminApi.retryOrderSync(pending.orderId, { reason });
          return Promise.reject(new Error(t("invalidCase")));
        }}
        onCancel={() => setPending(null)}
        onDone={() => { setPending(null); setNotice(t(isTopUp ? "saved" : "retryQueued")); list.reload(); }}
      />}
    </section>
  );
}

type PaymentEvidence = { sourceEvidence?: Record<string, string>; reason: string; externalReference?: string; result?: "SUCCEEDED" | "FAILED" };

function PaymentOperation({
  title, description, payoutSummary, instructions, initialReference, initialReason, referenceReadOnly, proposalReason,
  requireReference, requireOutcome, requireEvidence, onSubmit, onCancel, onDone,
}: {
  title: string;
  description: string;
  payoutSummary?: { amount: string; recipient: string; account: string };
  instructions?: string;
  initialReference?: string;
  initialReason?: string;
  referenceReadOnly?: boolean;
  proposalReason?: string;
  requireReference?: boolean;
  requireOutcome?: boolean;
  requireEvidence?: boolean;
  onSubmit: (input: PaymentEvidence) => Promise<unknown>;
  onCancel: () => void;
  onDone: () => void;
}) {
  const uiCopy = useUiCopy("ui");

  const t = useTranslations("adminOperations");
  const [reason, setReason] = useState(initialReason ?? "");
  const [reference, setReference] = useState(initialReference ?? "");
  const [sourceEvidence, setSourceEvidence] = useState<Record<string, string> | null>(null);
  const [result, setResult] = useState<"" | "SUCCEEDED" | "FAILED">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canSubmit = Boolean(reason.trim() && (!requireReference || reference.trim()) && (!requireOutcome || result) && (!requireEvidence || sourceEvidence));

  const confirm = async () => {
    if (!canSubmit || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        reason: reason.trim(),
        ...(reference.trim() && { externalReference: reference.trim() }),
        ...(result && { result }),
        ...(sourceEvidence && { sourceEvidence }),
      });
      onDone();
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog
      title={title}
      confirmLabel={t("confirm")}
      busy={busy}
      disabled={!canSubmit}
      onConfirm={confirm}
      onCancel={onCancel}
      body={<div className={styles.form}>
        {payoutSummary ? (
          <div className={styles.sectionCard}>
            <strong>{t("payoutConfirmHeading")}</strong>
            <div className={styles.detailGrid}>
              <div className={styles.detailItem}>
                <span className={styles.detailLabel}>{t("payoutConfirmAmount")}</span>
                <span className={styles.activePolicyValue}>{payoutSummary.amount}</span>
              </div>
              <div className={styles.detailItem}>
                <span className={styles.detailLabel}>{t("payoutConfirmRecipient")}</span>
                <span className={styles.detailValue}>{payoutSummary.recipient}</span>
              </div>
              <div className={styles.detailItem}>
                <span className={styles.detailLabel}>{t("payoutConfirmAccount")}</span>
                <span className={styles.mono}>{payoutSummary.account}</span>
              </div>
            </div>
            <p className={styles.stateError}>{t("payoutConfirmConsequence")}</p>
          </div>
        ) : (
          <p>{description}</p>
        )}
        {instructions && <p>{instructions}</p>}
        {proposalReason && <p>{t("manualPayoutProposalReason", { reason: proposalReason })}</p>}
        {requireOutcome && <label className={styles.field}>
          {t("gatewayResult")}
          <select required disabled={busy} value={result} onChange={(e) => setResult(e.target.value as typeof result)}>
            <option value="">{t("chooseResult")}</option>
            <option value="SUCCEEDED">{t("gatewaySuccess")}</option>
            <option value="FAILED">{t("gatewayFailed")}</option>
          </select>
        </label>}
        {requireEvidence && <label className={styles.field}>{uiCopy("c1e2f14a857")}<input type="file" accept="application/json,.json" disabled={busy} onChange={async e => {
          setSourceEvidence(null);
          try {
            const file = e.target.files?.[0];
            if (!file || file.size > 65536) throw new Error("Invalid evidence file");
            const value = JSON.parse(await file.text());
            if (!value || Array.isArray(value) || typeof value !== "object" || Object.values(value).some(v => typeof v !== "string")) throw new Error("Invalid signed evidence");
            setSourceEvidence(value);
          } catch (err) {
            setError(errorMessage(err, t));
          }
        }} /></label>}
        {requireReference && <label className={styles.field}>
          {t("bankReference")}
          <input required maxLength={255} value={reference} onChange={(e) => setReference(e.target.value)} readOnly={referenceReadOnly} disabled={busy} />
        </label>}
        <label className={styles.field}>
          {t("reason")}
          <textarea required maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} disabled={busy} />
        </label>
        {error && <Notice tone="error">{error}</Notice>}
      </div>}
    />
  );
}
