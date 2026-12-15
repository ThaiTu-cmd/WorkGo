"use client";

import { useTranslations , useTranslations as useUiCopy } from "next-intl";
import { useEffect, useRef, useState } from "react";
import {
  CreditCard,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  ArrowRight,
  RefreshCw,
  Wallet
} from "lucide-react";
import type { CatalogFilterParams, PageKey } from "../../shell/MarketplaceShell";
import {
  paymentApi,
  paymentErrorMessage,
  newIdempotencyKey,
  useAuthToken,
  MOCK_PAYMENT_ENABLED,
  TOP_UP_MINIMUM_VND
} from "../../shell/backend";
import type { TopUpStatus } from "./paymentTypes";
import styles from "./PaymentGatewayPage.module.css";

export type PageProps = {
  onNavigate: (page: PageKey, params?: CatalogFilterParams) => void;
  onShowToast: (message: string) => void;
  params?: CatalogFilterParams;
  onTrackTopUp?: (id?: string) => void;
};

type Tab = "VNPAY" | "MOMO" | "MOCK";

const PRESET_AMOUNTS = [50000, 100000, 200000, 500000, 1000000, 2000000];

export default function PaymentGatewayPage({
  onNavigate,
  onShowToast,
  params,
  onTrackTopUp
}: PageProps) {
  const uiCopy = useUiCopy('ui');

  const tr = useTranslations("misc");
  const walletTr = useTranslations("orderWallet");
  const token = useAuthToken();
  const [tab, setTab] = useState<Tab>("VNPAY");
  const [amountRaw, setAmountRaw] = useState(() => {
    if (params?.amount && Number(params.amount) > 0) return String(params.amount);
    if (typeof window !== "undefined") {
      const qAmount = new URLSearchParams(window.location.search).get("amount");
      if (qAmount && Number(qAmount) > 0) return qAmount;
    }
    return "500000";
  });
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submission = useRef(false);
  const attempt = useRef<{ amount: number; gateway: string; key: string } | null>(null);

  // Debt & Wallet balance state
  const [debtAmount, setDebtAmount] = useState(0);

  // Active top-up transaction tracking & UNKNOWN polling
  const [activeTopUpId, setActiveTopUpId] = useState<string | null>(() => {
    if (params?.topUpId) return params.topUpId;
    if (typeof window !== "undefined") {
      return new URLSearchParams(window.location.search).get("topUpId") || null;
    }
    return null;
  });
  const [topUpStatus, setTopUpStatus] = useState<TopUpStatus | null>(() => {
    if (params?.topUpId) return "PENDING";
    if (typeof window !== "undefined") {
      const qTopUpId = new URLSearchParams(window.location.search).get("topUpId");
      if (qTopUpId) return "PENDING";
    }
    return null;
  });
  const [topUpAmount, setTopUpAmount] = useState<number>(0);
  const [topUpCode, setTopUpCode] = useState<string | null>(null);
  const [hostedUrl, setHostedUrl] = useState<string | null>(null);
  const [refreshAttempt, setRefreshAttempt] = useState(0);
  const [pollCount, setPollCount] = useState<number>(0);

  // Check current debt on mount if logged in
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    paymentApi.getWallet().then(res => {
      if (cancelled) return;
      const data = (res as { result?: Record<string, unknown> })?.result ?? res ?? {};
      const debt = Number(data.outstandingFee ?? 0);
      if (debt > 0) {
        setDebtAmount(debt);
        setAmountRaw(String(debt));
      }
    }).catch(() => {
      // Ignore wallet fetch error in guest mode
    });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const notify = useRef(onShowToast);
  useEffect(() => { notify.current = onShowToast; }, [onShowToast]);
  useEffect(() => {
    if (!activeTopUpId || !token) return undefined;
    let stopped = false;
    let count = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      try {
        const res = await paymentApi.getTopUp(activeTopUpId);
        if (stopped) return;
        const data = (res as { result?: Record<string, unknown> })?.result;
        if (!data?.status) throw new Error(walletTr('topUpUnavailable'));
        const status = data.status as TopUpStatus;
        setTopUpStatus(status);
        setTopUpAmount(Number(data.amount));
        if (data.gateway === 'VNPAY' || data.gateway === 'MOMO' || data.gateway === 'MOCK') setTab(data.gateway);
        setTopUpCode(data.gateway === 'MOCK' && typeof data.topUpCode === 'string' ? data.topUpCode : null);
        setHostedUrl(data.gateway !== 'MOCK' && typeof data.paymentUrl === 'string' ? data.paymentUrl : null);
        setError('');
        if (status === 'SUCCEEDED') {
          notify.current(walletTr('topUpConfirmed'));
          return;
        }
        if (status === 'FAILED') return;
      } catch (err) {
        if (stopped) return;
        setError(paymentErrorMessage(err));
      }
      count += 1;
      setPollCount(count);
      if (count < 20) timer = setTimeout(() => { void check(); }, 2500);
    };
    void check();
    return () => { stopped = true; clearTimeout(timer); };
  }, [activeTopUpId, token, refreshAttempt, walletTr]);
  const handlePresetSelect = (val: number) => {
    setAmountRaw(String(val));
    setError("");
  };

  const confirm = async () => {
    if (submission.current) return;
    const amount = /^\d+$/.test(amountRaw.trim()) ? Number(amountRaw) : NaN;
    if (!Number.isFinite(amount) || amount <= 0) {
      setError(tr("m1265"));
      return;
    }
    if (!Number.isSafeInteger(amount) || amount < TOP_UP_MINIMUM_VND) {
      setError(walletTr('topUpMinimum', { p0: TOP_UP_MINIMUM_VND.toLocaleString() }));
      return;
    }
    setError("");

    if (!token) {
      onShowToast(uiCopy('c619296c15d'));
      onNavigate("login");
      return;
    }

    submission.current = true;
    setIsSubmitting(true);
    setTopUpAmount(amount);

    try {
      const gateway = tab;
      const paymentMethod = "QR";
      if (attempt.current?.amount !== amount || attempt.current.gateway !== gateway) {
        attempt.current = { amount, gateway, key: newIdempotencyKey() };
      }

      const res = await paymentApi.createTopUp({
        amount,
        gateway,
        paymentMethod
      }, attempt.current.key);

      const data = (res as { result?: Record<string, unknown> })?.result ?? res ?? {};
      if (typeof data.topUpId !== "string") throw new Error(tr("m1303"));
      attempt.current = null;
      const topUpId = data.topUpId;
      onTrackTopUp?.(topUpId);
      const paymentUrl = data.paymentUrl ? String(data.paymentUrl) : null;
      const initialStatus = (data.status ?? "PENDING") as TopUpStatus;

      setActiveTopUpId(topUpId);
      setTopUpCode(gateway === "MOCK" && typeof data.topUpCode === "string" ? data.topUpCode : null);
      setHostedUrl(gateway !== 'MOCK' ? paymentUrl : null);
      setTopUpStatus(initialStatus);
      setPollCount(0);

      // In real mode with hosted paymentUrl (VNPay / MoMo)
      if (gateway !== "MOCK" && paymentUrl && typeof window !== "undefined") {
        window.location.assign(paymentUrl);
        return;
      }

      onShowToast(uiCopy('c64fd250246'));
    } catch (err: unknown) {
      const code = Number((err as { code?: number })?.code);
      const msg = code === 3505 ? walletTr('topUpLimits')
        : code === 3301 || /not configured/i.test((err as Error)?.message ?? '') ? walletTr('gatewayUnavailable')
        : paymentErrorMessage(err);
      setError(msg);
      onShowToast(msg);
    } finally {
      submission.current = false;
      setIsSubmitting(false);
    }
  };

  const handleSimulateMock = async (success: boolean) => {
    if (!activeTopUpId || !topUpCode || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await paymentApi.simulateMockTopUp(topUpCode, success);
      setRefreshAttempt(value => value + 1);
    } catch (err) {
      setError(paymentErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    onTrackTopUp?.();
    setActiveTopUpId(null);
    setTopUpCode(null);
    setTopUpStatus(null);
    setPollCount(0);
    setError("");
  };

  return (
    <main className={styles.wrap}>
      <div className={styles.card}>
        <h1 className={styles.title}>
          <CreditCard size={24} className={styles.titleIcon} aria-hidden="true" />
          {tr("m1272")}
        </h1>

        <div
          style={{
            padding: "12px 16px",
            backgroundColor: "var(--warning-bg, #fef3c7)",
            border: "1px solid var(--border-default, #fde68a)",
            borderRadius: "8px",
            color: "var(--text-primary, #92400e)",
            fontSize: "0.85rem",
            fontWeight: 500,
            lineHeight: 1.5
          }}
        >
          <strong>{walletTr('topUpDescription')}</strong>
        </div>

        {debtAmount > 0 ? (
          <div className={styles.debtBanner} role="alert">
            <AlertTriangle size={20} style={{ flexShrink: 0 }} />
            <div>
              <strong>{uiCopy('c2ffd0bf92f')}{" "}{debtAmount.toLocaleString("vi-VN")} ₫</strong>
              <div style={{ fontSize: "0.82rem", marginTop: "2px" }}>
                {uiCopy('c4f08c2bc90')}</div>
            </div>
          </div>
        ) : null}

        {/* Status view during or after transaction */}
        {activeTopUpId && topUpStatus ? (
          <div
            className={`${styles.statusCard} ${
              topUpStatus === "SUCCEEDED"
                ? styles.statusSuccess
                : topUpStatus === "FAILED"
                ? styles.statusFailed
                : topUpStatus === "UNKNOWN"
                ? styles.statusUnknown
                : styles.statusPending
            }`}
          >
            {topUpStatus === "PENDING" || topUpStatus === "INITIATED" ? (
              <>
                <Loader2 size={36} color="var(--primary, #1677FF)" className="animate-spin" />
                <h2 className={styles.statusTitle}>{uiCopy('c5b71f67d6a')}</h2>
                <p className={styles.statusDesc}>
                  {uiCopy('ceb5cfc6d7f')}{" "}{tab}{uiCopy('cd8efc6a059')}{" "}{pollCount + 1}/20).
                </p>
                {hostedUrl && <a href={hostedUrl} target="_blank" rel="noopener noreferrer">{walletTr('openTopUpGateway')}</a>}
                <button type="button" onClick={() => setRefreshAttempt(value => value + 1)}>{walletTr('checkTopUp')}</button>
                {MOCK_PAYMENT_ENABLED && topUpCode ? (
                  <div className={styles.statusActions}>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => handleSimulateMock(true)}
                      disabled={isSubmitting}
                    >
                      {uiCopy('c750b389b5b')}</button>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => handleSimulateMock(false)}
                      disabled={isSubmitting}
                    >
                      {uiCopy('cfe67e59dbd')}</button>
                  </div>
                ) : null}
              </>
            ) : topUpStatus === "UNKNOWN" ? (
              <>
                <AlertTriangle size={36} color="var(--warning)" />
                <h2 className={styles.statusTitle} style={{ color: "var(--warning)" }}>
                  {uiCopy('ceebbea2698')}</h2>
                <p className={styles.statusDesc}>
                  {uiCopy('cee2589d604')}</p>
                <div className={styles.statusActions}>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => setRefreshAttempt(value => value + 1)}
                  >
                    <RefreshCw size={14} style={{ marginRight: "4px" }} />
                    {uiCopy('c438465731f')}</button>
                  <button
                    type="button"
                    className={styles.submit}
                    onClick={() => onNavigate("wallet")}
                  >
                    <Wallet size={16} />
                    {uiCopy('c9c13a6eb10')}</button>
                </div>
              </>
            ) : topUpStatus === "SUCCEEDED" ? (
              <>
                <CheckCircle2 size={36} color="var(--success)" />
                <h2 className={styles.statusTitle}>
                  {uiCopy('cca18347b84')}</h2>
                <p className={styles.statusDesc}>
                  {uiCopy('ce80fca7f21')}{" "}
                  <strong>{topUpAmount.toLocaleString("vi-VN")} ₫</strong> {" "}{uiCopy('caf7fe6bea3')}</p>
                <div className={styles.statusActions}>
                  <button
                    type="button"
                    className={styles.submit}
                    onClick={() => onNavigate("wallet")}
                  >
                    <Wallet size={16} />
                    {uiCopy('c0fadd445d1')}</button>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={resetForm}
                  >
                    {uiCopy('c0504e51cfc')}</button>
                </div>
              </>
            ) : (
              <>
                <XCircle size={36} color="var(--danger)" />
                <h2 className={styles.statusTitle} style={{ color: "var(--danger)" }}>
                  {uiCopy('cca15568a6b')}</h2>
                <p className={styles.statusDesc}>
                  {uiCopy('ceb2e79c052')}</p>
                <div className={styles.statusActions}>
                  <button
                    type="button"
                    className={styles.submit}
                    onClick={resetForm}
                  >
                    {uiCopy('c2ddf41d8eb')}</button>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => onNavigate("wallet")}
                  >
                    {uiCopy('c1429365d03')}</button>
                </div>
              </>
            )}
          </div>
        ) : (
          /* Main Top-up Form */
          <>
            <p className={styles.sub}>{tr("m1274")}</p>

            <div className={styles.tabs} role="tablist" aria-label={tr("m488")}>
              {(
                [
                  { id: "VNPAY", label: "VNPay (QR/ATM)" },
                  { id: "MOMO", label: uiCopy('c4a7667226c') },
                  ...(MOCK_PAYMENT_ENABLED ? [{ id: "MOCK", label: uiCopy('cd15db587d8') }] : [])
                ] as const
              ).map(t => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  className={t.id === tab ? `${styles.tab} ${styles.tabActive}` : styles.tab}
                  onClick={() => setTab(t.id as Tab)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div
              style={{
                margin: "12px 0",
                padding: "16px",
                borderRadius: "12px",
                border: "1px dashed var(--border-default, #cbd5e1)",
                textAlign: "center",
                backgroundColor: "var(--surface-subtle, #f8fafc)"
              }}
            >
              <ShieldCheck size={32} color="var(--wg-primary)" style={{ marginBottom: "6px" }} />
              <p style={{ fontWeight: 600, color: "var(--text-primary, #1e293b)", marginBottom: "2px" }}>
                {uiCopy('c5482825374')}{" "}{tab === "VNPAY" ? "VNPay" : tab === "MOMO" ? "MoMo" : uiCopy('c823d400e95')}
              </p>
              <p style={{ fontSize: "0.82rem", color: "var(--text-muted, #64748b)", margin: 0 }}>
                {walletTr('gatewayInstructions')}
              </p>
            </div>

            <div className={styles.field}>
              <span>{uiCopy('cfb9a42fe7f')}</span>
              <div className={styles.chips}>
                {debtAmount > 0 ? (
                  <button
                    type="button"
                    className={`${styles.chip} ${styles.chipDebt} ${
                      amountRaw === String(debtAmount) ? styles.chipActive : ""
                    }`}
                    onClick={() => handlePresetSelect(debtAmount)}
                  >
                    {uiCopy('ce4b482e63e')}{" "}{debtAmount.toLocaleString("vi-VN")} ₫
                  </button>
                ) : null}
                {PRESET_AMOUNTS.map(amt => (
                  <button
                    key={amt}
                    type="button"
                    className={`${styles.chip} ${
                      amountRaw === String(amt) ? styles.chipActive : ""
                    }`}
                    onClick={() => handlePresetSelect(amt)}
                  >
                    {amt.toLocaleString("vi-VN")} ₫
                  </button>
                ))}
              </div>
            </div>

            <label className={styles.field} htmlFor="wg-payment-amount">
              <span>{tr("m1276")} {" "}{uiCopy('c6052b7ca5d')}</span>
              <input
                id="wg-payment-amount"
                value={amountRaw}
                onChange={e => {
                  setAmountRaw(e.target.value);
                  if (error) setError("");
                }}
                placeholder="500000"
                inputMode="numeric"
              />
            </label>

            {error ? <em className={styles.error}>{error}</em> : null}

            <button
              type="button"
              className={styles.submit}
              onClick={confirm}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  {uiCopy('c41488ab1dc')}</>
              ) : (
                <>
                  {debtAmount > 0 && amountRaw === String(debtAmount)
                    ? uiCopy('c0d0add424e', { p0: (Number(amountRaw).toLocaleString("vi-VN")) })
                    : `${tr("m1277")} ${
                        Number(amountRaw) > 0 ? `${Number(amountRaw).toLocaleString("vi-VN")} ₫` : ""
                      }`}
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </>
        )}
      </div>
    </main>
  );
}
