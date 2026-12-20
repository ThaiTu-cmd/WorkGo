"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, Card, Textarea } from "@/components/ui";
import { trustApi } from "@/components/shell/backend";
import ScoreReviewHistory from "@/components/admin/ScoreReviewHistory";
import { canAppealSanction, reputationCap } from "@/marketplace/api/providerReputation";
import styles from "./ProviderSections.module.css";

type Ledger = {
  id: string;
  kind: string;
  appliedDelta: number;
  afterScore: number;
  reason: string;
  createdAt: string;
};
type Sanction = {
  id: string;
  scope: string;
  reason: string;
  effectiveAt: string;
  revokedAt?: string | null;
  expiresAt?: string | null;
};
type Appeal = {
  id: string;
  sanctionId: string;
  status: string;
  submittedAt: string;
};

export default function ProviderReputationPanel({
  providerId,
  score,
  completedOrderCount,
  financiallyRestricted,
  onShowToast,
}: {
  providerId: string;
  score: number | null;
  completedOrderCount: number | null;
  financiallyRestricted: boolean;
  onShowToast: (message: string) => void;
}) {
  const t = useTranslations("providerProfile");
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    ledger: Ledger[] | null;
    totalPages: number;
    sanctions: Sanction[] | null;
    appeals: Appeal[] | null;
  } | null>(null);
  const [appealingId, setAppealingId] = useState<string | null>(null);
  const [explanation, setExplanation] = useState("");
  const [busy, setBusy] = useState(false);

  const key = `${providerId}|${page}|${revision}`;
  const data = result?.key === key ? result : null;
  const isNew = completedOrderCount !== null && completedOrderCount < 3;
  const cap = reputationCap(score, isNew);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      trustApi.getReputationLedger(providerId, { page }),
      trustApi.getSanctions(providerId),
      trustApi.getMyAppeals(),
    ]).then((results) => {
      if (!active) return;
      const ledgerResponse =
        results[0].status === "fulfilled"
          ? (results[0].value as { result?: { content?: Ledger[]; totalPages?: number } })
          : null;
      const sanctionResponse =
        results[1].status === "fulfilled"
          ? (results[1].value as { result?: Sanction[] })
          : null;
      const appealResponse =
        results[2].status === "fulfilled"
          ? (results[2].value as { result?: Appeal[] })
          : null;
      setResult({
        key,
        ledger: Array.isArray(ledgerResponse?.result?.content) ? ledgerResponse.result.content : null,
        totalPages: ledgerResponse?.result?.totalPages ?? 0,
        sanctions: Array.isArray(sanctionResponse?.result) ? sanctionResponse.result : null,
        appeals: Array.isArray(appealResponse?.result) ? appealResponse.result : null,
      });
    });
    return () => {
      active = false;
    };
  }, [key, page, providerId]);

  const submitAppeal = async (sanctionId: string) => {
    const reason = explanation.trim();
    if (!reason || reason.length > 2000) {
      onShowToast(t("appealInvalid"));
      return;
    }
    setBusy(true);
    try {
      const response = await trustApi.submitAppeal({ sanctionId, reason, explanation: "" });
      if (response?.code !== 1000 || !response?.result?.id) throw new Error(t("appealFailed"));
      setAppealingId(null);
      setExplanation("");
      setRevision((value) => value + 1);
      onShowToast(t("appealSubmitted"));
    } catch (err) {
      onShowToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card padding="md" as="section" className={styles.panel} aria-label={t("reputationStatus")}>
      <h2 className={styles.sectionTitle}>{t("reputationStatus")}</h2>
      <div className={styles.statsRow}>
        <Badge tone="brand">
          {t("reputation")}: {score ?? "—"} / 100
        </Badge>
        {isNew ? <Badge tone="neutral">{t("newProviderBadge")}</Badge> : null}
      </div>
      <p className={styles.muted}>{cap === null ? t("capUnknown") : t("orderCap", { p0: cap })}</p>
      {score !== null && score >= 80 ? <p className={styles.muted}>{t("newCapCaveat")}</p> : null}
      {financiallyRestricted ? (
        <p className={styles.notice} role="status">
          {t("financiallyRestricted")}
        </p>
      ) : null}
      {score !== null && score >= 5 && score <= 19 ? (
        <p className={styles.notice}>{t("recoveryGuidance")}</p>
      ) : null}
      {score !== null && score <= 4 ? (
        <p className={styles.notice}>{t("scoreReviewGuidance")}</p>
      ) : null}

      <h3 className={styles.subTitle}>{t("ledgerTitle")}</h3>
      {!data ? (
        <p className={styles.muted}>{t("loading")}</p>
      ) : data.ledger === null ? (
        <p className={styles.error} role="alert">
          {t("ledgerLoadFailed")}
        </p>
      ) : data.ledger.length ? (
        <ul className={styles.ledgerList}>
          {data.ledger.map((row) => (
            <li key={row.id}>
              {row.createdAt.slice(0, 10)} · {row.kind} · {row.appliedDelta > 0 ? "+" : ""}
              {row.appliedDelta} → {row.afterScore} {row.reason ? `· ${row.reason}` : ""}
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.muted}>{t("ledgerEmpty")}</p>
      )}

      {data && data.totalPages > 1 ? (
        <div className={styles.actions}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={page === 0}
            onClick={() => setPage((value) => value - 1)}
          >
            {t("previous")}
          </Button>
          <span className={styles.muted}>
            {page + 1} / {data.totalPages}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={page + 1 >= data.totalPages}
            onClick={() => setPage((value) => value + 1)}
          >
            {t("next")}
          </Button>
        </div>
      ) : null}

      <h3 className={styles.subTitle}>{t("sanctionsTitle")}</h3>
      {data?.appeals === null ? (
        <p className={styles.error} role="alert">
          {t("appealsLoadFailed")}
        </p>
      ) : null}
      {data?.sanctions === null ? (
        <p className={styles.error} role="alert">
          {t("sanctionsLoadFailed")}
        </p>
      ) : data?.sanctions?.length ? (
        <ul className={styles.sanctionList}>
          {data.sanctions.map((sanction) => {
            const appeal = data.appeals?.find((item) => item.sanctionId === sanction.id);
            return (
              <li key={sanction.id} className={styles.sanctionRow}>
                <div>
                  <strong>{sanction.scope}</strong> · {sanction.reason}
                </div>
                <p className={styles.muted}>
                  {t("effectiveAt")}: {new Date(sanction.effectiveAt).toLocaleDateString()}
                </p>
                {sanction.revokedAt ? <p className={styles.muted}>{t("sanctionRevoked")}</p> : null}
                {appeal ? (
                  <div>
                    <Badge tone="neutral">
                      {t("appealStatus")}: {appeal.status}
                    </Badge>
                  </div>
                ) : null}
                {data.appeals !== null && !appeal && canAppealSanction(sanction) ? (
                  <div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setAppealingId(sanction.id);
                        setExplanation("");
                      }}
                    >
                      {t("appeal")}
                    </Button>
                  </div>
                ) : null}
                {appealingId === sanction.id ? (
                  <div className={styles.editCard}>
                    <Textarea
                      label={t("appealExplanation")}
                      value={explanation}
                      maxLength={2000}
                      onChange={(event) => setExplanation(event.target.value)}
                    />
                    <div className={styles.actions}>
                      <Button
                        type="button"
                        size="sm"
                        loading={busy}
                        onClick={() => void submitAppeal(sanction.id)}
                      >
                        {t("submitAppeal")}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        onClick={() => setAppealingId(null)}
                      >
                        {t("cancel")}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : data ? (
        <p className={styles.muted}>{t("noSanctions")}</p>
      ) : null}

      <div className={styles.scoreReviewWrap}>
        <ScoreReviewHistory providerId={providerId} />
      </div>
    </Card>
  );
}
