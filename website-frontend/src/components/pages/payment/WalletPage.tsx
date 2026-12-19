"use client";

// transparency badge: chế độ giả lập
import { useTranslations , useTranslations as useUiCopy } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import {
  Wallet,
  AlertTriangle,
  RefreshCw,
  PlusCircle,
  ArrowUpRight,
  ShieldCheck,
  CreditCard,
  Landmark,
  LogIn
} from "lucide-react";
import type { CatalogFilterParams, PageKey } from "../../shell/MarketplaceShell";
import { paymentApi, useAuthToken } from "../../shell/backend";
import type { WalletEntry, WalletState, WalletEntryType } from "./paymentTypes";
import styles from "./WalletPage.module.css";
import { walletHistory } from './walletHistory';
import { orderApi } from '@/marketplace/api/orderApi';
import { pageItems } from '@/marketplace/api/adapters';

type EscrowRow = { orderId: string; orderTitle?: string; status: string; heldAmount?: number; releasedAmount?: number; refundedAmount?: number };
type PayoutRow = { payoutId: string; payoutCode: string; amount: number; status: string; bankCode: string; accountName: string; accountNumber: string };

export type PageProps = {
  onNavigate: (page: PageKey, params?: CatalogFilterParams) => void;
  onShowToast: (message: string) => void;
};

type FilterType = "ALL" | WalletEntryType;

const parseWalletResponse = (res: unknown): { available: number; held: number; debt: number; currency: string } => {
  const r = res as { result?: Record<string, unknown> } & Record<string, unknown>;
  const data = r?.result ?? r ?? {};
  const available = Number(data.balance ?? 0);
  const held = Number(data.heldBalance ?? data.held ?? 0);
  const debt = Number(data.outstandingFee ?? 0);
  const currency = String(data.currency ?? "VND");
  return {
    available: Number.isFinite(available) ? available : 0,
    held: Number.isFinite(held) ? held : 0,
    debt: Number.isFinite(debt) ? debt : 0,
    currency
  };
};

const getBadgeClass = (type: WalletEntryType) => {
  switch (type) {
    case "TOPUP":
      return `${styles.badge} ${styles.badgeTopup}`;
    case "HOLD":
      return `${styles.badge} ${styles.badgeHold}`;
    case "RELEASE":
      return `${styles.badge} ${styles.badgeRelease}`;
    case "REFUND":
      return `${styles.badge} ${styles.badgeRefund}`;
    case "FEE_DEBT":
      return `${styles.badge} ${styles.badgeDebt}`;
    case "PAYOUT":
      return `${styles.badge} ${styles.badgePayout}`;
    default:
      return `${styles.badge} ${styles.badgeAdjustment}`;
  }
};

const getTypeLabel=(type:WalletEntryType,t:(key:string)=>string)=>t(['TOPUP','HOLD','RELEASE','REFUND','FEE_DEBT','PAYOUT'].includes(type)?type:'ENTRY');

