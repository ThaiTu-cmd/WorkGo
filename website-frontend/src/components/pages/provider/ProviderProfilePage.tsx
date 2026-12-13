"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import Image from "next/image";
import { BadgeCheck, CalendarDays, MessageCircle, Edit3, Check, ShieldCheck, ShieldAlert, Clock } from "lucide-react";
import type { CatalogFilterParams, PageKey } from "../../shell/MarketplaceShell";
import { authApi, identityMediaUrl, providerApi, verificationApi, catalogApi, trustApi, toProvider, toServiceCard, useAuthToken } from "../../shell/backend";
import ServiceCard from "@/marketplace/components/common/ServiceCard/ServiceCard";
import styles from "./ProviderProfilePage.module.css";
import ProviderReputationPanel from "./ProviderReputationPanel";
import ProviderSkillsEditor from "./ProviderSkillsEditor";
import ProviderPortfolioSection from "./ProviderPortfolioSection";
import ProviderCertificationsSection from "./ProviderCertificationsSection";
import { publicReviews } from "@/marketplace/api/profileOverview";
import { reputationCap } from "@/marketplace/api/providerReputation";

export type PageProps = {
  onNavigate: (page: PageKey, params?: CatalogFilterParams) => void;
  onShowToast: (message: string) => void;
  providerId?: string;
};

type Provider = ReturnType<typeof toProvider>;
type LoadState = "loading" | "ready" | "needs-login" | "not-found" | "error";

type VerificationRecord = {
  providerVerificationId?: string;
  id?: string;
  verificationType?: string;
  documentType?: string;
  verificationStatus?: string;
  status?: string;
  submittedAt?: string;
};

// Keys of the "misc" dictionary, translated with tr() at render.
const VERIFICATION_LABEL: Record<string, string> = {
  VERIFIED: "m1690",
  PENDING: "m1691",
  REJECTED: "m1692",
  SUSPENDED: "m1693"
};

