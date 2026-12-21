"use client";

import { useTranslations as useUiCopy } from 'next-intl';
import { useEffect, useState } from "react";
import { adminApi, useAuthToken } from "@/components/shell/backend";

export type ScoreReviewOutcome =
  | "KEEP_RESTRICTED"
  | "BAN_PROVIDER"
  | "RECOVERY_APPROVED"
  | "RECOVERY_REJECTED";

export type ScoreReviewReceipt = {
  reviewId: string;
  providerId: string;
  score: number;
  sourceVersion: number;
  outcome: ScoreReviewOutcome;
  reason: string;
  reference: string;
  reviewedAt: string;
  sanctionId?: string | null;
};

export function scoreReviewLabel(outcome: ScoreReviewOutcome, t: (key: string) => string) {
  switch (outcome) {
    case "BAN_PROVIDER":
      return t("ce2e5d491ed");
    case "RECOVERY_APPROVED":
      return t("scoreRecoveryApproved");
    case "RECOVERY_REJECTED":
      return t("scoreRecoveryRejected");
    default:
      return t("c391476939f");
  }
}

export default function ScoreReviewHistory({ providerId, revision = 0 }: { providerId: string; revision?: number }) {
  const token = useAuthToken();
  return <History key={`${token}:${providerId}:${revision}`} providerId={providerId} />;
}

function History({ providerId }: { providerId: string }) {
  const uiCopy = useUiCopy('ui');

  const [rows, setRows] = useState<ScoreReviewReceipt[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    adminApi.providerScoreReviews(providerId).then(response => {
      if (active) setRows(response.result);
    }).catch((e: unknown) => {
      if (active) setError(e instanceof Error ? e.message : uiCopy('c1da91915ae'));
    });
    return () => { active = false; };
  }, [providerId, attempt, uiCopy]);
  return <section aria-label={uiCopy('cf34e635b44')}>
    <h2>{uiCopy('c5ed9c712e2')}</h2>
    <p>{uiCopy('c4ca574b4bc')}</p>
    {error ? <p role="alert">{error} <button onClick={() => { setError(""); setAttempt(n => n + 1); }}>{uiCopy('cc58d068c7e')}</button></p>
      : rows === null ? <p role="status">{uiCopy('ced9a09cf4d')}</p>
      : rows.length === 0 ? <p>{uiCopy('c2d15904799')}</p>
      : <ul>{rows.map(row => <li key={row.reviewId}>
        <strong>{scoreReviewLabel(row.outcome, uiCopy)}</strong>
        <p>{uiCopy('c19a81d3f2a')}{" "}{row.score} {" "}{uiCopy('c9a0c5e4e53')}{" "}{row.sourceVersion} · {new Date(row.reviewedAt).toLocaleString("vi-VN")}</p>
        <p>{row.reason}</p><p>{uiCopy('c6f5ac2c739')}{" "}{row.reference}</p>
        {row.sanctionId && <p>{uiCopy('c6650823176')}{" "}{row.sanctionId}</p>}
      </li>)}</ul>}
  </section>;
}
