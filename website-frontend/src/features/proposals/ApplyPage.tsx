"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { ArrowLeft, CalendarClock, CheckCircle2, Lock, Store } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Input, Textarea } from "@/components/ui/Field";
import { Skeleton, SkeletonText } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import RequireAuth from "@/components/layout/RequireAuth";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { classifyApiError } from "@/lib/api/errors";
import { formatDate, formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { decodeToken } from "@/marketplace/utils/jwt";
import { cleanText, parseMoney, useJob } from "@/features/jobs/api";
import { JobTypeBadge } from "@/features/jobs/JobBadges";
import { useMyProfile } from "@/features/provider-onboarding/api";
import { owesFee, useWalletRestriction } from "@/features/provider-services/api";
import { DAYS_MAX, isLiveProposal, MESSAGE_MIN, PRICE_MAX, PRICE_MIN, useMyApplicationFor, useSubmitProposal, type Application, type Proposal } from "./api";
import styles from "./Proposals.module.css";

const PROPOSAL_TONE: Record<string, BadgeTone> = { PENDING: "warning", ACCEPTED: "success", REJECTED: "danger", EXPIRED: "neutral", WITHDRAWN: "neutral" };
const KNOWN_STATUS = Object.keys(PROPOSAL_TONE);

export function ProposalStatusBadge({ status }: { status: string }) {
  const t = useTranslations("proposals");
  return <Badge tone={PROPOSAL_TONE[status] ?? "neutral"} dot>{KNOWN_STATUS.includes(status) ? t(`prop_${status}`) : status}</Badge>;
}

/** /jobs/[id]/apply: provider ung tuyen va gui de xuat gia cho mot viec. */
export default function ApplyPage({ jobId }: { jobId: string }) {
  return (
    <RequireAuth>
      <ApplyContent jobId={jobId} />
    </RequireAuth>
  );
}

function ApplyContent({ jobId }: { jobId: string }) {
  const t = useTranslations("proposals");
  const j = useTranslations("jobs");
  const locale = useLocale();
  const session = useSession();
  const userId = decodeToken(session.token)?.userId as string | undefined;
  const job = useJob(jobId);
  const profile = useMyProfile(session.isProvider);
  const wallet = useWalletRestriction(session.isProvider);
  const mine = useMyApplicationFor(jobId, session.isProvider);

  const jobHref = localizedPagePath(locale, "job-detail", { jobId });
  const back = <Link href={jobHref} className={styles.back}><ArrowLeft size={16} aria-hidden="true" />{t("backToJob")}</Link>;

  if (job.isPending || (session.isProvider && mine.isPending)) return <PageSkeleton />;
  if (job.isError) {
    const notFound = classifyApiError(job.error).kind === "notFound";
    return (
      <div className="wg-container">
        {notFound
          ? <EmptyState title={j("notFoundTitle")} description={j("notFoundText")} action={<Button asChild variant="secondary"><Link href={localizedPagePath(locale, "job-list")}>{j("backToJobs")}</Link></Button>} />
          : <ApiErrorState error={job.error} onRetry={() => job.refetch()} retrying={job.isFetching} />}
      </div>
    );
  }
  const data = job.data;

  // Chi tai khoan ban (provider) moi ung tuyen duoc.
  if (!session.isProvider) {
    return (
      <div className="wg-container">
        <EmptyState
          icon={<Store size={28} strokeWidth={1.75} />}
          title={t("notSellerTitle")}
          description={t("notSellerText")}
          action={<Button asChild><Link href={localizedPagePath(locale, "provider-onboarding")}>{t("becomeSeller")}</Link></Button>}
        />
      </div>
    );
  }
  if (userId && data.clientId === userId) {
    return <div className="wg-container"><EmptyState icon={<Lock size={28} strokeWidth={1.75} />} title={t("ownJobTitle")} description={t("ownJobText")} action={<Button asChild variant="secondary"><Link href={jobHref}>{t("backToJob")}</Link></Button>} /></div>;
  }
  if (mine.isError) {
    return <div className="wg-container"><ApiErrorState error={mine.error} onRetry={() => mine.refetch()} retrying={mine.isFetching} /></div>;
  }

  const application = mine.data ?? null;
  const live = application?.proposals.find((p) => isLiveProposal(p));
  const canSend = data.status === "OPEN" && (!application || application.status === "PENDING") && !live;
  const budget = data.budgetMax && data.budgetMax !== data.budgetMin ? `${formatVnd(data.budgetMin, locale)} – ${formatVnd(data.budgetMax, locale)}` : formatVnd(data.budgetMin, locale);

  const notVerified = profile.data !== undefined && profile.data?.status !== "VERIFIED";
  const debt = owesFee(wallet.data);

  return (
    <div className={clsx("wg-container", styles.page)}>
      {back}
      <header className={styles.head}>
        <h1 className={styles.title}>{t("applyTitle")}</h1>
        <p className={styles.subtitle}>{t("applySubtitle")}</p>
      </header>

      <div className={styles.layout}>
        <div className={styles.main}>
          {notVerified && (
            <div className={styles.banner} role="alert">
              <p>{t("notVerified")}</p>
              <Button variant="dark" size="sm" asChild><Link href={localizedPagePath(locale, "provider-onboarding")}>{t("openSellerProfile")}</Link></Button>
            </div>
          )}
          {debt && (
            <div className={styles.banner} role="alert">
              <p>{t("debt", { p0: formatVnd(Number(wallet.data?.outstandingFee ?? 0), locale) })}</p>
              <Button variant="dark" size="sm" asChild>
                <Link href={localizedPagePath(locale, "finance", { tab: "deposit", amount: String(Number(wallet.data?.outstandingFee ?? 0) || "") })}>{t("payFee")}</Link>
              </Button>
            </div>
          )}

          {application && !canSend && <SentCard application={application} live={live} jobOpen={data.status === "OPEN"} />}
          {!application && data.status !== "OPEN" && (
            <EmptyState size="inline" title={t("notOpenTitle")} description={t("notOpenText")} />
          )}
          {canSend && (
            <ProposalForm
              jobId={jobId}
              application={application}
              defaultPrice={data.budgetMin}
              blocked={notVerified || debt}
            />
          )}
        </div>

        <aside className={styles.aside} aria-label={t("jobSummary")}>
          <Card>
            <div className={styles.badges} style={{ marginBottom: "var(--space-3)" }}><JobTypeBadge type={data.executionType} /></div>
            <h2 className={styles.jobTitle}><Link href={jobHref}>{data.title}</Link></h2>
            <dl className={styles.dl}>
              <div><dt>{j("budget")}</dt><dd>{budget}</dd></div>
              {data.deadlineAt && <div><dt><CalendarClock size={14} aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: 4 }} />{j("deadline")}</dt><dd>{formatDate(data.deadlineAt, locale)}</dd></div>}
              <div><dt>{j("posted")}</dt><dd>{formatDate(data.createdAt, locale)}</dd></div>
            </dl>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function ProposalForm({ jobId, application, defaultPrice, blocked }: { jobId: string; application: Application | null; defaultPrice: number; blocked: boolean }) {
  const t = useTranslations("proposals");
  const locale = useLocale();
  const toast = useToast();
  const submit = useSubmitProposal(jobId);
  const [priceRaw, setPriceRaw] = useState(defaultPrice > 0 ? String(defaultPrice) : "");
  const [daysRaw, setDaysRaw] = useState("");
  const [message, setMessage] = useState(application?.message ?? "");
  const [terms, setTerms] = useState("");
  const [errors, setErrors] = useState<Partial<Record<"price" | "days" | "message" | "form", string>>>({});
  const clear = (k: keyof typeof errors) => setErrors((e) => ({ ...e, [k]: undefined, form: undefined }));

  const send = () => {
    if (submit.isPending || blocked) return;
    const price = parseMoney(priceRaw);
    const days = Number(daysRaw);
    const msg = cleanText(message);
    const next: typeof errors = {};
    if (!price || price < PRICE_MIN || price > PRICE_MAX) next.price = t("errPrice", { p0: formatVnd(PRICE_MIN, locale), p1: formatVnd(PRICE_MAX, locale) });
    if (!Number.isInteger(days) || days < 1 || days > DAYS_MAX) next.days = t("errDays", { p0: DAYS_MAX });
    if (msg.length < MESSAGE_MIN) next.message = t("errMessage", { p0: MESSAGE_MIN });
    setErrors(next);
    if (Object.keys(next).length) return;

    submit.mutate(
      { applicationId: application?.applicationId, message: msg, price, estimatedDays: days, terms: cleanText(terms) || undefined },
      {
        onSuccess: () => toast.show({ tone: "success", message: t("sentToast") }),
        onError: (err) => {
          const info = classifyApiError(err);
          const text = info.kind === "network" || info.kind === "server" ? t("errNetwork") : info.serverMessage || t("errGeneric");
          setErrors({ form: text });
        },
      },
    );
  };

  const busy = submit.isPending;
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); send(); }} className={styles.main}>
      {application && <p className={styles.note}>{application.proposals.length > 0 ? t("resubmitNote") : t("quoteNote")}</p>}
      <Card as="section">
        <CardHeader title={t("sectionOffer")} description={t("sectionOfferText")} />
        <div className={styles.fields}>
          <div className={styles.row}>
            <Input label={t("fieldPrice")} inputMode="numeric" rightSlot="₫" required placeholder="2000000" value={priceRaw} onChange={(e) => { setPriceRaw(e.target.value); clear("price"); }} error={errors.price} disabled={busy} />
            <Input label={t("fieldDays")} inputMode="numeric" rightSlot={t("daysSuffix")} required placeholder="5" value={daysRaw} onChange={(e) => { setDaysRaw(e.target.value); clear("days"); }} error={errors.days} disabled={busy} />
          </div>
          <Textarea
            label={t("fieldMessage")}
            rows={7}
            required
            placeholder={t("messagePlaceholder")}
            value={message}
            onChange={(e) => { setMessage(e.target.value); clear("message"); }}
            hint={t("messageHint", { p0: cleanText(message).length, p1: MESSAGE_MIN })}
            error={errors.message}
            disabled={busy}
          />
          <Textarea label={t("fieldTerms")} rows={3} placeholder={t("termsPlaceholder")} value={terms} onChange={(e) => setTerms(e.target.value)} disabled={busy} />
        </div>
      </Card>

      {errors.form && <p className={styles.formError} role="alert">{errors.form}</p>}
      <div className={styles.actions}>
        <Button type="submit" size="lg" loading={busy} disabled={blocked}>{t("submit")}</Button>
      </div>
    </form>
  );
}

