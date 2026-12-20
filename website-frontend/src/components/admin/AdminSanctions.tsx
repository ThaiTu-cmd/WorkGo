"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, RefreshCw, ShieldOff } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import PrivateAttachments from "../common/PrivateAttachments";
import { adminApi, trustApi, useAuthToken } from "@/components/shell/backend";
import AdminScoreReviews from "./AdminScoreReviews";
import ProviderPicker, { type PickedProvider } from "./ProviderPicker";
import {
  ActorBadge,
  ConfirmDialog,
  Drawer,
  FilterBar,
  ListState,
  Notice,
  PageHeader,
  Pagination,
  cx,
  errorMessage,
  formatDate,
  shortId,
  useAdminArray,
  useAdminList,
} from "./ui";
import {
  SANCTION_SCOPES,
  buildSanctionPayload,
  buildSanctionsQueryParams,
  getReputationBand,
  getSanctionStatus,
  shouldCloseDrawer,
} from "./identityWorkspaceModel";
import styles from "./admin.module.css";

type SanctionRow = {
  id: string;
  providerId: string;
  userId?: string;
  actorId?: string;
  scope: string;
  reason: string;
  reference: string;
  effectiveAt: string;
  expiresAt?: string | null;
  revokedAt?: string | null;
  revokedBy?: string | null;
  revocationReason?: string | null;
  version?: number;
};

type AppealRow = {
  id: string;
  sanctionId: string;
  userId?: string;
  explanation: string;
  submittedAt: string;
  reviewDueAt?: string | null;
  status?: string;
  version: number;
};

type SanctionsTab = "sanctions" | "appeals" | "score-reviews" | "recovery";

export default function AdminSanctions() {
  const token = useAuthToken();
  return <AdminSanctionsContent key={token ?? "guest"} />;
}

function AdminSanctionsContent() {
  const t = useTranslations("adminOperations");
  const [activeTab, setActiveTab] = useState<SanctionsTab>("sanctions");

  return (
    <section className={styles.stack}>
      <PageHeader title={t("sanctionsHubTitle")} sub={t("sanctionsHubSub")} />

      <div className={styles.tabs} role="tablist">
        {(
          [
            ["sanctions", "sanctionsTabList"],
            ["appeals", "sanctionsTabAppeals"],
            ["score-reviews", "sanctionsTabScoreReviews"],
            ["recovery", "sanctionsTabRecovery"],
          ] as const
        ).map(([key, labelKey]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeTab === key}
            className={cx(styles.tab, activeTab === key && styles.tabActive)}
            onClick={() => setActiveTab(key)}
          >
            {t(labelKey)}
          </button>
        ))}
      </div>

      {activeTab === "sanctions" && <SanctionsListTab />}
      {activeTab === "appeals" && <SanctionAppealsTab />}
      {activeTab === "score-reviews" && <AdminScoreReviews embedded />}
      {activeTab === "recovery" && <RecoveryAndInitTab />}
    </section>
  );
}

