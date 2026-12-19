"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Eye, RefreshCw } from "lucide-react";
import { adminApi, useAuthToken } from "@/components/shell/backend";
import { isReadOnlyOversight } from "./adminPolicy";
import { adminHref } from "./adminNav";
import { shouldShowEmptyState } from "./identityWorkspaceModel";
import {
  ESCROW_STATUSES,
  PAYMENT_GATEWAYS,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  REFUND_STATUSES,
  TOPUP_STATUSES,
  UUID_RE,
  buildEscrowQueryParams,
  buildPaymentQueryParams,
  buildRefundQueryParams,
  buildTopUpQueryParams,
} from "./financeAndAuditModel";
import {
  ActorBadge,
  AdminTable,
  Drawer,
  FilterBar,
  ListState,
  Notice,
  PageHeader,
  ReadOnlyBanner,
  StatusBadge,
  cx,
  errorMessage,
  formatDate,
  formatMoney,
  shortId,
  useAdminList,
} from "./ui";
import styles from "./admin.module.css";

type LedgerTab = "escrows" | "payments" | "refunds" | "restrictions";
type PaymentsSubTab = "PAYMENTS" | "TOPUPS";

type EscrowAccount = {
  escrowAccountId: string;
  orderId: string;
  paymentId?: string;
  clientId?: string;
  providerId?: string;
  heldAmount: number;
  platformFeeAmount?: number;
  providerNetAmount?: number;
  releasedAmount?: number;
  refundedAmount?: number;
  status: string;
  fundingSource: string;
  currency: string;
  holdTransactionId?: string;
  settleTransactionId?: string;
  heldAt?: string;
  releasedAt?: string;
  refundedAt?: string;
};

type EscrowTransaction = {
  escrowTransactionId: string;
  escrowAccountId: string;
  txnType: string;
  amount: number;
  balanceAfter: number;
  triggeredBy: string;
  actorId?: string;
  reasonCode?: string;
  createdAt: string;
};

type EscrowDetail = {
  escrow: EscrowAccount;
  transactions: EscrowTransaction[];
};

type PaymentRow = {
  paymentId: string;
  paymentCode: string;
  orderId?: string;
  payerId?: string;
  providerId?: string;
  purpose?: string;
  amount: number;
  platformFeeAmount?: number;
  providerNetAmount?: number;
  currency: string;
  gateway?: string;
  paymentMethod?: string;
  gatewayTxnId?: string;
  status: string;
  orderSyncStatus?: string;
  failureMessage?: string;
  paidAt?: string;
  createdAt: string;
};

type TopUpRow = {
  topUpId: string;
  topUpCode: string;
  userId: string;
  amount: number;
  currency: string;
  gateway?: string;
  paymentMethod?: string;
  status: string;
  gatewayTxnId?: string;
  failureMessage?: string;
  simulated?: boolean;
  confirmedAt?: string;
  createdAt: string;
};

type RefundRow = {
  refundId: string;
  orderId?: string;
  paymentId?: string;
  escrowAccountId?: string;
  amount: number;
  reasonCode?: string;
  initiatedBy?: string;
  status: string;
  gatewayRef?: string;
  failureMessage?: string;
  processedAt?: string;
  createdAt: string;
};

type RestrictionRow = {
  userId: string;
  providerId?: string;
  restricted: boolean;
  reason?: string | null;
  walletAvailableBalance: number;
  outstandingFeeAmount: number;
  version: number;
  identitySyncedVersion: number;
  catalogSyncedVersion: number;
  jobSyncedVersion: number;
  lastError?: string | null;
  updatedAt?: string;
  syncedAt?: string;
};

type SpringEscrowPage = {
  result?: {
    content?: EscrowAccount[];
    data?: EscrowAccount[];
    number?: number;
    currentPage?: number;
    totalElements?: number;
    totalPages?: number;
  };
};

const TAB_KEYS: readonly LedgerTab[] = ["escrows", "payments", "refunds", "restrictions"];