function SentCard({ application, live, jobOpen }: { application: Application; live?: Proposal; jobOpen: boolean }) {
  const t = useTranslations("proposals");
  const locale = useLocale();
  // Hien de xuat moi nhat; neu khong con hieu luc thi noi ro vi sao khong gui them duoc.
  const latest = live ?? [...application.proposals].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const closed = application.status !== "PENDING";
  return (
    <Card as="section">
      <CardHeader
        title={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><CheckCircle2 size={20} aria-hidden="true" style={{ color: "var(--primary)" }} />{live ? t("sentTitle") : t("appliedTitle")}</span>}
        description={live ? t("sentText") : closed ? t("closedText") : jobOpen ? t("appliedText") : t("notOpenText")}
      />
      <div className={styles.sent}>
        <div className={styles.badges}>
          {latest ? <ProposalStatusBadge status={live ? live.status : latest.status} /> : <Badge tone="info" dot>{t("noQuoteYet")}</Badge>}
          <span className={styles.note}>{t("appliedOn", { p0: formatDate(application.createdAt, locale) })}</span>
        </div>
        {latest && (
          <>
            <div>
              <p className={styles.label}>{t("yourPrice")}</p>
              <span className={styles.price}>{formatVnd(latest.price, locale)}</span>
              <span className={styles.note}> · {t("daysValue", { count: latest.estimatedDays })}</span>
            </div>
            {latest.expiresAt && <p className={styles.note}>{t("validUntil", { p0: formatDate(latest.expiresAt, locale) })}</p>}
            <div><p className={styles.label}>{t("fieldMessage")}</p><p className={styles.quote}>{latest.message || application.message}</p></div>
            {latest.terms && <div><p className={styles.label}>{t("termsTitle")}</p><p className={styles.quote}>{latest.terms}</p></div>}
          </>
        )}
        {!latest && <div><p className={styles.label}>{t("fieldMessage")}</p><p className={styles.quote}>{application.message}</p></div>}
        <div>
          <Button asChild variant="secondary"><Link href={`${localizedPagePath(locale, "job-list")}?view=applied`}>{t("viewMyApplications")}</Link></Button>
        </div>
      </div>
    </Card>
  );
}

function PageSkeleton() {
  return (
    <div className={clsx("wg-container", styles.page)}>
      <Skeleton width={120} height={16} />
      <Skeleton width="50%" height={36} />
      <div className={styles.layout}>
        <div className={styles.main}><Skeleton height={320} radius={16} /><SkeletonText lines={3} /></div>
        <Skeleton height={200} radius={16} />
      </div>
    </div>
  );
}
