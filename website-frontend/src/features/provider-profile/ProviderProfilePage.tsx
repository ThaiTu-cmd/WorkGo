"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { BadgeCheck, CalendarDays, ChevronLeft, ChevronRight, ExternalLink, MapPin, MessageCircle, Pencil, Star, Store, UserX } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import RequireAuth from "@/components/layout/RequireAuth";
import { handOffChat, useSiteNav } from "@/components/layout/SiteNav";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDate } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { ServiceCard, ServiceCardSkeleton, ServiceGrid } from "@/features/catalog/ServiceCard";
import { useServiceList } from "@/features/catalog/queries";
import ProviderSkillsEditor from "@/components/pages/provider/ProviderSkillsEditor";
import ProviderPortfolioSection from "@/components/pages/provider/ProviderPortfolioSection";
import ProviderCertificationsSection from "@/components/pages/provider/ProviderCertificationsSection";
import ProviderReputationPanel from "@/components/pages/provider/ProviderReputationPanel";
import {
  isMissing,
  useProviderPortfolio,
  useProviderProfile,
  useProviderReviews,
  useProviderSkills,
  useReportProvider,
  useReputation,
  useUpdateProfile,
  type ProviderProfile,
} from "./api";
import styles from "./ProviderProfilePage.module.css";

const TABS = ["about", "portfolio", "services", "reviews"] as const;
type Tab = (typeof TABS)[number];
const REPORT_MIN = 20;

/** /providers/[id] (cong khai) va /provider/profile (ho so cua minh): `providerId` trong = ho so cua toi. */
export default function ProviderProfilePage({ providerId }: { providerId?: string }) {
  return providerId ? <ProfileView providerId={providerId} /> : (
    <RequireAuth>
      <ProfileView providerId={null} />
    </RequireAuth>
  );
}

function ProfileView({ providerId }: { providerId: string | null }) {
  const t = useTranslations("providerPage");
  const locale = useLocale();
  const session = useSession();
  const profile = useProviderProfile(providerId, session.ready);

  if (profile.isPending) return <div className={clsx("wg-container", styles.page)}><Skeleton height={320} /></div>;
  if (profile.isError) {
    return (
      <div className={clsx("wg-container", styles.page)}>
        {isMissing(profile.error) ? (
          providerId ? (
            <EmptyState icon={<UserX size={28} strokeWidth={1.75} />} title={t("notFoundTitle")} description={t("notFoundText")}
              action={<Button asChild><Link href={localizedPagePath(locale, "catalog")}>{t("browse")}</Link></Button>} />
          ) : (
            <EmptyState icon={<Store size={28} strokeWidth={1.75} />} title={t("noProfileTitle")} description={t("noProfileText")}
              action={<Button asChild><Link href={localizedPagePath(locale, "provider-onboarding")}>{t("becomeSeller")}</Link></Button>} />
          )
        ) : (
          <ApiErrorState error={profile.error} onRetry={() => profile.refetch()} retrying={profile.isFetching} />
        )}
      </div>
    );
  }
  return <ProfileContent provider={profile.data} isOwn={!providerId} />;
}