function SanctionsListTab() {
  const t = useTranslations("adminOperations");
  const locale = useLocale();

  const [validityFilter, setValidityFilter] = useState<"ACTIVE" | "ALL">("ACTIVE");
  const [scopeFilter, setScopeFilter] = useState<string>("ALL");
  const [filterProvider, setFilterProvider] = useState<PickedProvider | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const list = useAdminList<SanctionRow>(
    (page) =>
      adminApi.listSanctions(
        buildSanctionsQueryParams({
          status: validityFilter,
          scope: scopeFilter,
          providerId: filterProvider?.providerProfileId ?? "",
          page,
          size: 15,
        }),
      ),
    `sanctions:${validityFilter}:${scopeFilter}:${filterProvider?.providerProfileId ?? ""}`,
  );

  // Create sanction drawer state
  const [createOpen, setCreateOpen] = useState(false);
  const [createProvider, setCreateProvider] = useState<PickedProvider | null>(null);
  const [scope, setScope] = useState<string>("PROVIDER");
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [expiryMode, setExpiryMode] = useState<"INDEFINITE" | "TIMED">("INDEFINITE");
  const [expiresAtInput, setExpiresAtInput] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Revoke dialog state
  const [revokeTarget, setRevokeTarget] = useState<SanctionRow | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [revoking, setRevoking] = useState(false);
  const flight = useRef(false);

  const openCreateDrawer = () => {
    setCreateError(null);
    setCreateProvider(filterProvider);
    setScope("PROVIDER");
    setReference("");
    setReason("");
    setExpiryMode("INDEFINITE");
    setExpiresAtInput("");
    setCreateOpen(true);
  };

  const submitCreate = async () => {
    if (flight.current || creating) return;
    if (!createProvider?.providerProfileId) {
      setCreateError(t("pickerRequired"));
      return;
    }
    const payload = buildSanctionPayload({
      scope,
      reason,
      reference,
      expiryMode,
      expiresAt: expiresAtInput,
    });
    if (!payload) {
      setCreateError(expiryMode === "TIMED" ? t("sanctionExpiryInvalid") : t("reasonRequired"));
      return;
    }
    flight.current = true;
    setCreating(true);
    setCreateError(null);
    try {
      const r = await adminApi.createSanction(createProvider.providerProfileId, payload);
      if (!r?.result?.id) throw new Error(t("failedRequest"));
      setCreateOpen(false);
      setNotice({ tone: "success", text: t("sanctionCreated") });
      list.reload();
    } catch (err) {
      setCreateError(errorMessage(err, t));
    } finally {
      flight.current = false;
      setCreating(false);
    }
  };

  const confirmRevoke = async () => {
    if (!revokeTarget || !revokeReason.trim() || revokeTarget.version == null || flight.current) return;
    flight.current = true;
    setRevoking(true);
    try {
      await adminApi.revokeSanction(revokeTarget.providerId, revokeTarget.id, {
        reason: revokeReason.trim(),
        expectedVersion: revokeTarget.version,
      });
      setRevokeTarget(null);
      setRevokeReason("");
      setNotice({ tone: "success", text: t("sanctionRevoked") });
      list.reload();
    } catch (err) {
      const code = err && typeof err === "object" && "code" in err ? Number(err.code) : null;
      const isStale = code === 1033 || (err instanceof Error && /STALE/i.test(err.message));
      setNotice({ tone: "error", text: isStale ? t("sanctionStaleVersion") : errorMessage(err, t) });
      setRevokeTarget(null);
      setRevokeReason("");
      if (isStale) list.reload();
    } finally {
      flight.current = false;
      setRevoking(false);
    }
  };

  return (
    <div className={styles.stack}>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <div className={styles.actions} style={{ justifyContent: "space-between" }}>
        <button type="button" className={cx(styles.btn, styles.btnPrimary)} onClick={openCreateDrawer}>
          <Plus size={14} aria-hidden="true" /> {t("sanctionCreateOpen")}
        </button>
        <button type="button" className={styles.btn} onClick={list.reload}>
          <RefreshCw size={14} aria-hidden="true" /> {t("reload")}
        </button>
      </div>

      <FilterBar
        onReset={() => {
          setValidityFilter("ACTIVE");
          setScopeFilter("ALL");
          setFilterProvider(null);
        }}
      >
        <label className={styles.field}>
          {t("sanctionStatusFilter")}
          <select
            aria-label={t("sanctionStatusFilter")}
            value={validityFilter}
            onChange={(e) => setValidityFilter(e.target.value as "ACTIVE" | "ALL")}
          >
            <option value="ACTIVE">{t("sanctionFilterActive")}</option>
            <option value="ALL">{t("sanctionFilterAll")}</option>
          </select>
        </label>
        <label className={styles.field}>
          {t("sanctionScopeFilter")}
          <select
            aria-label={t("sanctionScopeFilter")}
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
          >
            <option value="ALL">{t("sanctionScopeALL")}</option>
            {SANCTION_SCOPES.map((s) => (
              <option key={s} value={s}>
                {t(`sanctionScope${s}`)}
              </option>
            ))}
          </select>
        </label>
        <div style={{ flex: "2 1 280px" }}>
          <ProviderPicker
            label={t("providerColumn")}
            value={filterProvider}
            onChange={setFilterProvider}
          />
        </div>
      </FilterBar>

      <div className={styles.card}>
        <ListState
          loading={list.loading}
          error={list.error}
          empty={!list.items.length}
          onRetry={list.reload}
        />
        {!list.loading && !list.error && list.items.length > 0 && (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>{t("providerColumn")}</th>
                    <th>{t("sanctionScopeFilter")}</th>
                    <th>{t("reason")}</th>
                    <th>{t("sanctionEffective")}</th>
                    <th>{t("sanctionExpires")}</th>
                    <th>{t("status")}</th>
                    <th>{t("actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.items.map((s) => {
                    const st = getSanctionStatus(s);
                    const canRevoke = (st === "ACTIVE" || st === "SCHEDULED") && s.version != null;
                    return (
                      <tr key={s.id}>
                        <td>
                          <ActorBadge id={s.providerId} />
                        </td>
                        <td>
                          <span className={cx(styles.badge, styles.badgeInfo)}>{s.scope}</span>
                        </td>
                        <td style={{ whiteSpace: "normal", minWidth: 220 }}>
                          <div className={styles.cellMain}>{s.reason}</div>
                          <div className={styles.cellSub}>
                            {t("reference")}: <span className={styles.mono}>{s.reference}</span>
                          </div>
                        </td>
                        <td>{formatDate(s.effectiveAt, locale)}</td>
                        <td>{s.expiresAt ? formatDate(s.expiresAt, locale) : t("sanctionIndefinite")}</td>
                        <td>
                          <span
                            className={cx(
                              styles.badge,
                              st === "ACTIVE"
                                ? styles.badgeDanger
                                : st === "REVOKED"
                                  ? styles.badgeSuccess
                                  : styles.badgeWarning,
                            )}
                          >
                            {t(`sanctionStatus${st}`)}
                          </span>
                          {s.revokedAt && (
                            <div className={styles.cellSub}>
                              {t("sanctionRevokedMeta", { at: formatDate(s.revokedAt, locale) })}
                              {s.revokedBy && (
                                <>
                                  {" · "}
                                  <ActorBadge id={s.revokedBy} />
                                </>
                              )}
                            </div>
                          )}
                        </td>
                        <td>
                          {canRevoke ? (
                            <button
                              type="button"
                              className={cx(styles.btn, styles.btnDanger)}
                              onClick={() => {
                                setRevokeReason("");
                                setRevokeTarget(s);
                              }}
                            >
                              <ShieldOff size={14} aria-hidden="true" /> {t("sanctionRevoke")}
                            </button>
                          ) : (
                            <span className={styles.mono}>—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              page={list.page}
              totalPages={list.totalPages}
              totalElements={list.totalElements}
              onChange={list.setPage}
            />
          </>
        )}
      </div>

      <Drawer
        open={createOpen}
        title={t("sanctionCreateOpen")}
        onClose={() => {
          if (shouldCloseDrawer({ hasDialogOpen: Boolean(revokeTarget), busy: creating || revoking })) {
            setCreateOpen(false);
          }
        }}
        footer={
          <>
            <button type="button" className={styles.btn} disabled={creating} onClick={() => setCreateOpen(false)}>
              {t("cancel")}
            </button>
            <button
              type="button"
              className={cx(styles.btn, styles.btnPrimary)}
              disabled={creating || !createProvider || !reason.trim() || !reference.trim()}
              onClick={() => void submitCreate()}
            >
              {t("sanctionCreateSubmit")}
            </button>
          </>
        }
      >
        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault();
            void submitCreate();
          }}
        >
          {createError && <Notice tone="error">{createError}</Notice>}
          <ProviderPicker
            value={createProvider}
            onChange={setCreateProvider}
            disabled={creating}
          />
          <label className={styles.field}>
            {t("sanctionScopeFilter")}
            <select value={scope} disabled={creating} onChange={(e) => setScope(e.target.value)}>
              {SANCTION_SCOPES.map((s) => (
                <option key={s} value={s}>
                  {t(`sanctionScope${s}`)}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            {t("reference")}
            <input
              required
              maxLength={200}
              disabled={creating}
              value={reference}
              placeholder={t("sanctionReferencePlaceholder")}
              onChange={(e) => setReference(e.target.value)}
            />
          </label>
          <div className={styles.field}>
            <span>{t("sanctionExpiryMode")}</span>
            <div className={styles.radioRow}>
              <label className={styles.radioOption}>
                <input
                  type="radio"
                  name="expiryMode"
                  checked={expiryMode === "INDEFINITE"}
                  disabled={creating}
                  onChange={() => setExpiryMode("INDEFINITE")}
                />
                {t("sanctionIndefinite")}
              </label>
              <label className={styles.radioOption}>
                <input
                  type="radio"
                  name="expiryMode"
                  checked={expiryMode === "TIMED"}
                  disabled={creating}
                  onChange={() => setExpiryMode("TIMED")}
                />
                {t("sanctionTimed")}
              </label>
            </div>
          </div>
          {expiryMode === "TIMED" && (
            <label className={styles.field}>
              {t("sanctionExpires")}
              <input
                type="datetime-local"
                required
                disabled={creating}
                value={expiresAtInput}
                onChange={(e) => setExpiresAtInput(e.target.value)}
              />
            </label>
          )}
          <label className={styles.field}>
            {t("reason")}
            <textarea
              required
              maxLength={1000}
              disabled={creating}
              value={reason}
              placeholder={t("sanctionReasonPlaceholder")}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        </form>
      </Drawer>

      {revokeTarget && (
        <ConfirmDialog
          title={t("sanctionRevokeTitle")}
          body={
            <div className={styles.stack}>
              <p>{t("sanctionRevokeDesc")}</p>
              <ActorBadge id={revokeTarget.providerId} />
              <div className={styles.cellSub}>
                {revokeTarget.scope} · {revokeTarget.reason}
              </div>
              <label className={styles.field}>
                {t("reason")}
                <textarea
                  required
                  maxLength={1000}
                  disabled={revoking}
                  value={revokeReason}
                  placeholder={t("sanctionReasonPlaceholder")}
                  onChange={(e) => setRevokeReason(e.target.value)}
                />
              </label>
            </div>
          }
          confirmLabel={t("sanctionRevoke")}
          danger
          busy={revoking}
          disabled={!revokeReason.trim()}
          onConfirm={() => void confirmRevoke()}
          onCancel={() => !revoking && setRevokeTarget(null)}
        />
      )}
    </div>
  );
}

function SanctionAppealsTab() {
  const t = useTranslations("adminOperations");
  const locale = useLocale();
  const appealsList = useAdminArray<AppealRow>(async () => {
    const r = await adminApi.pendingSanctionAppeals();
    if (!Array.isArray(r?.result)) throw new Error(t("failedRequest"));
    return { result: r.result as AppealRow[] };
  }, "sanction-appeals");
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [decision, setDecision] = useState<{ appeal: AppealRow; accepted: boolean } | null>(null);
  const [decisionReason, setDecisionReason] = useState("");
  const [busy, setBusy] = useState(false);
  const flight = useRef(false);

  const confirmDecision = async () => {
    if (!decision || !decisionReason.trim() || flight.current) return;
    flight.current = true;
    setBusy(true);
    setDialogError(null);
    try {
      await adminApi.reviewSanctionAppeal(decision.appeal.id, {
        accepted: decision.accepted,
        reason: decisionReason.trim(),
        expectedVersion: decision.appeal.version,
      });
      setDecision(null);
      setDecisionReason("");
      setDialogError(null);
      setNotice({ tone: "success", text: t("appealDecisionSaved") });
      appealsList.reload();
    } catch (err) {
      const code = err && typeof err === "object" && "code" in err ? Number(err.code) : null;
      const msg = errorMessage(err, t);
      const isStale = code === 1033 || (err instanceof Error && /STALE|INVALID_STATE_TRANSITION/i.test(err.message));
      if (isStale) {
        setDecision(null);
        setDecisionReason("");
        setDialogError(null);
        setNotice({ tone: "error", text: msg });
        appealsList.reload();
      } else {
        setDialogError(msg);
      }
    } finally {
      flight.current = false;
      setBusy(false);
    }
  };

  return (
    <div className={styles.stack}>
      <div className={styles.actions} style={{ justifyContent: "flex-end" }}>
        <button type="button" className={styles.btn} disabled={appealsList.loading || busy} onClick={appealsList.reload}>
          <RefreshCw size={14} aria-hidden="true" /> {t("reload")}
        </button>
      </div>

      {notice && !decision && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <div className={cx(styles.card, styles.cardPad)}>
        <ListState
          loading={appealsList.loading}
          error={appealsList.error}
          empty={!appealsList.loading && !appealsList.error && appealsList.items.length === 0}
          onRetry={appealsList.reload}
        />
        {!appealsList.loading && !appealsList.error && appealsList.items.length > 0 && (
          <ul className={styles.miniList}>
            {appealsList.items.map((a) => (
              <li key={a.id} className={styles.miniListItem}>
                <div className={styles.miniListHeader}>
                  <ActorBadge id={a.userId} showRole />
                  <span className={styles.mono} title={a.sanctionId}>
                    {t("appealSanctionRef")}: {shortId(a.sanctionId)}
                  </span>
                </div>
                <div className={styles.cellSub}>
                  {t("appealSubmittedAt")}: {formatDate(a.submittedAt, locale)}
                  {a.reviewDueAt && ` · ${t("appealDueAt")}: ${formatDate(a.reviewDueAt, locale)}`}
                </div>
                <p className={styles.detailValue}>{a.explanation}</p>
                <PrivateAttachments kind="sanction" id={a.sanctionId} canUpload={false} />
                <div className={styles.actions}>
                  <button
                    type="button"
                    className={cx(styles.btn, styles.btnSuccess)}
                    disabled={busy}
                    onClick={() => {
                      setDecisionReason("");
                      setDialogError(null);
                      setNotice(null);
                      setDecision({ appeal: a, accepted: true });
                    }}
                  >
                    {t("appealAccept")}
                  </button>
                  <button
                    type="button"
                    className={cx(styles.btn, styles.btnDanger)}
                    disabled={busy}
                    onClick={() => {
                      setDecisionReason("");
                      setDialogError(null);
                      setNotice(null);
                      setDecision({ appeal: a, accepted: false });
                    }}
                  >
                    {t("appealReject")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {decision && (
        <ConfirmDialog
          title={t("appealDecisionTitle", {
            action: decision.accepted ? t("appealAccept") : t("appealReject"),
          })}
          body={
            <div className={styles.stack}>
              <p>{t("appealDecisionDesc")}</p>
              <ActorBadge id={decision.appeal.userId} />
              <label className={styles.field}>
                {t("reason")}
                <textarea
                  required
                  maxLength={1000}
                  disabled={busy}
                  value={decisionReason}
                  placeholder={t("sanctionReasonPlaceholder")}
                  onChange={(e) => setDecisionReason(e.target.value)}
                />
              </label>
              {dialogError && <Notice tone="error">{dialogError}</Notice>}
            </div>
          }
          confirmLabel={decision.accepted ? t("appealAccept") : t("appealReject")}
          danger={!decision.accepted}
          busy={busy}
          disabled={!decisionReason.trim()}
          onConfirm={() => void confirmDecision()}
          onCancel={() => {
            if (!busy) {
              setDialogError(null);
              setDecision(null);
            }
          }}
        />
      )}
    </div>
  );
}

function RecoveryAndInitTab() {
  const t = useTranslations("adminOperations");
  const [provider, setProvider] = useState<PickedProvider | null>(null);
  const [reputation, setReputation] = useState<{ key: string; score: number | null; error: boolean } | null>(null);
  const [recoveryReason, setRecoveryReason] = useState("");
  const [initReason, setInitReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [rev, setRev] = useState(0);
  const flight = useRef(false);

  const pid = provider?.providerProfileId ?? "";
  const repKey = pid ? `${pid}:${rev}` : "";

  useEffect(() => {
    if (!pid) return;
    let active = true;
    trustApi
      .getReputation(pid)
      .then((res) => {
        const score = (res as { result?: { score?: number } })?.result?.score;
        if (active) setReputation({ key: repKey, score: typeof score === "number" ? score : null, error: false });
      })
      .catch(() => {
        if (active) setReputation({ key: repKey, score: null, error: true });
      });
    return () => {
      active = false;
    };
  }, [pid, repKey]);

  const activeRep = repKey && reputation?.key === repKey ? reputation : null;
  const band = getReputationBand(activeRep?.score ?? null, null);

  const runAction = async (
    kind: "approveRecovery" | "completeRecovery" | "initReputation",
    reasonText: string,
  ) => {
    if (!pid || !reasonText.trim() || flight.current) return;
    flight.current = true;
    setBusy(true);
    setNotice(null);
    try {
      if (kind === "approveRecovery") {
        await adminApi.approveRecovery(pid, reasonText.trim());
        setNotice({ tone: "success", text: t("recoveryApprovedMsg") });
        setRecoveryReason("");
      } else if (kind === "completeRecovery") {
        await adminApi.completeRecovery(pid, reasonText.trim());
        setNotice({ tone: "success", text: t("recoveryCompletedMsg") });
        setRecoveryReason("");
      } else {
        await adminApi.initializeProviderReputation(pid, reasonText.trim());
        setNotice({ tone: "success", text: t("reputationInitMsg") });
        setInitReason("");
      }
      setRev((n) => n + 1);
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err, t) });
    } finally {
      flight.current = false;
      setBusy(false);
    }
  };

  return (
    <div className={styles.stack}>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <div className={cx(styles.card, styles.cardPad, styles.stack)}>
        <ProviderPicker value={provider} onChange={setProvider} disabled={busy} />
        {pid && (
          <div className={styles.badgeRow}>
            <span className={styles.cellSub}>{t("reputationCurrentLabel")}:</span>
            {!activeRep ? (
              <span className={styles.badge}>{t("loading")}</span>
            ) : activeRep.error || activeRep.score === null ? (
              <span className={styles.badge}>{t("provider360ReputationMissing")}</span>
            ) : (
              <>
                <span className={cx(styles.badge, band.tone === "danger" ? styles.badgeDanger : band.tone === "warning" ? styles.badgeWarning : styles.badgeSuccess)}>
                  {t("provider360ReputationScore", { score: activeRep.score })}
                </span>
                <span className={styles.badge}>{t(`provider360D09_${band.key}`)}</span>
              </>
            )}
          </div>
        )}
      </div>

      <div className={cx(styles.card, styles.cardPad, styles.stack)}>
        <div>
          <h2>{t("recoveryTitle")}</h2>
          <p className={styles.pageSub}>{t("recoverySub")}</p>
        </div>
        <label className={styles.field}>
          {t("reason")}
          <textarea
            maxLength={1000}
            disabled={busy}
            value={recoveryReason}
            placeholder={t("sanctionReasonPlaceholder")}
            onChange={(e) => setRecoveryReason(e.target.value)}
          />
        </label>
        <div className={styles.actions}>
          <button
            type="button"
            className={cx(styles.btn, styles.btnPrimary)}
            disabled={busy || !pid || !recoveryReason.trim()}
            onClick={() => void runAction("approveRecovery", recoveryReason)}
          >
            {t("recoveryApproveBtn")}
          </button>
          <button
            type="button"
            className={cx(styles.btn, styles.btnSuccess)}
            disabled={busy || !pid || !recoveryReason.trim()}
            onClick={() => void runAction("completeRecovery", recoveryReason)}
          >
            {t("recoveryCompleteBtn")}
          </button>
        </div>
      </div>

      <div className={cx(styles.card, styles.cardPad, styles.stack)}>
        <div>
          <h2>{t("reputationInitTitle")}</h2>
          <p className={styles.pageSub}>{t("reputationInitSub")}</p>
        </div>
        <label className={styles.field}>
          {t("reason")}
          <textarea
            maxLength={1000}
            disabled={busy}
            value={initReason}
            placeholder={t("sanctionReasonPlaceholder")}
            onChange={(e) => setInitReason(e.target.value)}
          />
        </label>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.btn}
            disabled={busy || !pid || !initReason.trim()}
            onClick={() => void runAction("initReputation", initReason)}
          >
            {t("reputationInitBtn")}
          </button>
        </div>
      </div>
    </div>
  );
}