export default function AdminEscrow() {
  const token = useAuthToken();
  const searchParams = useSearchParams();
  const initialOrderId = searchParams.get("orderId") ?? "";
  const initialEscrowId = searchParams.get("escrowId") ?? "";
  const rawStatus = searchParams.get("status") ?? "";
  const initialStatus = (ESCROW_STATUSES as readonly string[]).includes(rawStatus) ? rawStatus : "ALL";
  return (
    <AdminEscrowContent
      key={`${token ?? "guest"}|${initialOrderId}|${initialEscrowId}|${initialStatus}`}
      token={token}
      initialOrderId={initialOrderId}
      initialEscrowId={initialEscrowId}
      initialStatus={initialStatus}
    />
  );
}

function AdminEscrowContent({
  token,
  initialOrderId,
  initialEscrowId,
  initialStatus,
}: {
  token: string | null;
  initialOrderId: string;
  initialEscrowId: string;
  initialStatus: string;
}) {
  const t = useTranslations("adminOperations");
  const locale = useLocale();
  const readOnly = isReadOnlyOversight(token, "escrow");

  const [tab, setTab] = useState<LedgerTab>("escrows");

  const [selectedEscrowId, setSelectedEscrowId] = useState<string | null>(
    UUID_RE.test(initialEscrowId.trim()) ? initialEscrowId.trim() : null,
  );
  const [loadedDetail, setLoadedDetail] = useState<{
    id: string;
    detail: EscrowDetail | null;
    error: string | null;
  }>({ id: "", detail: null, error: null });
  const detailReqRef = useRef(0);

  const detailLoading = Boolean(selectedEscrowId && loadedDetail.id !== selectedEscrowId);
  const detail = selectedEscrowId && loadedDetail.id === selectedEscrowId ? loadedDetail.detail : null;
  const detailError = selectedEscrowId && loadedDetail.id === selectedEscrowId ? loadedDetail.error : null;

  const openEscrowDrawer = useCallback((escrowAccountId: string) => {
    setSelectedEscrowId(escrowAccountId);
  }, []);

  const closeEscrowDrawer = useCallback(() => {
    detailReqRef.current += 1;
    setSelectedEscrowId(null);
    setLoadedDetail({ id: "", detail: null, error: null });
  }, []);

  useEffect(() => {
    if (!selectedEscrowId) return;
    const reqId = detailReqRef.current + 1;
    detailReqRef.current = reqId;
    const targetId = selectedEscrowId;

    adminApi
      .getEscrow(targetId)
      .then((res: { result?: EscrowDetail }) => {
        if (detailReqRef.current !== reqId) return;
        if (!res?.result?.escrow) {
          setLoadedDetail({ id: targetId, detail: null, error: t("failedRequest") });
          return;
        }
        setLoadedDetail({
          id: targetId,
          detail: {
            escrow: res.result.escrow,
            transactions: Array.isArray(res.result.transactions) ? res.result.transactions : [],
          },
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (detailReqRef.current !== reqId) return;
        setLoadedDetail({ id: targetId, detail: null, error: errorMessage(err, t) });
      });
  }, [selectedEscrowId, t]);

  return (
    <section className={styles.stack}>
      <PageHeader title={t("ledgerTitle")} sub={t("ledgerSub")} />
      {readOnly && <ReadOnlyBanner />}

      <div className={styles.tabs} role="tablist" aria-label={t("ledgerTitle")}>
        {TAB_KEYS.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            className={cx(styles.tab, tab === item && styles.tabActive)}
            onClick={() => setTab(item)}
          >
            {t(`ledgerTab_${item}`)}
          </button>
        ))}
      </div>

      {tab === "escrows" && (
        <EscrowsTab
          locale={locale}
          initialOrderId={initialOrderId}
          initialStatus={initialStatus}
          onSelect={openEscrowDrawer}
        />
      )}
      {tab === "payments" && (
        <PaymentsAndTopUpsTab locale={locale} initialOrderId={initialOrderId} />
      )}
      {tab === "refunds" && (
        <RefundsTab locale={locale} initialOrderId={initialOrderId} />
      )}
      {tab === "restrictions" && <RestrictionsTab locale={locale} />}

      <Drawer
        open={Boolean(selectedEscrowId)}
        title={t("escrowDrawerTitle")}
        sub={selectedEscrowId ? <span className={styles.mono}>{selectedEscrowId}</span> : undefined}
        onClose={closeEscrowDrawer}
        footer={
          <button type="button" className={styles.btn} onClick={closeEscrowDrawer}>
            {t("close")}
          </button>
        }
      >
        {detailLoading && <ListState loading error={null} empty={false} />}
        {!detailLoading && detailError && (
          <Notice tone="error">{detailError}</Notice>
        )}
        {!detailLoading && !detailError && detail && (
          <div className={styles.stack}>
            <div className={styles.sectionCard}>
              <div className={styles.sectionHeading}>
                <span>{t("escrowSummaryTitle")}</span>
                <StatusBadge status={detail.escrow.status} />
              </div>
              <div className={styles.detailGrid}>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>{t("order")}</span>
                  <span className={styles.detailValue}>
                    <Link
                      className={styles.quickLink}
                      href={`${adminHref(locale, "monitoring")}?orderId=${encodeURIComponent(detail.escrow.orderId)}`}
                    >
                      {shortId(detail.escrow.orderId)}
                    </Link>
                  </span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>{t("ledgerColFunding")}</span>
                  <span className={styles.detailValue}>{detail.escrow.fundingSource}</span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>{t("ledgerColHeld")}</span>
                  <span className={styles.detailValue}>
                    {formatMoney(locale, detail.escrow.heldAmount, detail.escrow.currency)}
                  </span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>{t("platformFee")}</span>
                  <span className={styles.detailValue}>
                    {formatMoney(locale, detail.escrow.platformFeeAmount, detail.escrow.currency)}
                  </span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>{t("ledgerColProviderNet")}</span>
                  <span className={styles.detailValue}>
                    {formatMoney(locale, detail.escrow.providerNetAmount, detail.escrow.currency)}
                  </span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>{t("ledgerColReleasedRefunded")}</span>
                  <span className={styles.detailValue}>
                    {formatMoney(locale, detail.escrow.releasedAmount, detail.escrow.currency)} /{" "}
                    {formatMoney(locale, detail.escrow.refundedAmount, detail.escrow.currency)}
                  </span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>{t("clientId")}</span>
                  <span className={styles.detailValue}>
                    <ActorBadge id={detail.escrow.clientId} />
                  </span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>{t("providerId")}</span>
                  <span className={styles.detailValue}>
                    <ActorBadge id={detail.escrow.providerId} />
                  </span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>{t("escrowHoldTxn")}</span>
                  <span className={cx(styles.detailValue, styles.mono)}>
                    {detail.escrow.holdTransactionId || "—"}
                  </span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>{t("escrowSettleTxn")}</span>
                  <span className={cx(styles.detailValue, styles.mono)}>
                    {detail.escrow.settleTransactionId || "—"}
                  </span>
                </div>
              </div>
            </div>

            <div className={styles.sectionCard}>
              <div className={styles.sectionHeading}>
                <span>{t("escrowTxHistoryTitle")}</span>
                <span className={styles.badge}>{detail.transactions.length}</span>
              </div>
              {shouldShowEmptyState({
                loading: detailLoading,
                error: detailError,
                count: detail.transactions.length,
              }) ? (
                <ListState loading={false} error={null} empty />
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th scope="col">{t("escrowTxType")}</th>
                        <th scope="col">{t("amount")}</th>
                        <th scope="col">{t("escrowTxBalanceAfter")}</th>
                        <th scope="col">{t("actor")}</th>
                        <th scope="col">{t("reason")}</th>
                        <th scope="col">{t("createdAt")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.transactions.map((tx) => (
                        <tr key={tx.escrowTransactionId}>
                          <td>
                            <span className={styles.badge}>{tx.txnType}</span>
                            <div className={styles.cellSub}>{tx.triggeredBy}</div>
                          </td>
                          <td>{formatMoney(locale, tx.amount, detail.escrow.currency)}</td>
                          <td>{formatMoney(locale, tx.balanceAfter, detail.escrow.currency)}</td>
                          <td>
                            <ActorBadge id={tx.actorId} />
                          </td>
                          <td>{tx.reasonCode || "—"}</td>
                          <td>{formatDate(tx.createdAt, locale)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </section>
  );
}

function EscrowsTab({
  locale,
  initialOrderId,
  initialStatus,
  onSelect,
}: {
  locale: string;
  initialOrderId: string;
  initialStatus: string;
  onSelect: (escrowAccountId: string) => void;
}) {
  const t = useTranslations("adminOperations");
  const validInitial = UUID_RE.test(initialOrderId.trim()) ? initialOrderId.trim() : "";
  const validStatus = (ESCROW_STATUSES as readonly string[]).includes(initialStatus) ? initialStatus : "ALL";
  const [status, setStatus] = useState(validStatus);
  const [orderIdInput, setOrderIdInput] = useState(validInitial);
  const [applied, setApplied] = useState({ status: validStatus, orderId: validInitial });
  const [filterError, setFilterError] = useState<string | null>(null);

  const list = useAdminList<EscrowAccount>(async (page) => {
    const built = buildEscrowQueryParams({
      status: applied.status,
      orderId: applied.orderId,
      page,
      size: 20,
    });
    const res = (await adminApi.listEscrows(built.params)) as SpringEscrowPage;
    const p = res?.result;
    const rows = p?.content ?? p?.data;
    if (!Array.isArray(rows)) throw new Error("Invalid escrow page");
    return {
      result: {
        data: rows,
        totalElements: p?.totalElements ?? rows.length,
        totalPages: p?.totalPages ?? 1,
      },
    };
  }, `escrows:${applied.status}:${applied.orderId}`);

  const applyFilters = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const check = buildEscrowQueryParams({ status, orderId: orderIdInput, page: 0, size: 20 });
    if (check.error) {
      setFilterError(t("modErrInvalidOrderId"));
      return;
    }
    setFilterError(null);
    setApplied({ status, orderId: orderIdInput.trim() });
    list.setPage(0);
    list.reload();
  };

  const resetFilters = () => {
    setStatus("ALL");
    setOrderIdInput("");
    setFilterError(null);
    setApplied({ status: "ALL", orderId: "" });
    list.setPage(0);
  };

  return (
    <div className={styles.stack}>
      <FilterBar onSubmit={applyFilters} onReset={resetFilters}>
        <label className={styles.field}>
          {t("status")}
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="ALL">{t("all")}</option>
            {ESCROW_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          {t("order")}
          <input
            value={orderIdInput}
            onChange={(e) => setOrderIdInput(e.target.value)}
            placeholder={t("modReviewOrderIdPlaceholder")}
          />
        </label>
        <button type="submit" className={cx(styles.btn, styles.btnPrimary)}>
          {t("filter")}
        </button>
        <button type="button" className={styles.btn} onClick={list.reload}>
          <RefreshCw size={14} aria-hidden="true" /> {t("refresh")}
        </button>
      </FilterBar>
      {filterError && <Notice tone="error">{filterError}</Notice>}

      <AdminTable
        list={list}
        headers={[
          t("order"),
          t("modColParticipants"),
          t("ledgerColFunding"),
          t("ledgerColHeld"),
          t("ledgerColReleasedRefunded"),
          t("status"),
          t("actions"),
        ]}
      >
        {list.items.map((row) => (
          <tr
            key={row.escrowAccountId}
            className={styles.rowClickable}
            onClick={() => onSelect(row.escrowAccountId)}
          >
            <td>
              <span className={styles.mono}>{shortId(row.orderId)}</span>
              <div className={styles.cellSub}>{shortId(row.escrowAccountId)}</div>
            </td>
            <td>
              <div className={styles.participantStack}>
                <span className={styles.participantLabel}>{t("clientId")}</span>
                <ActorBadge id={row.clientId} />
                <span className={styles.participantLabel}>{t("providerId")}</span>
                <ActorBadge id={row.providerId} />
              </div>
            </td>
            <td>{row.fundingSource}</td>
            <td>{formatMoney(locale, row.heldAmount, row.currency)}</td>
            <td>
              {formatMoney(locale, row.releasedAmount, row.currency)} /{" "}
              {formatMoney(locale, row.refundedAmount, row.currency)}
            </td>
            <td>
              <StatusBadge status={row.status} />
            </td>
            <td onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className={styles.btn}
                onClick={() => onSelect(row.escrowAccountId)}
              >
                <Eye size={14} aria-hidden="true" /> {t("view")}
              </button>
            </td>
          </tr>
        ))}
      </AdminTable>
    </div>
  );
}

function PaymentsAndTopUpsTab({
  locale,
  initialOrderId,
}: {
  locale: string;
  initialOrderId: string;
}) {
  const t = useTranslations("adminOperations");
  const [subTab, setSubTab] = useState<PaymentsSubTab>("PAYMENTS");

  return (
    <div className={styles.stack}>
      <div className={styles.tabs} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "PAYMENTS"}
          className={cx(styles.tab, subTab === "PAYMENTS" && styles.tabActive)}
          onClick={() => setSubTab("PAYMENTS")}
        >
          {t("ledgerSubTabPayments")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "TOPUPS"}
          className={cx(styles.tab, subTab === "TOPUPS" && styles.tabActive)}
          onClick={() => setSubTab("TOPUPS")}
        >
          {t("ledgerSubTabTopUps")}
        </button>
      </div>
      {subTab === "PAYMENTS" ? (
        <PaymentsTable locale={locale} initialOrderId={initialOrderId} />
      ) : (
        <TopUpsTable locale={locale} />
      )}
    </div>
  );
}

function PaymentsTable({
  locale,
  initialOrderId,
}: {
  locale: string;
  initialOrderId: string;
}) {
  const t = useTranslations("adminOperations");
  const validInitial = UUID_RE.test(initialOrderId.trim()) ? initialOrderId.trim() : "";
  const [status, setStatus] = useState("ALL");
  const [paymentMethod, setPaymentMethod] = useState("ALL");
  const [orderIdInput, setOrderIdInput] = useState(validInitial);
  const [applied, setApplied] = useState({ status: "ALL", paymentMethod: "ALL", orderId: validInitial });
  const [filterError, setFilterError] = useState<string | null>(null);

  const list = useAdminList<PaymentRow>((page) => {
    const built = buildPaymentQueryParams({
      status: applied.status,
      paymentMethod: applied.paymentMethod,
      orderId: applied.orderId,
      page,
      size: 20,
    });
    return adminApi.listPayments(built.params);
  }, `payments:${applied.status}:${applied.paymentMethod}:${applied.orderId}`);

  const apply = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const check = buildPaymentQueryParams({ status, paymentMethod, orderId: orderIdInput, page: 0, size: 20 });
    if (check.error) {
      setFilterError(t("modErrInvalidOrderId"));
      return;
    }
    setFilterError(null);
    setApplied({ status, paymentMethod, orderId: orderIdInput.trim() });
    list.setPage(0);
    list.reload();
  };

  const reset = () => {
    setStatus("ALL");
    setPaymentMethod("ALL");
    setOrderIdInput("");
    setFilterError(null);
    setApplied({ status: "ALL", paymentMethod: "ALL", orderId: "" });
    list.setPage(0);
  };

  return (
    <div className={styles.stack}>
      <FilterBar onSubmit={apply} onReset={reset}>
        <label className={styles.field}>
          {t("status")}
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="ALL">{t("all")}</option>
            {PAYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          {t("ledgerColMethod")}
          <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
            <option value="ALL">{t("all")}</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          {t("order")}
          <input
            value={orderIdInput}
            onChange={(e) => setOrderIdInput(e.target.value)}
            placeholder={t("modReviewOrderIdPlaceholder")}
          />
        </label>
        <button type="submit" className={cx(styles.btn, styles.btnPrimary)}>
          {t("filter")}
        </button>
      </FilterBar>
      {filterError && <Notice tone="error">{filterError}</Notice>}

      <AdminTable
        list={list}
        headers={[
          t("reference"),
          t("modColParticipants"),
          t("ledgerColGateway"),
          t("amount"),
          t("status"),
          t("createdAt"),
        ]}
      >
        {list.items.map((row) => (
          <tr key={row.paymentId}>
            <td>
              <div className={styles.cellMain}>{row.paymentCode}</div>
              {row.orderId && (
                <Link
                  className={styles.quickLink}
                  href={`${adminHref(locale, "monitoring")}?orderId=${encodeURIComponent(row.orderId)}`}
                >
                  {shortId(row.orderId)}
                </Link>
              )}
            </td>
            <td>
              <div className={styles.participantStack}>
                <ActorBadge id={row.payerId} />
                {row.providerId && <ActorBadge id={row.providerId} />}
              </div>
            </td>
            <td>
              <div>{row.gateway || "—"}</div>
              <div className={styles.cellSub}>{row.paymentMethod || "—"}</div>
            </td>
            <td>
              <div>{formatMoney(locale, row.amount, row.currency)}</div>
              <div className={styles.cellSub}>
                {t("platformFee")}: {formatMoney(locale, row.platformFeeAmount, row.currency)}
              </div>
            </td>
            <td>
              <StatusBadge status={row.status} />
              {row.orderSyncStatus && <div className={styles.cellSub}>{row.orderSyncStatus}</div>}
              {row.failureMessage && <div className={styles.cellSub}>{row.failureMessage}</div>}
            </td>
            <td>{formatDate(row.paidAt ?? row.createdAt, locale)}</td>
          </tr>
        ))}
      </AdminTable>
    </div>
  );
}

function TopUpsTable({ locale }: { locale: string }) {
  const t = useTranslations("adminOperations");
  const [status, setStatus] = useState("ALL");
  const [gateway, setGateway] = useState("ALL");
  const [userIdInput, setUserIdInput] = useState("");
  const [applied, setApplied] = useState({ status: "ALL", gateway: "ALL", userId: "" });
  const [filterError, setFilterError] = useState<string | null>(null);

  const list = useAdminList<TopUpRow>((page) => {
    const built = buildTopUpQueryParams({
      status: applied.status,
      gateway: applied.gateway,
      userId: applied.userId,
      page,
      size: 20,
    });
    return adminApi.listTopUps(built.params);
  }, `topups:${applied.status}:${applied.gateway}:${applied.userId}`);

  const apply = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const check = buildTopUpQueryParams({ status, gateway, userId: userIdInput, page: 0, size: 20 });
    if (check.error) {
      setFilterError(t("errInvalidUserId"));
      return;
    }
    setFilterError(null);
    setApplied({ status, gateway, userId: userIdInput.trim() });
    list.setPage(0);
    list.reload();
  };

  const reset = () => {
    setStatus("ALL");
    setGateway("ALL");
    setUserIdInput("");
    setFilterError(null);
    setApplied({ status: "ALL", gateway: "ALL", userId: "" });
    list.setPage(0);
  };

  return (
    <div className={styles.stack}>
      <FilterBar onSubmit={apply} onReset={reset}>
        <label className={styles.field}>
          {t("status")}
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="ALL">{t("all")}</option>
            {TOPUP_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          {t("ledgerColGateway")}
          <select value={gateway} onChange={(e) => setGateway(e.target.value)}>
            <option value="ALL">{t("all")}</option>
            {PAYMENT_GATEWAYS.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          {t("actorId")}
          <input
            value={userIdInput}
            onChange={(e) => setUserIdInput(e.target.value)}
            placeholder={t("uuidPlaceholder")}
          />
        </label>
        <button type="submit" className={cx(styles.btn, styles.btnPrimary)}>
          {t("filter")}
        </button>
      </FilterBar>
      {filterError && <Notice tone="error">{filterError}</Notice>}

      <AdminTable
        list={list}
        headers={[
          t("reference"),
          t("actor"),
          t("ledgerColGateway"),
          t("amount"),
          t("status"),
          t("createdAt"),
        ]}
      >
        {list.items.map((row) => (
          <tr key={row.topUpId}>
            <td>
              <div className={styles.cellMain}>{row.topUpCode}</div>
              <div className={cx(styles.cellSub, styles.mono)}>{row.gatewayTxnId || "—"}</div>
            </td>
            <td>
              <ActorBadge id={row.userId} />
            </td>
            <td>
              <div className={styles.badgeRow}>
                <span>{row.gateway || "—"}</span>
                {row.simulated && (
                  <span className={cx(styles.badge, styles.badgeWarning)}>{t("ledgerSimulated")}</span>
                )}
              </div>
              <div className={styles.cellSub}>{row.paymentMethod || "—"}</div>
            </td>
            <td>{formatMoney(locale, row.amount, row.currency)}</td>
            <td>
              <StatusBadge status={row.status} />
              {row.failureMessage && <div className={styles.cellSub}>{row.failureMessage}</div>}
            </td>
            <td>{formatDate(row.confirmedAt ?? row.createdAt, locale)}</td>
          </tr>
        ))}
      </AdminTable>
    </div>
  );
}

function RefundsTab({
  locale,
  initialOrderId,
}: {
  locale: string;
  initialOrderId: string;
}) {
  const t = useTranslations("adminOperations");
  const validInitial = UUID_RE.test(initialOrderId.trim()) ? initialOrderId.trim() : "";
  const [status, setStatus] = useState("ALL");
  const [orderIdInput, setOrderIdInput] = useState(validInitial);
  const [applied, setApplied] = useState({ status: "ALL", orderId: validInitial });
  const [filterError, setFilterError] = useState<string | null>(null);

  const list = useAdminList<RefundRow>((page) => {
    const built = buildRefundQueryParams({
      status: applied.status,
      orderId: applied.orderId,
      page,
      size: 20,
    });
    return adminApi.listRefunds(built.params);
  }, `refunds:${applied.status}:${applied.orderId}`);

  const apply = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const check = buildRefundQueryParams({ status, orderId: orderIdInput, page: 0, size: 20 });
    if (check.error) {
      setFilterError(t("modErrInvalidOrderId"));
      return;
    }
    setFilterError(null);
    setApplied({ status, orderId: orderIdInput.trim() });
    list.setPage(0);
    list.reload();
  };

  const reset = () => {
    setStatus("ALL");
    setOrderIdInput("");
    setFilterError(null);
    setApplied({ status: "ALL", orderId: "" });
    list.setPage(0);
  };

  return (
    <div className={styles.stack}>
      <FilterBar onSubmit={apply} onReset={reset}>
        <label className={styles.field}>
          {t("status")}
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="ALL">{t("all")}</option>
            {REFUND_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          {t("order")}
          <input
            value={orderIdInput}
            onChange={(e) => setOrderIdInput(e.target.value)}
            placeholder={t("modReviewOrderIdPlaceholder")}
          />
        </label>
        <button type="submit" className={cx(styles.btn, styles.btnPrimary)}>
          {t("filter")}
        </button>
      </FilterBar>
      {filterError && <Notice tone="error">{filterError}</Notice>}

      <AdminTable
        list={list}
        headers={[
          t("reference"),
          t("order"),
          t("amount"),
          t("reason"),
          t("status"),
          t("createdAt"),
        ]}
      >
        {list.items.map((row) => (
          <tr key={row.refundId}>
            <td>
              <span className={styles.mono}>{shortId(row.refundId)}</span>
              {row.gatewayRef && <div className={styles.cellSub}>{row.gatewayRef}</div>}
            </td>
            <td>
              {row.orderId ? (
                <Link
                  className={styles.quickLink}
                  href={`${adminHref(locale, "monitoring")}?orderId=${encodeURIComponent(row.orderId)}`}
                >
                  {shortId(row.orderId)}
                </Link>
              ) : (
                "—"
              )}
            </td>
            <td>{formatMoney(locale, row.amount)}</td>
            <td>
              <div>{row.reasonCode || "—"}</div>
              <div className={styles.cellSub}>{row.initiatedBy || "—"}</div>
            </td>
            <td>
              <StatusBadge status={row.status} />
              {row.failureMessage && <div className={styles.cellSub}>{row.failureMessage}</div>}
            </td>
            <td>{formatDate(row.processedAt ?? row.createdAt, locale)}</td>
          </tr>
        ))}
      </AdminTable>
    </div>
  );
}

function RestrictionsTab({ locale }: { locale: string }) {
  const t = useTranslations("adminOperations");
  const [restrictedOnly, setRestrictedOnly] = useState(true);

  const list = useAdminList<RestrictionRow>(
    (page) => adminApi.listFinancialRestrictions({ restrictedOnly, page, size: 20 }),
    `restrictions:${restrictedOnly}`,
  );

  const reasonLabel = (reason?: string | null) => {
    if (!reason) return "—";
    if (reason === "NEGATIVE_WALLET_AND_OUTSTANDING_FEE") return t("restrictReasonBoth");
    if (reason === "NEGATIVE_WALLET_BALANCE") return t("restrictReasonNegativeWallet");
    if (reason === "OUTSTANDING_FEE") return t("restrictReasonOutstandingFee");
    return reason;
  };

  return (
    <div className={styles.stack}>
      <FilterBar>
        <label className={styles.checkboxRow}>
          <input
            type="checkbox"
            checked={restrictedOnly}
            onChange={(e) => {
              setRestrictedOnly(e.target.checked);
              list.setPage(0);
            }}
          />
          {t("restrictOnlyLabel")}
        </label>
        <button type="button" className={styles.btn} onClick={list.reload}>
          <RefreshCw size={14} aria-hidden="true" /> {t("refresh")}
        </button>
      </FilterBar>

      <AdminTable
        list={list}
        headers={[
          t("providerId"),
          t("status"),
          t("reason"),
          t("restrictWalletBalance"),
          t("outstanding"),
          t("restrictSyncState"),
        ]}
      >
        {list.items.map((row) => (
          <tr key={row.userId}>
            <td>
              <ActorBadge id={row.userId} showRole />
              {row.providerId && (
                <div className={styles.cellSub}>
                  <span className={styles.mono}>{shortId(row.providerId)}</span>
                </div>
              )}
            </td>
            <td>
              <span
                className={cx(
                  styles.badge,
                  row.restricted ? styles.badgeDanger : styles.badgeSuccess,
                )}
              >
                {row.restricted ? t("actorRestricted") : t("restrictCleared")}
              </span>
            </td>
            <td>{reasonLabel(row.reason)}</td>
            <td className={row.walletAvailableBalance < 0 ? styles.amountDanger : undefined}>
              {formatMoney(locale, row.walletAvailableBalance)}
            </td>
            <td className={row.outstandingFeeAmount > 0 ? styles.amountWarning : undefined}>
              {formatMoney(locale, row.outstandingFeeAmount)}
            </td>
            <td>
              <div className={styles.mono}>
                v{row.version} (ID:{row.identitySyncedVersion} · CAT:{row.catalogSyncedVersion} · JOB:{row.jobSyncedVersion})
              </div>
              {row.lastError && <div className={styles.cellSub}>{row.lastError}</div>}
              <div className={styles.cellSub}>{formatDate(row.syncedAt ?? row.updatedAt, locale)}</div>
            </td>
          </tr>
        ))}
      </AdminTable>
    </div>
  );
}