function ProfileContent({ provider, isOwn }: { provider: ProviderProfile; isOwn: boolean }) {
  const t = useTranslations("providerPage");
  const locale = useLocale();
  const toast = useToast();
  const session = useSession();
  const { navigate, openAuth } = useSiteNav();
  const update = useUpdateProfile();
  const reputation = useReputation(provider.providerId ?? undefined);
  const [tab, setTab] = useState<Tab>("about");
  const [editing, setEditing] = useState(false);
  const [reporting, setReporting] = useState(false);

  const pid = provider.providerId ?? undefined;
  const info = (message: string) => toast.show({ tone: "info", message });

  const contact = () => {
    if (!session.signedIn) return openAuth("login");
    handOffChat({ participantId: provider.userId ?? undefined, providerId: pid, participantName: provider.name, participantRole: "PROVIDER" });
    navigate("messages");
  };

  const toggleAccepting = () =>
    update.mutate({ isAcceptingOrders: !provider.acceptingOrders }, {
      onSuccess: () => toast.show({ tone: "success", message: t(provider.acceptingOrders ? "paused" : "resumed") }),
      onError: (e) => toast.show({ tone: "danger", message: (e as Error).message }),
    });

  const hasCover = !!provider.coverUrl && !provider.coverUrl.startsWith("data:");
  const hasAvatar = !!provider.avatarUrl && !provider.avatarUrl.startsWith("data:");
  const score = reputation.data;

  return (
    <div className={clsx("wg-container", styles.page)}>
      <Card padding="none" as="section" className={styles.hero} aria-label={t("heroLabel", { p0: provider.name })}>
        <div className={styles.cover}>
          {/* eslint-disable-next-line @next/next/no-img-element -- anh bia tu identity-service */}
          {hasCover && <img src={provider.coverUrl as string} alt="" />}
        </div>
        <div className={styles.heroBody}>
          <span className={styles.avatar}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {hasAvatar ? <img src={provider.avatarUrl as string} alt="" /> : provider.name.charAt(0).toUpperCase()}
          </span>
          <div className={styles.heroMain}>
            <div className={styles.nameRow}>
              <h1 className={styles.name}>{provider.name}</h1>
              {provider.isVerified && <Badge tone="success" icon={<BadgeCheck size={14} />}>{t("verified")}</Badge>}
              {provider.providerType && <Badge tone="neutral">{t(provider.providerType === "COMPANY" ? "company" : "individual")}</Badge>}
            </div>
            {provider.headline && <p className={styles.headline}>{provider.headline}</p>}
            <ul className={styles.stats}>
              <li><Star size={15} aria-hidden="true" /><strong>{provider.ratingCount ? provider.ratingAvg : "—"}</strong>{provider.ratingCount ? <span>({provider.ratingCount})</span> : <span>{t("noRatings")}</span>}</li>
              <li><strong>{provider.completedOrderCount ?? "—"}</strong><span>{t("completedOrders")}</span></li>
              <li><strong>{score ?? "—"}</strong><span>{t("reputation")}</span></li>
              {provider.joinedAt && <li><CalendarDays size={15} aria-hidden="true" /><span>{t("joined", { p0: formatDate(provider.joinedAt, locale) })}</span></li>}
              {provider.serviceArea && <li><MapPin size={15} aria-hidden="true" /><span>{provider.serviceArea}</span></li>}
            </ul>
            <p className={clsx(styles.accepting, provider.acceptingOrders === false && styles.notAccepting)}>
              {provider.acceptingOrders === false ? t("notAccepting") : t("accepting")}
            </p>
          </div>
          <div className={styles.heroActions}>
            {isOwn ? (
              <>
                <Button onClick={() => setEditing(true)}><Pencil size={16} aria-hidden="true" />{t("editProfile")}</Button>
                {typeof provider.acceptingOrders === "boolean" && (
                  <Button variant="secondary" loading={update.isPending} onClick={toggleAccepting}>{t(provider.acceptingOrders ? "pauseOrders" : "resumeOrders")}</Button>
                )}
                <Button variant="ghost" asChild><Link href={localizedPagePath(locale, "my-services")}>{t("manageServices")}</Link></Button>
                {provider.verificationStatus !== "VERIFIED" && (
                  <Button variant="ghost" asChild><Link href={localizedPagePath(locale, "provider-onboarding")}>{t("verifyId")}</Link></Button>
                )}
              </>
            ) : (
              <>
                <Button onClick={contact}><MessageCircle size={16} aria-hidden="true" />{t("contact")}</Button>
                <Button variant="ghost" onClick={() => (session.signedIn ? setReporting(true) : openAuth("login"))}>{t("report")}</Button>
              </>
            )}
          </div>
        </div>
        {provider.financiallyRestricted && isOwn && <p className={styles.restricted} role="status">{t("restricted")}</p>}
      </Card>

      <Tabs ariaLabel={t("tabs")} value={tab} onValueChange={(v) => setTab(v as Tab)} items={TABS.map((k) => ({ value: k, label: t(`tab.${k}`) }))} />

      {tab === "about" && <AboutTab provider={provider} isOwn={isOwn} onInfo={info} />}
      {tab === "portfolio" && (
        isOwn && pid ? <Card><ProviderPortfolioSection key={pid} providerId={pid} owner onShowToast={info} /></Card> : <PortfolioTab providerId={pid} />
      )}
      {tab === "services" && <ServicesTab providerId={pid} isOwn={isOwn} />}
      {tab === "reviews" && <ReviewsTab providerId={pid} />}

      {isOwn && editing && <EditModal provider={provider} onClose={() => setEditing(false)} />}
      {reporting && <ReportModal userId={provider.userId} onClose={() => setReporting(false)} />}
    </div>
  );
}