export default function WalletPage({
  onNavigate
}: PageProps) {
  const uiCopy = useUiCopy('ui');
  const typeTr=useTranslations('walletEntryTypes');

  const tr = useTranslations("misc");
  const historyTr = useTranslations('walletHistory');
  const token = useAuthToken();
  const [isLoading, setIsLoading] = useState(false);
  const [filter, setFilter] = useState<FilterType>("ALL");
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [escrows, setEscrows] = useState<EscrowRow[]>([]);
  const [payoutDetail, setPayoutDetail] = useState<PayoutRow | null>(null);
  const [wallet, setWallet] = useState<WalletState>({
    available: 0,
    held: 0,
    debt: 0,
    currency: "VND",
    history: []
  });

  const loadData = useCallback(async (manual = false) => {
    if (!token) return;
    if (manual) setIsLoading(true);
    try {
      const [walletRes, topUpsRes, payoutsRes, feesRes] = await Promise.all([
        paymentApi.getWallet(),
        paymentApi.getTopUps(),
        paymentApi.getPayouts(),
        paymentApi.getFees(),
      ]);
      const wData = parseWalletResponse(walletRes);
      const records = walletHistory(topUpsRes?.result ?? [], payoutsRes?.result ?? [], feesRes?.result ?? []);
      const entries: WalletEntry[] = records.map(row => ({
        id: row.id,
        type: row.type as WalletEntryType,
        amount: Number(row.amount),
        label: row.referenceId || row.id,
        referenceId: row.referenceId,
        at: row.createdAt || '—',
        status: row.status,
      }));

      setWallet({
        available: wData.available,
        held: wData.held,
        debt: wData.debt,
        currency: wData.currency,
        history: entries
      });
      setLoaded(true);
      setLoadError('');
      const orders = await Promise.allSettled(['CLIENT', 'PROVIDER'].map(role => orderApi.getMyOrders(role, 0, 20)));
      const orderTitles = new Map<string, string | undefined>(orders.flatMap(result =>
        result.status === 'fulfilled'
          ? pageItems(result.value).map((order: { orderId: string; title?: string | null }) =>
              [order.orderId, order.title?.trim()] as const)
          : []
      ));
      const escrowResults = await Promise.allSettled([...orderTitles.keys()].map(id => paymentApi.getEscrow(id)));
      setEscrows(escrowResults.flatMap(result => {
        if (result.status !== 'fulfilled' || !result.value?.result) return [];
        const row = result.value.result as EscrowRow;
        return [{ ...row, orderTitle: orderTitles.get(row.orderId) }];
      }));
    } catch {
      setLoadError(historyTr('loadError'));
    } finally {
      if (manual) setIsLoading(false);
    }
  }, [token, historyTr]);

  useEffect(() => {
    if (!token) return;
    const timer = setTimeout(() => {
      void loadData(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [token, loadData]);

  const filteredHistory = wallet.history.filter(entry => {
    if (filter === "ALL") return true;
    return entry.type === filter;
  });

  return (
    <main className={styles.wrap}>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.title}>
            <Wallet size={24} className={styles.titleIcon} aria-hidden="true" />
            {tr("m1293")}
          </h1>
          <p className={styles.sub}>{tr("m1295")}</p>
        </div>
        {token ? (
          <button
            type="button"
            className={styles.refreshBtn}
            onClick={() => loadData(true)}
            disabled={isLoading}
            aria-label={uiCopy('c78e2166ca4')}
          >
            <RefreshCw size={14} className={isLoading ? "animate-spin" : ""} />
            {isLoading ? uiCopy('c45bf02294a') : uiCopy('c5293d03c59')}
          </button>
        ) : null}
      </div>

      {loadError && <p role="alert">{loadError}</p>}

      {!token ? (
        <div className={styles.authBanner}>
          <div>
            <strong>{uiCopy('cdc712a9ba9')}</strong>
            <p style={{ margin: "4px 0 0", fontSize: "0.85rem", color: "var(--wg-text-secondary)" }}>
              {uiCopy('c728cf53427')}</p>
          </div>
          <button
            type="button"
            className={styles.primary}
            onClick={() => onNavigate("login")}
          >
            <LogIn size={16} />
            {uiCopy('c39b833c3ba')}</button>
        </div>
      ) : null}

      {wallet.debt > 0 ? (
        <div className={styles.debtBanner} role="alert">
          <AlertTriangle size={24} className={styles.debtIcon} />
          <div className={styles.debtContent}>
            <strong>{uiCopy('c2ffd0bf92f')}{" "}{wallet.debt.toLocaleString("vi-VN")} ₫</strong>
            <p>
              {uiCopy('c299bb94b98')}</p>
          </div>
          <button
            type="button"
            className={styles.debtButton}
            onClick={() => onNavigate("payment-gateway")}
          >
            {uiCopy('c533c68dfc5')}</button>
        </div>
      ) : null}

      <div className={styles.walletGrid}>
        <div className={styles.summaryGrid}>
          <section className={`${styles.balance} ${styles.balanceAvailable}`} aria-label={tr("m1291")}>
            <span className={styles.balanceLabel}>{tr("m1297")}</span>
            <strong className={`${styles.balanceValue} ${styles.balanceValueAvailable}`}>
              {loaded ? wallet.available.toLocaleString("vi-VN") + ' ₫' : '—'}
            </strong>
            <span className={styles.balanceDesc}>
              {uiCopy('c2df28e9f4e')}</span>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.primary}
                onClick={() => onNavigate("payment-gateway")}
              >
                <PlusCircle size={16} />
                {uiCopy('c2b52fb5d5d')}</button>
              <button
                type="button"
                className={styles.ghost}
                onClick={() => onNavigate("payout-settings")}
              >
                <Landmark size={16} />
                {tr("m1283")}
              </button>
            </div>
          </section>

          <section className={`${styles.balance} ${styles.balanceHeld}`} aria-label={tr("m1290")}>
            <span className={styles.balanceLabel}>{tr("m1296")}</span>
            <strong className={`${styles.balanceValue} ${styles.balanceValueHeld}`}>
              {loaded ? wallet.held.toLocaleString("vi-VN") + ' ₫' : '—'}
            </strong>
            <span className={styles.balanceDesc}>
              {historyTr('escrowDetails')}
            </span>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.ghost}
                onClick={() => onNavigate("orders")}
              >
                <ShieldCheck size={16} />
                {uiCopy('c5d2014eefa')}</button>
            </div>
          </section>

          <section className={`${styles.balance} ${styles.balanceDebt}`} aria-label={uiCopy('ce7687469bd')}>
            <span className={styles.balanceLabel}>{uiCopy('ce7687469bd')}</span>
            <strong className={`${styles.balanceValue} ${wallet.debt > 0 ? styles.balanceValueDebt : ""}`}>
              {loaded ? wallet.debt.toLocaleString("vi-VN") + ' ₫' : '—'}
            </strong>
            <span className={styles.balanceDesc}>
              {!loaded ? '—' : wallet.debt > 0
                ? uiCopy('c0b9ba84cbe')
                : uiCopy('cc7958f5536')}
            </span>
            {wallet.debt > 0 ? (
              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.debtButton}
                  onClick={() => onNavigate("payment-gateway")}
                >
                  <ArrowUpRight size={16} />
                  {uiCopy('cebc1beda28')}{" "}{wallet.debt.toLocaleString("vi-VN")} ₫
                </button>
              </div>
            ) : null}
          </section>
        </div>

        <section className={styles.historyCol} aria-label={tr("m1292")}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>{tr("m1292")}</h2>
            <div className={styles.filterTabs} role="tablist" aria-label={uiCopy('c7302e91f16')}>
              {(
                [
                  { key: "ALL", label: uiCopy('c49c73a3150') },
                  { key: "TOPUP", label: uiCopy('cf503fcdc1c') },
                  { key: "FEE_DEBT", label: uiCopy('c8133139bb5') },
                  { key: "PAYOUT", label: uiCopy('cd4db94756b') },
                ] as const
              ).map(t => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={filter === t.key}
                  className={filter === t.key ? `${styles.filterTab} ${styles.filterTabActive}` : styles.filterTab}
                  onClick={() => setFilter(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className={styles.empty}>
              <CreditCard size={32} style={{ marginBottom: "8px", opacity: 0.5 }} />
              <p>{!token ? historyTr('loginToView') : loaded ? tr("m1298") : historyTr('loading')}</p>
            </div>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">{tr("m1299")}</th>
                    <th scope="col">{tr("m1300")}</th>
                    <th scope="col">{tr("m1301")}</th>
                    <th scope="col">{historyTr('status')}</th>
                    <th scope="col">{tr("m1302")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredHistory.map(h => {
                    return (
                      <tr key={h.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{h.label}</div>
                          {h.referenceId ? (
                            <small style={{ color: "var(--wg-text-secondary)", fontSize: "0.75rem" }}>
                              {uiCopy('c17cee6e37a')}{" "}{h.referenceId}
                            </small>
                          ) : null}
                          {h.type === 'TOPUP' && ['INITIATED', 'PENDING', 'UNKNOWN'].includes(h.status || '') && <button type="button" onClick={() => onNavigate('payment-gateway', { topUpId: h.id })}>{historyTr('resumeTopUp')}</button>}
                          {h.type === 'PAYOUT' && <button type="button" onClick={() => void paymentApi.getPayout(h.id).then(response => setPayoutDetail(response.result as PayoutRow)).catch(() => setLoadError(historyTr('loadError')))}>{historyTr('payoutReceipt')}</button>}
                        </td>
                        <td>
                          <span className={getBadgeClass(h.type)}>
                            {getTypeLabel(h.type,typeTr)}
                          </span>
                        </td>
                        <td>
                          <span
                            className={styles.amountNeutral}
                          >
                            {h.amount.toLocaleString("vi-VN")} ₫
                          </span>
                        </td>
                        <td>
                          {h.status || '—'}
                        </td>
                        <td>
                          <span style={{ fontSize: "0.85rem", color: "var(--wg-text-secondary)" }}>
                            {h.at}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        {token && (
          <section className={styles.historyCol} aria-label={historyTr('escrowTitle')}>
            <h2 className={styles.sectionTitle}>{historyTr('escrowTitle')}</h2>
            {!escrows.length && <p>{historyTr('escrowEmpty')}</p>}
            {escrows.map(row => (
              <div key={row.orderId} className={styles.escrowRow}>
                <button
                  type="button"
                  className={styles.escrowOrder}
                  onClick={() => onNavigate('orders', { orderId: row.orderId })}
                >
                  {row.orderTitle || historyTr('escrowUntitledOrder')}
                </button>
                <strong>{row.status}</strong>
                <span>{Number(row.heldAmount ?? 0).toLocaleString('vi-VN')} ₫</span>
              </div>
            ))}
          </section>
        )}
      </div>
      {payoutDetail && <section className={styles.historyCol} aria-label={historyTr('payoutReceipt')}>
        <h2 className={styles.sectionTitle}>{historyTr('payoutReceipt')}</h2>
        <p>{payoutDetail.payoutCode} · {payoutDetail.status} · {payoutDetail.amount.toLocaleString('vi-VN')} ₫</p>
        <p>{payoutDetail.bankCode} · {payoutDetail.accountName} · {payoutDetail.accountNumber}</p>
        <button type="button" onClick={() => setPayoutDetail(null)}>{historyTr('close')}</button>
      </section>}
    </main>
  );
}
