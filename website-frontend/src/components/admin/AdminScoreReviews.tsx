"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { adminApi, useAuthToken } from "@/components/shell/backend";
import ScoreReviewHistory, { type ScoreReviewReceipt } from "../pages/provider/ScoreReviewHistory";
import { ActorBadge, ListState, Notice, PageHeader, cx, errorMessage, formatDate } from "./ui";
import styles from "./admin.module.css";

type Pending = { providerId: string; score: number; sourceVersion: number; lowScoreSince?: string };
type Command = {
  expectedReputationVersion: number;
  outcome: ScoreReviewReceipt["outcome"];
  reason: string;
  reference: string;
};

export default function AdminScoreReviews({ embedded = false }: { embedded?: boolean }) {
  const token = useAuthToken();
  return <ScoreReviewsContent key={token ?? "guest"} embedded={embedded} />;
}

function ScoreReviewsContent({ embedded }: { embedded: boolean }) {
  const t = useTranslations("adminOperations");
  const locale = useLocale();

  const [rows, setRows] = useState<Pending[]>([]);
  const [selected, setSelected] = useState<Pending | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [outcome, setOutcome] = useState<Command["outcome"]>("KEEP_RESTRICTED");
  const [retry, setRetry] = useState<Command | null>(null);
  const [receipt, setReceipt] = useState<ScoreReviewReceipt | null>(null);
  const flight = useRef(false);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await adminApi.pendingScoreReviews();
      if (mounted.current) {
        setRows(response.result);
        setError("");
      }
    } catch (e) {
      if (mounted.current) setError(errorMessage(e, t));
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    mounted.current = true;
    let active = true;
    adminApi
      .pendingScoreReviews()
      .then((response) => {
        if (active) setRows(response.result);
      })
      .catch((e) => {
        if (active) setError(errorMessage(e, t));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      mounted.current = false;
    };
  }, [t]);

  async function submit() {
    if (!selected || flight.current) return;
    const command =
      retry ?? {
        expectedReputationVersion: selected.sourceVersion,
        outcome,
        reason: reason.trim(),
        reference: reference.trim(),
      };
    flight.current = true;
    setBusy(true);
    setError("");
    // Persist the exact command before sending so lost-ACK retries replay identical version & payload.
    setRetry(command);
    try {
      const response = await adminApi.reviewProviderScore(selected.providerId, command);
      if (!mounted.current) return;
      setReceipt(response.result);
      setRetry(null);
      await load();
    } catch (e) {
      if (mounted.current) setError(errorMessage(e, t));
    } finally {
      flight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  const outcomeLabel = (value: ScoreReviewReceipt["outcome"]) => t(`scoreReviewOutcome_${value}`);

  return (
    <section className={styles.stack}>
      {embedded ? (
        <div className={styles.sectionHeading}>
          <div>
            <h2>{t("scoreReviewsTitle")}</h2>
            <p className={styles.pageSub}>{t("scoreReviewsSub")}</p>
          </div>
          <button
            type="button"
            className={styles.btn}
            disabled={busy || loading}
            onClick={() => {
              setError("");
              void load();
            }}
          >
            <RefreshCw size={14} aria-hidden="true" /> {t("reload")}
          </button>
        </div>
      ) : (
        <PageHeader title={t("scoreReviewsTitle")} sub={t("scoreReviewsSub")}>
          <button
            type="button"
            className={styles.btn}
            disabled={busy || loading}
            onClick={() => {
              setError("");
              void load();
            }}
          >
            <RefreshCw size={14} aria-hidden="true" /> {t("reload")}
          </button>
        </PageHeader>
      )}

      {error && <Notice tone="error">{error}</Notice>}

      <div className={cx(styles.card, styles.cardPad)}>
        <ListState
          loading={loading}
          error={null}
          empty={!loading && !error && rows.length === 0}
          onRetry={() => void load()}
        />
        {!loading && rows.length > 0 && (
          <ul className={styles.miniList}>
            {rows.map((row) => {
              const isSelected = selected?.providerId === row.providerId;
              return (
                <li key={row.providerId} className={styles.miniListItem}>
                  <div className={styles.miniListHeader}>
                    <ActorBadge id={row.providerId} />
                    <div className={styles.badgeRow}>
                      <span className={cx(styles.badge, styles.badgeDanger)}>
                        {t("scoreReviewScore")}: {row.score}
                      </span>
                      <span className={styles.badge}>
                        {t("scoreReviewVersion")}: {row.sourceVersion}
                      </span>
                    </div>
                  </div>
                  <div className={styles.miniListHeader}>
                    <span className={styles.cellSub}>
                      {t("scoreReviewLowSince")}:{" "}
                      {row.lowScoreSince ? formatDate(row.lowScoreSince, locale) : t("scoreReviewUnknownDate")}
                    </span>
                    <button
                      type="button"
                      className={cx(styles.btn, isSelected && styles.btnPrimary)}
                      disabled={busy || retry !== null}
                      onClick={() => {
                        setSelected(row);
                        setReceipt(null);
                        setReason("");
                        setReference("");
                        setOutcome("KEEP_RESTRICTED");
                        setError("");
                      }}
                    >
                      {t("view")}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {selected && (
        <section className={cx(styles.card, styles.cardPad, styles.stack)}>
          <div className={styles.sectionHeading}>
            <h2>{t("scoreReviewDetailTitle")}</h2>
            <ActorBadge id={selected.providerId} />
          </div>
          <div className={styles.badgeRow}>
            <span className={cx(styles.badge, styles.badgeDanger)}>
              {t("scoreReviewScore")}: {selected.score}
            </span>
            <span className={styles.badge}>
              {t("scoreReviewVersion")}: {selected.sourceVersion}
            </span>
            <span className={styles.badge}>
              {t("scoreReviewLowSince")}:{" "}
              {selected.lowScoreSince ? formatDate(selected.lowScoreSince, locale) : t("scoreReviewUnknownDate")}
            </span>
          </div>

          {receipt ? (
            <Notice tone="success">
              {t("scoreReviewReceipt", {
                outcome: outcomeLabel(receipt.outcome),
                reviewId: receipt.reviewId,
              })}
            </Notice>
          ) : (
            <form
              className={styles.form}
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <fieldset disabled={busy || retry !== null} className={styles.form} style={{ border: 0, padding: 0 }}>
                <label className={styles.field}>
                  {t("scoreReviewOutcomeLabel")}
                  <select
                    value={outcome}
                    onChange={(e) => setOutcome(e.target.value as Command["outcome"])}
                  >
                    <option value="KEEP_RESTRICTED">{t("scoreReviewOutcome_KEEP_RESTRICTED")}</option>
                    <option value="BAN_PROVIDER">{t("scoreReviewOutcome_BAN_PROVIDER")}</option>
                  </select>
                </label>
                <label className={styles.field}>
                  {t("reference")}
                  <input
                    required
                    maxLength={200}
                    value={reference}
                    placeholder={t("sanctionReferencePlaceholder")}
                    onChange={(e) => setReference(e.target.value)}
                  />
                </label>
                <label className={styles.field}>
                  {t("reason")}
                  <textarea
                    required
                    maxLength={1000}
                    value={reason}
                    placeholder={t("sanctionReasonPlaceholder")}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
              </fieldset>
              {retry && <Notice tone="error">{t("scoreReviewRetryNotice")}</Notice>}
              <div className={styles.actions}>
                <button
                  type="submit"
                  className={cx(styles.btn, styles.btnPrimary)}
                  disabled={busy || (!retry && (!reason.trim() || !reference.trim()))}
                >
                  {busy
                    ? t("scoreReviewSubmitting")
                    : retry
                      ? t("scoreReviewRetrySubmit")
                      : t("scoreReviewSubmit")}
                </button>
                {retry && (
                  <button
                    type="button"
                    className={styles.btn}
                    disabled={busy}
                    onClick={() => {
                      setRetry(null);
                      setSelected(null);
                      void load();
                    }}
                  >
                    {t("scoreReviewResetSelection")}
                  </button>
                )}
              </div>
            </form>
          )}

          <ScoreReviewHistory providerId={selected.providerId} revision={receipt ? 1 : 0} />
        </section>
      )}
    </section>
  );
}