export default function ProviderProfilePage({
  onNavigate,
  onShowToast,
  providerId
}: PageProps) {
  const tr = useTranslations("misc");
  const profileTr = useTranslations('providerProfile');
  const locale = useLocale();
  const token = useAuthToken();
  const isOwnProfile = !providerId;
  const requestKey = `${token}|${providerId ?? ""}`;

  const [result, setResult] = useState<{
    key: string;
    state: LoadState;
    provider: Provider | null;
  } | null>(null);

  const state: LoadState = isOwnProfile && !token ? "needs-login" : result?.key === requestKey ? result.state : "loading";
  const provider = result?.key === requestKey ? result.provider : null;

  // KYC verification info
  const [verifications, setVerifications] = useState<VerificationRecord[]>([]);

  // Edit mode states (for own profile)
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editHeadline, setEditHeadline] = useState('');
  const [editArea, setEditArea] = useState('');
  const [editYears, setEditYears] = useState('');
  const [editLanguages, setEditLanguages] = useState('');
  const [editHours, setEditHours] = useState('');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [editAccepting, setEditAccepting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reputationResult, setReputationResult] = useState<{ providerId: string; score: number | null } | null>(null);
  const [tab, setTab] = useState<'overview' | 'portfolio' | 'services' | 'reviews'>('overview');

  useEffect(() => {
    if (isOwnProfile && !token) return undefined;
    let cancelled = false;

    const done = (next: LoadState, p: Provider | null = null) => {
      if (!cancelled) {
        setResult({
          key: requestKey,
          state: next,
          provider: p
        });
        if (p) {
          setEditName(p.name || "");
          setEditBio(p.bio || "");
          setEditHeadline(p.headline || '');
          setEditArea(p.serviceArea || '');
          setEditYears(p.yearsOfExperience == null ? '' : String(p.yearsOfExperience));
          setEditLanguages(p.languages || '');
          setEditHours(p.workingHours || '');
          setEditAccepting(p.acceptingOrders === true);
        }
      }
    };

    // No id → the signed-in provider's own profile.
    const req = providerId ? providerApi.getProvider(providerId) : providerApi.getMyProfile();
    req.then((res: { result?: unknown }) => {
      if (!res?.result) {
        done("not-found");
      } else {
        const prov = toProvider(res.result);
        done("ready", prov);
      }
    }).catch((err: { status?: number }) => {
      if (err?.status === 401) done("needs-login");
      else if (err?.status === 404 || err?.status === 400) done("not-found");
      else done("error");
    });

    // If own profile, load verifications
    if (isOwnProfile) {
      verificationApi.getMy(0, 5).then((res: unknown) => {
        if (cancelled) return;
        const apiRes = res as { result?: { data?: VerificationRecord[] } | VerificationRecord[] };
        const list = (apiRes?.result && "data" in apiRes.result ? apiRes.result.data : apiRes?.result) || [];
        setVerifications(Array.isArray(list) ? list : []);
      }).catch(() => {
        if (!cancelled) setVerifications([]);
      });
    }

    return () => {
      cancelled = true;
    };
  }, [token, providerId, requestKey, isOwnProfile]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) {
      onShowToast(profileTr('nameRequired'));
      return;
    }
    setSaving(true);
    try {
      const years = editYears.trim() ? Number(editYears) : null;
      if (years !== null && (!Number.isInteger(years) || years < 0 || years > 80)) throw new Error(profileTr('yearsInvalid'));
      let coverUrl = provider?.coverUrl || null;
      if (coverFile) {
        if (coverFile.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(coverFile.type)) throw new Error(profileTr('coverInvalid'));
        const upload = await authApi.uploadProfileMedia(coverFile, 'PROVIDER_COVER');
        coverUrl = identityMediaUrl(upload?.result?.url);
        if (!coverUrl) throw new Error(profileTr('coverUploadFailed'));
      }
      const res = await providerApi.updateMyProfile({
        businessName: editName.trim(),
        bio: editBio.trim(),
        headline: editHeadline.trim(), coverUrl,
        serviceArea: editArea.trim(), yearsOfExperience: years,
        languages: editLanguages.trim(), workingHours: editHours.trim(),
        isAcceptingOrders: editAccepting
      });
      if (!res?.result?.providerProfileId) throw new Error(profileTr('receiptMissing'));
      if (res.result) {
        const updated = toProvider(res.result);
        setResult({
          key: requestKey,
          state: "ready",
          provider: updated
        });
      }
      setIsEditing(false);
      setCoverFile(null);
      onShowToast(profileTr('profileSaved'));
    } catch (err) {
      onShowToast((err as Error)?.message || profileTr('profileSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const reportProvider = async () => {
    if (!token) { onNavigate('login'); return; }
    if (!provider?.userId || reportReason.trim().length < 20) { onShowToast(profileTr('reportReasonRequired')); return; }
    setReporting(true);
    try {
      const response = await trustApi.submitReport({ targetType: 'USER', targetId: provider.userId, reason: reportReason.trim() });
      if (response?.code !== 1000 || !response?.result) throw new Error(profileTr('reportFailed'));
      setReportOpen(false);
      setReportReason('');
      onShowToast(profileTr('reported'));
    } catch (err) { onShowToast((err as Error).message); }
    finally { setReporting(false); }
  };

  const toggleAccepting = async () => {
    if (!provider || saving || typeof provider.acceptingOrders !== 'boolean') return;
    setSaving(true);
    try {
      const response = await providerApi.updateMyProfile({ isAcceptingOrders: !provider.acceptingOrders });
      if (!response?.result?.providerProfileId) throw new Error(profileTr('updateFailed'));
      const updated = toProvider(response.result);
      setResult({ key: requestKey, state: 'ready', provider: updated });
      setEditAccepting(updated.acceptingOrders === true);
    } catch (err) { onShowToast((err as Error).message); }
    finally { setSaving(false); }
  };

  const [servicePage, setServicePage] = useState(0);
  const [serviceResult, setServiceResult] = useState<{ key: string; items: Array<ReturnType<typeof toServiceCard>>; totalPages: number; error: boolean } | null>(null);
  const serviceKey = `${provider?.providerId}|${servicePage}`;
  const providerServices = serviceResult?.key === serviceKey ? serviceResult.items : null;
  const serviceTotalPages = serviceResult?.key === serviceKey ? serviceResult.totalPages : 0;
  const serviceError = serviceResult?.key === serviceKey && serviceResult.error;
  const [reviewPage, setReviewPage] = useState(0);
  const [reviewResult, setReviewResult] = useState<{ key: string; items: Array<{ reviewId: string; orderId: string; rating: number; comment: string; reviewerId: string; reviewerName: string }>;
    totalPages: number; error: boolean } | null>(null);
  const reviewKey = `${provider?.providerId}|${reviewPage}`;
  const providerReviews = reviewResult?.key === reviewKey ? reviewResult.items : null;
  const reviewTotalPages = reviewResult?.key === reviewKey ? reviewResult.totalPages : 0;
  const reviewError = reviewResult?.key === reviewKey && reviewResult.error;

  useEffect(() => {
    const pid = provider?.providerId;
    if (!pid) return undefined;
    let cancelled = false;
    catalogApi
      .listServices({ providerId: pid, page: servicePage, size: 12 })
      .then((res: unknown) => {
        if (cancelled) return;
        const page = (res as { result?: { data?: unknown[]; totalPages?: number } })?.result;
        const data = page?.data;
        const list = Array.isArray(data) ? data : [];
        const filtered = list
          .filter((s: unknown) => String((s as { providerId?: string })?.providerId ?? "") === String(pid))
          .map((s: unknown) => toServiceCard(s as Parameters<typeof toServiceCard>[0], { provider: {
            providerProfileId: provider.providerId, businessName: provider.name, avatarUrl: provider.avatarUrl,
            verificationStatus: provider.verificationStatus,
          } }))
          .filter(service => service.serviceId);
        setServiceResult({ key: `${pid}|${servicePage}`, items: filtered, totalPages: page?.totalPages ?? 0, error: false });
      })
      .catch(() => {
        if (!cancelled) setServiceResult({ key: `${pid}|${servicePage}`, items: [], totalPages: 0, error: true });
      });

    trustApi.getReputation(pid).then((res: { result?: { score?: number } }) => {
      if (!cancelled) setReputationResult({ providerId: pid, score: res.result?.score ?? null });
    }).catch(() => {
      if (!cancelled) setReputationResult({ providerId: pid, score: null });
    });

    return () => {
      cancelled = true;
    };
  }, [provider?.providerId, provider?.avatarUrl, provider?.name, provider?.verificationStatus, servicePage, token]);

  useEffect(() => {
    const pid = provider?.providerId;
    if (!pid) return;
    let active = true;
    const key = `${pid}|${reviewPage}`;
    trustApi.getProviderReviews(pid, { page: reviewPage, size: 10 }).then(async (response: unknown) => {
      const parsed = publicReviews(response);
      const raw = parsed.items as Array<{ reviewId: string; orderId: string; reviewerId: string; rating: number; comment?: string }>;
      const ids = [...new Set(raw.map(item => item.reviewerId).filter(Boolean))];
      const names = new Map<string, string>();
      await Promise.all(ids.map(async id => {
        try {
          const person = (await authApi.getPublicUserProfile(id))?.result as { firstName?: string; lastName?: string; userName?: string } | undefined;
          const name = [person?.firstName, person?.lastName].filter(Boolean).join(' ') || person?.userName;
          if (name) names.set(id, name);
        } catch { /* A review remains visible when its author profile is unavailable. */ }
      }));
      if (!active) return;
      setReviewResult({ key, totalPages: parsed.totalPages, error: false,
        items: raw.map(item => ({ reviewId: item.reviewId, orderId: item.orderId, reviewerId: item.reviewerId,
          reviewerName: names.get(item.reviewerId) || '',
          rating: Math.min(5, Math.max(1, Number(item.rating) || 1)), comment: item.comment || '' })) });
    }).catch(() => { if (active) setReviewResult({ key, items: [], totalPages: 0, error: true }); });
    return () => { active = false; };
  }, [provider?.providerId, reviewPage]);

  const hasPendingKyc = provider?.verificationStatus === 'PENDING' || verifications.some(
    v => (v.verificationStatus || v.status) === "PENDING"
  );
  const isKycVerified = provider?.verificationStatus === "VERIFIED" || verifications.some(
    v => (v.verificationStatus || v.status) === "VERIFIED"
  );
  const publicScore = reputationResult && reputationResult.providerId === provider?.providerId ? reputationResult.score : null;
  const isNewProvider = provider?.completedOrderCount != null && provider.completedOrderCount < 3;
  const concurrentOrderCap = reputationCap(publicScore, isNewProvider);

  if (state !== "ready" || !provider) {
    return (
      <main className={styles.wrap}>
        <section className={styles.hero}>
          {state === "loading" ? <p className={styles.bio}>{tr("m1378")}</p> : null}
          {state === "needs-login" ? (
            <>
              <p className={styles.bio}>{tr("m1379")}</p>
              <div className={styles.actions}>
                <button type="button" className={styles.primary} onClick={() => onNavigate("login")}>
                  {tr("m32")}
                </button>
              </div>
            </>
          ) : null}
          {state === "not-found" ? (
            <p className={styles.bio}>
              {providerId ? tr("m1372") : tr("m1373")}
            </p>
          ) : null}
          {state === "error" ? <p className={styles.bio} role="alert">{tr("m1381")}</p> : null}
        </section>
      </main>
    );
  }

  return (
    <main className={styles.wrap}>
      <section className={styles.hero} aria-label={tr("m1374", { p0: provider.name })}>
        {provider.coverUrl && !provider.coverUrl.startsWith('data:') ? <Image className={styles.cover} src={provider.coverUrl} alt="" width={1200} height={260} unoptimized /> : null}
        <div className={styles.idRow}>
          <span className={styles.avatar} aria-hidden="true">
            {provider.avatarUrl && !provider.avatarUrl.startsWith('data:') ? <Image src={provider.avatarUrl} alt="" width={64} height={64} unoptimized /> : provider.name.charAt(0)}
          </span>
          <div className={styles.idText}>
            <h1 className={styles.name}>{provider.name}</h1>
            {provider.headline ? <p className={styles.meta}>{provider.headline}</p> : null}
            <p className={styles.meta}>
              <BadgeCheck size={16} className={styles.star} aria-hidden="true" />
              <span>
                {tr(VERIFICATION_LABEL[provider.verificationStatus ?? ""] ?? "m1375")}
                {provider.providerType ? ` • ${provider.providerType}` : ""}
              </span>
            </p>

            {/* KYC status tag */}
            {(
              <div style={{ marginTop: "6px" }}>
                {isKycVerified ? (
                  <span className={`${styles.kycTag} ${styles.kycVerified}`}>
                    <ShieldCheck size={14} /> {profileTr('kycVerified')}
                  </span>
                ) : hasPendingKyc ? (
                  <span className={`${styles.kycTag} ${styles.kycPending}`}>
                    <Clock size={14} /> {profileTr('kycPending')}
                  </span>
                ) : (
                  <span className={`${styles.kycTag} ${styles.kycMissing}`}>
                    <ShieldAlert size={14} /> {profileTr('kycMissing')}
                  </span>
                )}
              </div>
            )}

            {provider.joinedAt ? (
              <p className={styles.meta}>
                <CalendarDays size={16} aria-hidden="true" />
                <span>{profileTr('joinedAt', { p0: new Date(provider.joinedAt).toLocaleDateString(locale) })}</span>
              </p>
            ) : null}
            <div className={styles.kpis}>
              <span>{profileTr('rating')}: {provider.ratingCount ? `${provider.ratingAvg} / 5 (${provider.ratingCount})` : '—'}</span>
              <span>{profileTr('completedOrders')}: {provider.completedOrderCount ?? '—'}</span>
              <span>{profileTr('reputation')}: {publicScore ?? '—'} / 100</span>
              {isNewProvider ? <span>{profileTr('newProviderBadge')}</span> : null}
              {concurrentOrderCap != null ? <span>{profileTr('orderCap', { p0: concurrentOrderCap })}</span> : null}
              {provider.yearsOfExperience != null ? <span>{profileTr('experience')}: {provider.yearsOfExperience}</span> : null}
              {provider.serviceArea ? <span>{profileTr('area')}: {provider.serviceArea}</span> : null}
            </div>
          </div>
        </div>

        {provider.bio ? <p className={styles.bio}>{provider.bio}</p> : null}
        <p className={styles.meta}>{provider.acceptingOrders ? profileTr('acceptingJobs') : profileTr('notAcceptingJobs')}</p>
        {provider.financiallyRestricted ? <p className={styles.bio} role="status">{profileTr('financiallyRestricted')}</p> : null}

        {/* Action buttons */}
        <div className={styles.actions}>
          {!isOwnProfile ? (<>
            <button type="button" className={styles.primary} onClick={() => {
              if (!token) { onNavigate('login'); return; }
              onNavigate("messages", { chat: { participantId: provider.userId ?? undefined, providerId: provider.providerId ?? undefined, participantName: provider.name, participantRole: 'PROVIDER' } });
            }}>
              <MessageCircle size={18} aria-hidden="true" />
              {tr("m875")}
            </button>
            <button type="button" className={styles.secondary} onClick={() => token ? setReportOpen(value => !value) : onNavigate('login')}>{profileTr('report')}</button>
          </>) : (
            <>
              {typeof provider.acceptingOrders === 'boolean' ? <button type="button" className={styles.secondary} disabled={saving} onClick={() => void toggleAccepting()}>{profileTr(provider.acceptingOrders ? 'pauseAccepting' : 'resumeAccepting')}</button> : null}
              <button
                type="button"
                className={styles.secondary}
                onClick={() => setIsEditing(!isEditing)}
              >
                <Edit3 size={16} />
                {profileTr(isEditing ? 'cancelEdit' : 'editProfile')}
              </button>

              {!isKycVerified && (
                <button
                  type="button"
                  className={styles.primary}
                  onClick={() => onNavigate("provider-onboarding")}
                >
                  <ShieldCheck size={16} />
                  {profileTr('verifyKyc')}
                </button>
              )}

              <button
                type="button"
                className={styles.secondary}
                onClick={() => onNavigate("my-services")}
              >
                {profileTr('manageServices')}
              </button>
            </>
          )}
        </div>
        {!isOwnProfile && reportOpen ? <div className={styles.editCard}>
          <label className={styles.editField}><span>{profileTr('reportReason')}</span><textarea value={reportReason} onChange={event => setReportReason(event.target.value)} maxLength={1000} /></label>
          <button className={styles.primary} type="button" disabled={reporting} onClick={() => void reportProvider()}>{profileTr('submitReport')}</button>
        </div> : null}

        {/* Edit profile form for own profile */}
        {isOwnProfile && isEditing && (
          <form onSubmit={handleSaveProfile} className={styles.editCard}>
            <h2 style={{ fontSize: "1rem", fontWeight: 700, color: "var(--wg-text)" }}>
              {profileTr('editProvider')}
            </h2>

            <label className={styles.editField}>
              <span>{profileTr('businessNameRequired')}</span>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
            </label>

            <label className={styles.editField}>
              <span>{profileTr('bioRequired')}</span>
              <textarea
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                rows={4}
                required
              />
            </label>
            <label className={styles.editField}><span>{profileTr('cover')}</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setCoverFile(event.target.files?.[0] ?? null)} /></label>
            <label className={styles.editField}><span>{profileTr('headline')}</span><input value={editHeadline} maxLength={160} onChange={event => setEditHeadline(event.target.value)} /></label>
            <label className={styles.editField}><span>{profileTr('area')}</span><input value={editArea} maxLength={255} onChange={event => setEditArea(event.target.value)} /></label>
            <label className={styles.editField}><span>{profileTr('experience')}</span><input type="number" min={0} max={80} value={editYears} onChange={event => setEditYears(event.target.value)} /></label>
            <label className={styles.editField}><span>{profileTr('languages')}</span><input value={editLanguages} maxLength={255} onChange={event => setEditLanguages(event.target.value)} /></label>
            <label className={styles.editField}><span>{profileTr('workingHours')}</span><input value={editHours} maxLength={255} onChange={event => setEditHours(event.target.value)} /></label>

            <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.9rem", color: "var(--wg-text)", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={editAccepting}
                onChange={(e) => setEditAccepting(e.target.checked)}
                style={{ width: "18px", height: "18px" }}
              />
              <span>{profileTr('acceptingNewOrders')}</span>
            </label>

            <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
              <button type="submit" className={styles.primary} disabled={saving}>
                <Check size={16} />
                {profileTr(saving ? 'saving' : 'saveChanges')}
              </button>
              <button type="button" className={styles.secondary} onClick={() => setIsEditing(false)}>
                {profileTr('cancel')}
              </button>
            </div>
          </form>
        )}
      <div className={styles.tabs} role="tablist" aria-label={profileTr('tabs')}>
        {(['overview', 'portfolio', 'services', 'reviews'] as const).map(value => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}>{profileTr(`${value}Tab`)}</button>)}
      </div>
      {tab === 'overview' ? <div role="tabpanel">
        {provider.serviceArea ? <p>{profileTr('area')}: {provider.serviceArea}</p> : null}
        {provider.workingHours ? <p>{profileTr('workingHours')}: {provider.workingHours}</p> : null}
        {provider.languages ? <p>{profileTr('languages')}: {provider.languages}</p> : null}
        <ProviderSkillsEditor key={`${provider.providerId}:${isOwnProfile}`} providerId={provider.providerId} owner={isOwnProfile} onShowToast={onShowToast} />
        <ProviderCertificationsSection key={provider.providerId} certificationsJson={provider.certificationsJson} owner={isOwnProfile}
          onSaved={raw => setResult({ key: requestKey, state: 'ready', provider: toProvider(raw) })} onShowToast={onShowToast} />
        {isOwnProfile ? <section className={styles.panel} aria-label={profileTr('kycRecords')}>
          <h2 className={styles.sectionTitle}>{profileTr('kycRecords')}</h2>
          {verifications.length ? <ul>{verifications.map(record => <li key={record.providerVerificationId || record.id}>
            {record.verificationType || record.documentType || profileTr('kycRecord')} · {record.verificationStatus || record.status || '—'}
            {record.submittedAt ? ` · ${new Date(record.submittedAt).toLocaleDateString()}` : ''}
          </li>)}</ul> : <p>{profileTr('noKycRecords')}</p>}
          <button type="button" className={styles.secondary} onClick={() => onNavigate('provider-onboarding')}>{profileTr('manageKyc')}</button>
        </section> : null}
        {isOwnProfile && <ProviderReputationPanel providerId={provider.providerId}
          score={reputationResult && reputationResult.providerId === provider.providerId ? reputationResult.score : null}
          completedOrderCount={provider.completedOrderCount} financiallyRestricted={provider.financiallyRestricted} onShowToast={onShowToast} />}
      </div> : null}
      {tab === 'portfolio' ? <div role="tabpanel"><ProviderPortfolioSection key={`${provider.providerId}:${isOwnProfile}`} providerId={provider.providerId} owner={isOwnProfile} onShowToast={onShowToast} /></div> : null}
      {tab === 'services' ? <div role="tabpanel"><h2 className={styles.sectionTitle}>{profileTr('servicesTitle')}</h2>
        {serviceError ? <p role="alert">{profileTr('servicesLoadFailed')}</p> : null}
        {!providerServices && !serviceError ? <p>{profileTr('loading')}</p> : null}
        {providerServices && !serviceError ? providerServices.length === 0 ? <p className={styles.bio}>{profileTr('noServices')}</p> : <div className={styles.grid}>{providerServices.map(service =>
          <ServiceCard key={service.serviceId} service={service} onSelectService={() => onNavigate('detail', { serviceId: service.serviceId })} />)}</div> : null}
        {serviceTotalPages > 1 ? <div className={styles.actions}>
          <button type="button" className={styles.secondary} disabled={servicePage === 0} onClick={() => setServicePage(value => value - 1)}>{profileTr('previous')}</button>
          <span>{servicePage + 1} / {serviceTotalPages}</span>
          <button type="button" className={styles.secondary} disabled={servicePage + 1 >= serviceTotalPages} onClick={() => setServicePage(value => value + 1)}>{profileTr('next')}</button>
        </div> : null}
      </div> : null}
      {tab === 'reviews' ? <div role="tabpanel"><h2 className={styles.sectionTitle}>{profileTr('reviewsTitle')}</h2>
        {reviewError ? <p role="alert">{profileTr('reviewsLoadFailed')}</p> : null}
        {!providerReviews && !reviewError ? <p>{profileTr('loading')}</p> : null}
        {providerReviews && !reviewError ? providerReviews.length === 0 ? <p className={styles.bio}>{profileTr('noReviews')}</p> : <>
          <p>{profileTr('pageDistribution')}: {[5, 4, 3, 2, 1].map(stars => `${stars}★ ${providerReviews.filter(review => review.rating === stars).length}`).join(' · ')}</p>
          <ul className={styles.grid}>{providerReviews.map(review => <li key={review.reviewId} className={styles.service}>
            <strong>{'★'.repeat(review.rating)} </strong>
            {review.reviewerId ? <button type="button" className={styles.serviceLink} onClick={() => onNavigate('client-profile', { userId: review.reviewerId })}>{review.reviewerName || profileTr('reviewerUnknown')}</button> : profileTr('reviewerUnknown')}
            {review.comment ? <p>{review.comment}</p> : null}
          </li>)}</ul>
        </> : null}
        {reviewTotalPages > 1 ? <div className={styles.actions}>
          <button type="button" className={styles.secondary} disabled={reviewPage === 0} onClick={() => setReviewPage(value => value - 1)}>{profileTr('previous')}</button>
          <span>{reviewPage + 1} / {reviewTotalPages}</span>
          <button type="button" className={styles.secondary} disabled={reviewPage + 1 >= reviewTotalPages} onClick={() => setReviewPage(value => value + 1)}>{profileTr('next')}</button>
        </div> : null}
      </div> : null}

      </section>
    </main>
  );
}