// ===== Gioi thieu =====

function AboutTab({ provider, isOwn, onInfo }: { provider: ProviderProfile; isOwn: boolean; onInfo: (m: string) => void }) {
  const t = useTranslations("providerPage");
  const pt = useTranslations("providerProfile");
  const queryClient = useQueryClient();
  const skills = useProviderSkills(provider.providerId ?? undefined);
  const pid = provider.providerId as string;
  const reputation = useReputation(pid);

  const details = [
    [t("experience"), provider.yearsOfExperience != null ? t("years", { count: provider.yearsOfExperience }) : null],
    [t("area"), provider.serviceArea],
    [t("languages"), provider.languages],
    [t("hours"), provider.workingHours],
  ].filter(([, v]) => v) as [string, string][];

  return (
    <div className={styles.cols}>
      <div className={styles.colMain}>
        <Card as="section">
          <h2 className={styles.h2}>{t("about")}</h2>
          {provider.bio ? <p className={styles.bio}>{provider.bio}</p> : <p className={styles.muted}>{t("noBio")}</p>}
        </Card>
        <Card as="section">
          {isOwn ? (
            <ProviderSkillsEditor key={pid} providerId={pid} owner onShowToast={onInfo} />
          ) : (
            <>
              <h2 className={styles.h2}>{t("skills")}</h2>
              {skills.isPending ? <Skeleton height={32} /> : skills.isError ? <p className={styles.muted}>{t("loadFailed")}</p> : skills.data.length === 0 ? <p className={styles.muted}>{t("noSkills")}</p> : (
                <ul className={styles.chips}>{skills.data.map((s) => <li key={s.skillId}><Badge tone="neutral">{s.name}{s.level ? ` · ${pt(`level_${s.level}`)}` : ""}</Badge></li>)}</ul>
              )}
            </>
          )}
        </Card>
        <Card as="section">
          {isOwn ? (
            <ProviderCertificationsSection key={pid} certificationsJson={provider.certificationsJson} owner onSaved={() => void queryClient.invalidateQueries({ queryKey: ["provider", "profile"] })} onShowToast={onInfo} />
          ) : (
            <>
              <h2 className={styles.h2}>{t("certifications")}</h2>
              {provider.certifications.length ? <ul className={styles.list}>{provider.certifications.map((c, i) => <li key={`${c}-${i}`}>{c}</li>)}</ul> : <p className={styles.muted}>{t("noCertifications")}</p>}
            </>
          )}
        </Card>
        {isOwn && (
          <ProviderReputationPanel providerId={pid} score={reputation.data ?? null} completedOrderCount={provider.completedOrderCount} financiallyRestricted={provider.financiallyRestricted} onShowToast={onInfo} />
        )}
      </div>
      <aside className={styles.colSide}>
        <Card as="section">
          <h2 className={styles.h2}>{t("details")}</h2>
          {details.length ? (
            <dl className={styles.dl}>{details.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          ) : <p className={styles.muted}>{t("noDetails")}</p>}
        </Card>
      </aside>
    </div>
  );
}

// ===== Portfolio (xem) =====

function PortfolioTab({ providerId }: { providerId?: string }) {
  const t = useTranslations("providerPage");
  const portfolio = useProviderPortfolio(providerId, true);
  if (portfolio.isPending) return <Skeleton height={200} />;
  if (portfolio.isError) return <ApiErrorState error={portfolio.error} onRetry={() => portfolio.refetch()} retrying={portfolio.isFetching} />;
  if (portfolio.data.length === 0) return <EmptyState title={t("noPortfolio")} />;
  return (
    <ul className={styles.portfolio}>
      {portfolio.data.map((item) => (
        <li key={item.portfolioItemId}>
          <Card padding="none" className={styles.pCard}>
            <div className={styles.pMedia}>
              {/* eslint-disable-next-line @next/next/no-img-element -- anh tu identity-service */}
              {(item.coverUrl || item.mediaUrls[0]) ? <img src={(item.coverUrl || item.mediaUrls[0]) as string} alt="" loading="lazy" /> : null}
            </div>
            <div className={styles.pBody}>
              <h3 className={styles.pTitle}>{item.title}</h3>
              {item.description && <p className={styles.pText}>{item.description}</p>}
              {item.completedDate && <span className={styles.muted}>{item.completedDate}</span>}
              {item.projectUrl && /^https?:\/\//i.test(item.projectUrl) && (
                <a href={item.projectUrl} target="_blank" rel="noopener noreferrer" className={styles.link}>{t("viewProject")}<ExternalLink size={13} aria-hidden="true" /></a>
              )}
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}

// ===== Dich vu =====

function ServicesTab({ providerId, isOwn }: { providerId?: string; isOwn: boolean }) {
  const t = useTranslations("providerPage");
  const locale = useLocale();
  const [page, setPage] = useState(0);
  const list = useServiceList({ providerId, page, size: 12 }, { enabled: !!providerId });

  if (list.isPending) return <ServiceGrid busy>{Array.from({ length: 4 }, (_, i) => <ServiceCardSkeleton key={i} />)}</ServiceGrid>;
  if (list.isError) return <ApiErrorState error={list.error} onRetry={() => list.refetch()} retrying={list.isFetching} />;
  if (list.data.services.length === 0) {
    return (
      <EmptyState icon={<Store size={28} strokeWidth={1.75} />} title={t("noServices")}
        action={isOwn ? <Button asChild><Link href={localizedPagePath(locale, "service-form")}>{t("createService")}</Link></Button> : undefined} />
    );
  }
  return (
    <>
      <ServiceGrid busy={list.isFetching}>{list.data.services.map((s) => <ServiceCard key={s.serviceId} service={s} />)}</ServiceGrid>
      {list.data.totalPages > 1 && (
        <nav className={styles.pager} aria-label={t("pagination")}>
          <Button variant="secondary" size="sm" leftIcon={<ChevronLeft size={16} />} disabled={page === 0} onClick={() => setPage(page - 1)}>{t("previous")}</Button>
          <span className={styles.muted}>{t("pageOf", { p0: page + 1, p1: list.data.totalPages })}</span>
          <Button variant="secondary" size="sm" rightIcon={<ChevronRight size={16} />} disabled={page + 1 >= list.data.totalPages} onClick={() => setPage(page + 1)}>{t("next")}</Button>
        </nav>
      )}
    </>
  );
}

// ===== Danh gia =====

function ReviewsTab({ providerId }: { providerId?: string }) {
  const t = useTranslations("providerPage");
  const [page, setPage] = useState(0);
  const reviews = useProviderReviews(providerId, page, true);

  if (reviews.isPending) return <Skeleton height={200} />;
  if (reviews.isError) return <ApiErrorState error={reviews.error} onRetry={() => reviews.refetch()} retrying={reviews.isFetching} />;
  const { items, totalPages } = reviews.data;
  if (items.length === 0) return <EmptyState icon={<Star size={28} strokeWidth={1.75} />} title={t("noReviews")} />;
  return (
    <>
      <ul className={styles.reviews}>
        {items.map((r) => (
          <li key={r.reviewId}>
            <Card>
              <div className={styles.rHead}>
                <span className={styles.stars} aria-label={t("starsLabel", { p0: r.rating })}>{"★".repeat(r.rating)}<span>{"★".repeat(5 - r.rating)}</span></span>
                <strong>{r.reviewerName || t("buyer")}</strong>
              </div>
              {r.comment && <p className={styles.bio}>{r.comment}</p>}
            </Card>
          </li>
        ))}
      </ul>
      {totalPages > 1 && (
        <nav className={styles.pager} aria-label={t("pagination")}>
          <Button variant="secondary" size="sm" leftIcon={<ChevronLeft size={16} />} disabled={page === 0} onClick={() => setPage(page - 1)}>{t("previous")}</Button>
          <span className={styles.muted}>{t("pageOf", { p0: page + 1, p1: totalPages })}</span>
          <Button variant="secondary" size="sm" rightIcon={<ChevronRight size={16} />} disabled={page + 1 >= totalPages} onClick={() => setPage(page + 1)}>{t("next")}</Button>
        </nav>
      )}
    </>
  );
}

// ===== Hop thoai =====

function EditModal({ provider, onClose }: { provider: ProviderProfile; onClose: () => void }) {
  const t = useTranslations("providerPage");
  const pt = useTranslations("providerProfile");
  const toast = useToast();
  const update = useUpdateProfile();
  const [name, setName] = useState(provider.name);
  const [bio, setBio] = useState(provider.bio);
  const [headline, setHeadline] = useState(provider.headline ?? "");
  const [area, setArea] = useState(provider.serviceArea ?? "");
  const [years, setYears] = useState(provider.yearsOfExperience == null ? "" : String(provider.yearsOfExperience));
  const [languages, setLanguages] = useState(provider.languages ?? "");
  const [hours, setHours] = useState(provider.workingHours ?? "");
  const [accepting, setAccepting] = useState(provider.acceptingOrders !== false);
  const [cover, setCover] = useState<File | null>(null);
  const [errors, setErrors] = useState<{ name?: string; years?: string; cover?: string }>({});

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = pt("nameRequired");
    const y = years.trim() ? Number(years) : null;
    if (y !== null && (!Number.isInteger(y) || y < 0 || y > 80)) next.years = pt("yearsInvalid");
    if (cover && (cover.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(cover.type))) next.cover = pt("coverInvalid");
    setErrors(next);
    if (Object.keys(next).length) return;
    update.mutate(
      { businessName: name.trim(), bio: bio.trim(), headline: headline.trim(), serviceArea: area.trim(), yearsOfExperience: y, languages: languages.trim(), workingHours: hours.trim(), isAcceptingOrders: accepting, cover },
      { onSuccess: () => { onClose(); toast.show({ tone: "success", message: pt("profileSaved") }); } },
    );
  };

  return (
    <Modal open onOpenChange={(v) => !v && !update.isPending && onClose()} title={t("editProfile")} dismissible={!update.isPending} size="lg">
      <form className={styles.form} onSubmit={submit} noValidate>
        <Input label={t("fName")} value={name} onChange={(e) => setName(e.target.value)} error={errors.name} required />
        <Input label={t("fHeadline")} value={headline} maxLength={160} onChange={(e) => setHeadline(e.target.value)} />
        <Textarea label={t("about")} rows={4} value={bio} onChange={(e) => setBio(e.target.value)} />
        <div className={styles.formRow}>
          <Input label={t("area")} value={area} maxLength={255} onChange={(e) => setArea(e.target.value)} />
          <Input label={t("experience")} type="number" min={0} max={80} value={years} onChange={(e) => setYears(e.target.value)} error={errors.years} />
        </div>
        <div className={styles.formRow}>
          <Input label={t("languages")} value={languages} maxLength={255} onChange={(e) => setLanguages(e.target.value)} />
          <Input label={t("hours")} value={hours} maxLength={255} onChange={(e) => setHours(e.target.value)} />
        </div>
        <Input label={t("cover")} type="file" accept="image/jpeg,image/png,image/webp" hint={t("coverHint")} error={errors.cover} onChange={(e) => setCover(e.target.files?.[0] ?? null)} />
        <label className={styles.check}>
          <input type="checkbox" checked={accepting} onChange={(e) => setAccepting(e.target.checked)} />
          <span>{pt("acceptingNewOrders")}</span>
        </label>
        {update.isError && <p className={styles.error} role="alert">{(update.error as Error)?.message || pt("profileSaveFailed")}</p>}
        <div className={styles.formActions}>
          <Button type="button" variant="secondary" disabled={update.isPending} onClick={onClose}>{t("cancel")}</Button>
          <Button type="submit" loading={update.isPending}>{t("save")}</Button>
        </div>
      </form>
    </Modal>
  );
}

function ReportModal({ userId, onClose }: { userId: string | null; onClose: () => void }) {
  const t = useTranslations("providerPage");
  const toast = useToast();
  const report = useReportProvider();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || reason.trim().length < REPORT_MIN) return setError(t("errReason", { p0: REPORT_MIN }));
    setError(undefined);
    report.mutate({ userId, reason: reason.trim() }, { onSuccess: () => { onClose(); toast.show({ tone: "success", message: t("reported") }); } });
  };

  return (
    <Modal open onOpenChange={(v) => !v && !report.isPending && onClose()} title={t("reportTitle")} description={t("reportText")} dismissible={!report.isPending} size="md">
      <form className={styles.form} onSubmit={submit} noValidate>
        <Textarea label={t("reason")} rows={5} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} error={error} required />
        {report.isError && <p className={styles.error} role="alert">{t("reportFailed")}</p>}
        <div className={styles.formActions}>
          <Button type="button" variant="secondary" disabled={report.isPending} onClick={onClose}>{t("cancel")}</Button>
          <Button type="submit" variant="danger" loading={report.isPending}>{t("submitReport")}</Button>
        </div>
      </form>
    </Modal>
  );
}
