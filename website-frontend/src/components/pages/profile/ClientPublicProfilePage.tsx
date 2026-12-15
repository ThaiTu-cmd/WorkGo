"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { authApi, trustApi, useAuthToken } from "../../shell/backend";
import { publicReviews } from "@/marketplace/api/profileOverview";
import type { CatalogFilterParams, PageKey } from "../../shell/MarketplaceShell";
import styles from "./ProfileSettingsPage.module.css";

type PublicProfile = {
  userId: string; userName: string; firstName?: string; lastName?: string;
  avatarUrl?: string; city?: string; languages?: string; bio?: string; createdAt?: string;
};
type ClientReview = { reviewId: string; rating: number; comment?: string | null };
type ClientReviews = { ratingAvg: number | null; ratingCount: number | null; totalPages: number; items: ClientReview[] };

export default function ClientPublicProfilePage({ userId, onNavigate, onShowToast }: {
  userId: string;
  onNavigate: (page: PageKey, params?: CatalogFilterParams) => void;
  onShowToast: (message: string) => void;
}) {
  const tr = useTranslations('clientPublicProfile');
  const token = useAuthToken();
  const [profileResult, setProfileResult] = useState<{ key: string; data: PublicProfile | null; error: string | null } | null>(null);
  const profile = profileResult?.key === userId ? profileResult.data : null;
  const error = profileResult?.key === userId ? profileResult.error : null;
  const [reason, setReason] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reviewPage, setReviewPage] = useState(0);
  const [reviewResult, setReviewResult] = useState<{ key: string; data: ClientReviews | null; error: boolean } | null>(null);
  const reviewKey = `${userId}|${reviewPage}`;
  const reviews = reviewResult?.key === reviewKey ? reviewResult.data : null;
  const reviewsError = reviewResult?.key === reviewKey && reviewResult.error;
  useEffect(() => {
    if (!userId) return;
    let active = true;
    authApi.getPublicUserProfile(userId).then((response: { result?: PublicProfile }) => {
      if (active) setProfileResult({ key: userId, data: response?.result ?? null, error: response?.result ? null : tr('notFound') });
    }).catch((err: Error) => { if (active) setProfileResult({ key: userId, data: null, error: err.message }); });
    return () => { active = false; };
  }, [userId, tr]);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    const key = `${userId}|${reviewPage}`;
    trustApi.getClientReviews(userId, { page: reviewPage, size: 10 })
      .then((response: unknown) => { if (active) setReviewResult({ key, data: publicReviews(response), error: false }); })
      .catch(() => { if (active) setReviewResult({ key, data: null, error: true }); });
    return () => { active = false; };
  }, [userId, reviewPage]);

  const report = async () => {
    if (!token) { onNavigate('login'); return; }
    if (reason.trim().length < 20) { onShowToast(tr('reasonRequired')); return; }
    setReporting(true);
    try {
      const response = await trustApi.submitReport({ targetType: 'USER', targetId: userId, reason: reason.trim() });
      if (response?.code !== 1000 || !response?.result) throw new Error(tr('reportFailed'));
      setReason('');
      onShowToast(tr('reported'));
    } catch (err) { onShowToast((err as Error).message); }
    finally { setReporting(false); }
  };

  return <main className={styles.wrap}><section className={styles.card}>
    <h1 className={styles.title}>{tr('title')}</h1>
    {error ? <p role="alert" className={styles.error}>{error}</p> : null}
    {!profile && !error ? <p>{tr('loading')}</p> : null}
    {profile ? <>
      {profile.avatarUrl && !profile.avatarUrl.startsWith('data:') ? <Image className={styles.preview} src={profile.avatarUrl} alt="" width={96} height={96} unoptimized /> : null}
      <h2>{[profile.firstName, profile.lastName].filter(Boolean).join(' ') || profile.userName}</h2>
      <p>@{profile.userName}</p>
      {profile.city ? <p>{tr('city')}: {profile.city}</p> : null}
      {profile.languages ? <p>{tr('languages')}: {profile.languages}</p> : null}
      {profile.bio ? <p>{profile.bio}</p> : null}
      {profile.createdAt ? <p>{tr('joined')}: {new Date(profile.createdAt).toLocaleDateString()}</p> : null}
      <h3>{tr('reviews')}</h3>
      {reviewsError ? <p role="alert" className={styles.error}>{tr('reviewsUnavailable')}</p> : null}
      {!reviews && !reviewsError ? <p>{tr('loadingReviews')}</p> : null}
      {reviews ? <>
        <p>{tr('rating')}: {reviews.ratingAvg ?? '—'} / 5 · {reviews.ratingCount ?? 0} {tr('reviews')}</p>
        {reviews.items.length ? <ul className={styles.reviewList}>{reviews.items.map(item => <li key={item.reviewId}>
          <strong>{item.rating} / 5</strong> {item.comment ? <span>{item.comment}</span> : null}
        </li>)}</ul> : <p>{tr('noReviews')}</p>}
        {reviews.totalPages > 1 ? <div className={styles.pagination}>
          <button type="button" disabled={reviewPage === 0} onClick={() => setReviewPage(page => page - 1)}>{tr('previous')}</button>
          <span>{reviewPage + 1} / {reviews.totalPages}</span>
          <button type="button" disabled={reviewPage + 1 >= reviews.totalPages} onClick={() => setReviewPage(page => page + 1)}>{tr('next')}</button>
        </div> : null}
      </> : null}
      <label className={styles.field}><span>{tr('reportReason')}</span><textarea value={reason} maxLength={1000} onChange={event => setReason(event.target.value)} /></label>
      <button className={styles.secondaryBtn} type="button" disabled={reporting} onClick={() => void report()}>{tr('report')}</button>
    </> : null}
  </section></main>;
}
