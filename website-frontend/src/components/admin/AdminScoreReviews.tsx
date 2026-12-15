"use client";

import { useTranslations as useUiCopy } from 'next-intl';
import { useEffect, useRef, useState } from "react";
import { adminApi, useAuthToken } from "@/components/shell/backend";
import ScoreReviewHistory, { type ScoreReviewReceipt, scoreReviewLabel } from "../pages/provider/ScoreReviewHistory";
import { Notice, PageHeader, errorMessage } from "./ui";
import styles from "./admin.module.css";

type Pending = { providerId: string; score: number; sourceVersion: number; lowScoreSince?: string };
type Command = { expectedReputationVersion: number; outcome: ScoreReviewReceipt["outcome"]; reason: string; reference: string };

export default function AdminScoreReviews() {
  const token = useAuthToken();
  return <Content key={token ?? "guest"} />;
}

function Content() {
  const t = useUiCopy('adminOperations');

  const uiCopy = useUiCopy('ui');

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

  async function load() {
    setLoading(true);
    try {
      const response = await adminApi.pendingScoreReviews();
      if (mounted.current) setRows(response.result);
    } catch (e) { if (mounted.current) setError(errorMessage(e, t)); }
    finally { if (mounted.current) setLoading(false); }
  }
  useEffect(() => {
    mounted.current = true;
    let active = true;
    adminApi.pendingScoreReviews().then(response => {
      if (active) setRows(response.result);
    }).catch(e => { if (active) setError(errorMessage(e, t)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; mounted.current = false; };
  }, [t]);

  async function submit() {
    if (!selected || flight.current) return;
    const command = retry ?? { expectedReputationVersion: selected.sourceVersion, outcome, reason: reason.trim(), reference: reference.trim() };
    flight.current = true; setBusy(true); setError(""); setRetry(command);
    try {
      const response = await adminApi.reviewProviderScore(selected.providerId, command);
      if (!mounted.current) return;
      setReceipt(response.result); setRetry(null);
      await load();
    } catch (e) { if (mounted.current) setError(errorMessage(e, t)); }
    finally { flight.current = false; if (mounted.current) setBusy(false); }
  }

  return <section className={styles.stack}>
    <PageHeader title={uiCopy('cfe9ed91f58')} />
    <p>{uiCopy('c188cc979ff')}</p>
    {error && <Notice tone="error">{error}</Notice>}
    <button type="button" className={styles.btn} disabled={busy || loading} onClick={() => { setError(""); void load(); }}>{uiCopy('c1867f0e7e6')}</button>
    {loading ? <p role="status">{uiCopy('c42d77f3ae5')}</p> : rows.length === 0 ? <p>{uiCopy('c5675fea9ec')}</p> : <ul className={`${styles.card} ${styles.cardPad} ${styles.stack}`}>{rows.map(row =>
      <li key={row.providerId}><button type="button" className={styles.btn} disabled={busy || retry !== null} onClick={() => {
        setSelected(row); setReceipt(null); setReason(""); setReference(""); setOutcome("KEEP_RESTRICTED"); setError("");
      }}>{row.providerId} {" "}{uiCopy('c1ad6a550e7')}{" "}{row.score} {" "}{uiCopy('c9a0c5e4e53')}{" "}{row.sourceVersion}</button></li>
    )}</ul>}
    {selected && <section className={`${styles.card} ${styles.cardPad} ${styles.stack}`}>
      <h2>{uiCopy('c7f401d2e38')}{" "}{selected.providerId}</h2>
      <p>{uiCopy('c19a81d3f2a')}{" "}{selected.score} {" "}{uiCopy('c9a0c5e4e53')}{" "}{selected.sourceVersion} {" "}{uiCopy('cc4c994e939')}{" "}{selected.lowScoreSince ? new Date(selected.lowScoreSince).toLocaleString("vi-VN") : uiCopy('cf7654da3ef')}</p>
      {receipt ? <p role="status">{uiCopy('c64b38651dc')}{" "}{scoreReviewLabel(receipt.outcome,uiCopy)} {" "}{uiCopy('c5c07b5874e')}{" "}{receipt.reviewId}</p> : <form className={styles.form} onSubmit={e => { e.preventDefault(); void submit(); }}>
        <fieldset disabled={busy || retry !== null}>
          <label className={styles.field}>{uiCopy('c1dfc4db949')}{" "}<select value={outcome} onChange={e => setOutcome(e.target.value as Command["outcome"])}>
            <option value="KEEP_RESTRICTED">{uiCopy('c391476939f')}</option><option value="BAN_PROVIDER">{uiCopy('ce2e5d491ed')}</option>
          </select></label>
          <label className={styles.field}>{uiCopy('c5d29205550')}{" "}<input required maxLength={200} value={reference} onChange={e => setReference(e.target.value)} /></label>
          <label className={styles.field}>{uiCopy('c1a51692b34')}{" "}<textarea required maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} /></label>
        </fieldset>
        {retry && <p>{uiCopy('c1df41a337a')}</p>}
        <button className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy || (!retry && (!reason.trim() || !reference.trim()))}>{busy ? uiCopy('ce2bb716866') : retry ? uiCopy('c55bd45371a') : uiCopy('c49b9e2d686')}</button>
        {retry && <button type="button" className={styles.btn} disabled={busy} onClick={() => { setRetry(null); setSelected(null); void load(); }}>{uiCopy('c74930d7e8d')}</button>}
      </form>}
      <ScoreReviewHistory providerId={selected.providerId} revision={receipt ? 1 : 0} />
    </section>}
  </section>;
}
