"use client";

import { useRef, useState } from "react";
import { adminApi, useAuthToken } from "@/components/shell/backend";
import { Notice, PageHeader, errorMessage, formatDate, formatMoney } from "./ui";
import styles from "./admin.module.css";

type Review = { orderId: string; status: string; requestedAt: string; dueAt: string; version: number };
type Detail = {
  review: Review;
  snapshot: { points: number; inputHash: string; lockedAt: string; modelVersion: string; ruleVersion: string };
  quote?: { reference: string; input: { scope: string; price: number; currency: string; durationDays: number }; remainingPairCap: number; remainingProviderCap: number } | null;
};

export default function AdminRewardReviews() {
  const token = useAuthToken();
  return <Content key={token ?? "guest"} />;
}

function Content() {
  const [rows, setRows] = useState<Review[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [reason, setReason] = useState("");
  const [points, setPoints] = useState("2");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const flight = useRef(false);

  async function load() {
    try {
      const response = await adminApi.pendingRewardReviews();
      if (!Array.isArray(response?.result)) throw new Error("Invalid reward queue");
      setRows(response.result);
      setDetail(null);
      setError("");
    } catch (err) { setError(errorMessage(err)); }
  }

  async function inspect(orderId: string) {
    if (flight.current) return;
    flight.current = true; setBusy(true); setDetail(null);
    try {
      const result = (await adminApi.getRewardReview(orderId)).result as Detail;
      if (!result?.snapshot || result.review?.orderId !== orderId) throw new Error("Invalid reward review detail");
      setDetail(result);
      setPoints(String(result.snapshot.points));
      setReason("");
      setError("");
    } catch (err) { setError(errorMessage(err)); }
    finally { flight.current = false; setBusy(false); }
  }

  async function submit(orderId: string) {
    if (flight.current || !detail || detail.review.orderId !== orderId) return;
    flight.current = true; setBusy(true);
    try {
      await adminApi.reviewReward(orderId, { points: Number(points), reason: reason.trim(), expectedVersion: detail.review.version });
      await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { flight.current = false; setBusy(false); }
  }

  return <section className={styles.stack}>
    <PageHeader title="Rà soát thưởng bất thường" sub="Mục tiêu 72 giờ; grant vẫn chịu cap 5/cặp/30 ngày và 10/Provider/7 ngày.">
      <button type="button" className={styles.btn} disabled={busy} onClick={() => void load()}>Tải hàng chờ</button>
    </PageHeader>
    {error && <Notice tone="error">{error}</Notice>}
    {rows.map(row => <article key={row.orderId} className={`${styles.card} ${styles.cardPad} ${styles.stack}`}>
      <p><strong>Order {row.orderId}</strong> · Hạn mục tiêu {formatDate(row.dueAt)}</p>
      <button type="button" className={styles.btn} disabled={busy} onClick={() => void inspect(row.orderId)}>Xem snapshot và quote</button>
      {detail?.review.orderId === row.orderId && <>
        <p>Snapshot {detail.snapshot.inputHash} · Chốt {formatDate(detail.snapshot.lockedAt)} · Điểm {detail.snapshot.points} · {detail.snapshot.ruleVersion} / {detail.snapshot.modelVersion}</p>
        {detail.quote ? <p>Quote {detail.quote.reference} · {detail.quote.input.scope} · {formatMoney("vi-VN", detail.quote.input.price, detail.quote.input.currency)} · {detail.quote.input.durationDays} ngày · Còn cap cặp {detail.quote.remainingPairCap}, Provider {detail.quote.remainingProviderCap}</p>
          : <p>Snapshot lịch sử không có receipt quote để đối chiếu.</p>}
        <label className={styles.field}>Điểm duyệt<input type="number" min={0} max={detail.snapshot.points} value={points} onChange={event => setPoints(event.target.value)} /></label>
        <label className={styles.field}>Giải trình<textarea value={reason} onChange={event => setReason(event.target.value)} maxLength={1000} /></label>
        <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy || !reason.trim() || !Number.isInteger(Number(points)) || Number(points) < 0 || Number(points) > detail.snapshot.points} onClick={() => void submit(row.orderId)}>Ghi kết quả review</button>
      </>}
    </article>)}
  </section>;
}
