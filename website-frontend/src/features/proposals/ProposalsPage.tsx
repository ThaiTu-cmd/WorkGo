"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { ArrowLeft, CheckCircle2, FileText, Inbox, Lock, RefreshCw, Star, XCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Select } from "@/components/ui/Field";
import { Skeleton, SkeletonText } from "@/components/ui/Skeleton";
import { Spinner } from "@/components/ui/Spinner";
import { EmptyState } from "@/components/ui/States";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import RequireAuth from "@/components/layout/RequireAuth";
import { useSiteNav } from "@/components/layout/SiteNav";
import ConfirmModal from "@/features/orders/ConfirmModal";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { classifyApiError } from "@/lib/api/errors";
import { formatDate, formatRating, formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { decodeToken } from "@/marketplace/utils/jwt";
import { useJob } from "@/features/jobs/api";
import { ApplicationStatusBadge, JobStatusBadge } from "@/features/jobs/JobBadges";
import { ProposalStatusBadge } from "./ApplyPage";
import { isLiveProposal, useAcceptProposal, useJobApplications, useOrderSync, useRejectProposal, useRetryOrder, useRewardQuote, type Application, type Proposal } from "./api";
import styles from "./Proposals.module.css";

type Row = { proposal: Proposal; application: Application };
type Sort = "price" | "days" | "newest";
const SORTS: Sort[] = ["price", "days", "newest"];
const FILTERS = ["ALL", "PENDING", "ACCEPTED", "REJECTED", "EXPIRED"] as const;
type Filter = (typeof FILTERS)[number];
const ACCEPTANCE_DISABLED = 3020;

/** /jobs/[id]/proposals: chu viec xem cac de xuat, chap nhan (tao don) hoac tu choi. */
export default function ProposalsPage({ jobId }: { jobId: string }) {
  return (
    <RequireAuth>
      <ProposalsContent jobId={jobId} />
    </RequireAuth>
  );
}

function ProposalsContent({ jobId }: { jobId: string }) {
  const t = useTranslations("proposals");
  const j = useTranslations("jobs");
  const locale = useLocale();
  const session = useSession();
  const userId = decodeToken(session.token)?.userId as string | undefined;
  const job = useJob(jobId);
  const owner = !!userId && job.data?.clientId === userId;
  const apps = useJobApplications(jobId, owner);

  const [view, setView] = useState<"proposals" | "applicants">("proposals");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [sort, setSort] = useState<Sort>("price");
  const [now] = useState(() => Date.now());

  const jobHref = localizedPagePath(locale, "job-detail", { jobId });

  const rows = useMemo<Row[]>(
    () => (apps.data ?? []).flatMap((application) => application.proposals.map((proposal) => ({ proposal, application }))),
    [apps.data],
  );
  const shown = useMemo(() => {
    // Het han theo gio nhung server chua doi trang thai: coi nhu EXPIRED de loc dung.
    const statusOf = (p: Proposal) => (p.status === "PENDING" && !isLiveProposal(p, now) ? "EXPIRED" : p.status);
    const list = rows.filter((r) => filter === "ALL" || statusOf(r.proposal) === filter);
    const by: Record<Sort, (a: Row, b: Row) => number> = {
      price: (a, b) => a.proposal.price - b.proposal.price,
      days: (a, b) => a.proposal.estimatedDays - b.proposal.estimatedDays,
      newest: (a, b) => b.proposal.createdAt.localeCompare(a.proposal.createdAt),
    };
    return [...list].sort(by[sort]);
  }, [rows, filter, sort, now]);

  if (job.isPending) return <PageSkeleton />;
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
  if (!owner) {
    return (
      <div className="wg-container">
        <EmptyState icon={<Lock size={28} strokeWidth={1.75} />} title={t("ownerOnlyTitle")} description={t("ownerOnlyText")} action={<Button asChild variant="secondary"><Link href={jobHref}>{t("backToJob")}</Link></Button>} />
      </div>
    );
  }

  const hasAccepted = rows.some((r) => r.proposal.status === "ACCEPTED");
  const appCount = apps.data?.length ?? 0;

  return (
    <div className={clsx("wg-container", styles.page)}>
      <Link href={jobHref} className={styles.back}><ArrowLeft size={16} aria-hidden="true" />{t("backToJob")}</Link>
      <header className={styles.head}>
        <div className={styles.badges}><JobStatusBadge status={job.data.status} /></div>
        <h1 className={styles.title}>{t("reviewTitle")}</h1>
        <p className={styles.subtitle}>{job.data.title}</p>
      </header>

      {apps.isPending ? (
        <div className={styles.list} aria-busy="true">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} height={180} radius={16} />)}</div>
      ) : apps.isError ? (
        <ApiErrorState error={apps.error} onRetry={() => apps.refetch()} retrying={apps.isFetching} />
      ) : (
        <>
          <Tabs
            ariaLabel={t("reviewTitle")}
            value={view}
            onValueChange={(v) => setView(v as typeof view)}
            items={[
              { value: "proposals", label: t("tabProposals"), count: rows.length },
              { value: "applicants", label: t("tabApplicants"), count: appCount },
            ]}
          />

          {view === "applicants" ? (
            appCount === 0 ? (
              <EmptyState icon={<Inbox size={28} strokeWidth={1.75} />} title={t("noApplicantsTitle")} description={t("noApplicantsText")} />
            ) : (
              <ul className={styles.list}>
                {apps.data!.map((a) => <ApplicantRow key={a.applicationId} application={a} />)}
              </ul>
            )
          ) : rows.length === 0 ? (
            <EmptyState icon={<Inbox size={28} strokeWidth={1.75} />} title={t("noProposalsTitle")} description={appCount > 0 ? t("noProposalsApplicants", { count: appCount }) : t("noProposalsText")} />
          ) : (
            <>
              <div className={styles.toolbar}>
                <Select
                  label={t("filterStatus")}
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as Filter)}
                  options={FILTERS.map((f) => ({ value: f, label: f === "ALL" ? t("filterAll") : t(`prop_${f}`) }))}
                />
                <Select label={t("sortBy")} value={sort} onChange={(e) => setSort(e.target.value as Sort)} options={SORTS.map((s) => ({ value: s, label: t(`sort_${s}`) }))} />
              </div>
              {shown.length === 0 ? (
                <EmptyState size="inline" title={t("noMatchTitle")} description={t("noMatchText")} action={<Button variant="secondary" onClick={() => setFilter("ALL")}>{t("clearFilter")}</Button>} />
              ) : (
                <ul className={styles.list}>
                  {shown.map((r) => <ProposalCard key={r.proposal.proposalId} row={r} jobId={jobId} canDecide={!hasAccepted && job.data.status === "OPEN"} />)}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

function ProviderHead({ application, sent }: { application: Application; sent: string }) {
  const t = useTranslations("proposals");
  const locale = useLocale();
  const name = application.providerName || t("providerFallback");
  const body = (
    <>
      <span className={styles.avatar} aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
      <span className={styles.whoText}>
        <strong>{name}</strong>
        <small>
          {application.ratingCount > 0 && <><Star size={12} aria-hidden="true" style={{ verticalAlign: "-1px" }} /> {formatRating(application.ratingAvg)} ({application.ratingCount}) · </>}
          {sent}
        </small>
      </span>
    </>
  );
  return application.providerId
    ? <Link href={localizedPagePath(locale, "provider-profile", { providerId: application.providerId })} className={styles.who} style={{ color: "inherit", textDecoration: "none" }}>{body}</Link>
    : <div className={styles.who}>{body}</div>;
}

function ApplicantRow({ application }: { application: Application }) {
  const t = useTranslations("proposals");
  const locale = useLocale();
  return (
    <li>
      <Card as="article" className={styles.card}>
        <div className={styles.cardHead}>
          <ProviderHead application={application} sent={t("appliedOn", { p0: formatDate(application.createdAt, locale) })} />
          <ApplicationStatusBadge status={application.status} />
        </div>
        {application.message && <p className={styles.quote}>{application.message}</p>}
        <p className={styles.note}>{application.proposals.length > 0 ? t("quotesCount", { count: application.proposals.length }) : t("noQuoteYet")}</p>
      </Card>
    </li>
  );
}

function ProposalCard({ row, jobId, canDecide }: { row: Row; jobId: string; canDecide: boolean }) {
  const t = useTranslations("proposals");
  const locale = useLocale();
  const { proposal: p, application } = row;
  const live = isLiveProposal(p);
  const status = p.status === "PENDING" && !live ? "EXPIRED" : p.status;
  const [action, setAction] = useState<"accept" | "reject" | null>(null);

  return (
    <li>
      <Card as="article" className={styles.card}>
        <div className={styles.cardHead}>
          <ProviderHead application={application} sent={t("sentOn", { p0: formatDate(p.createdAt, locale) })} />
          <ProposalStatusBadge status={status} />
        </div>
        <div className={styles.offer}>
          <span className={styles.price}>{formatVnd(p.price, locale)}</span>
          <span className={styles.note}>{t("daysValue", { count: p.estimatedDays })}</span>
          {p.expiresAt && live && <span className={styles.note}>{t("validUntil", { p0: formatDate(p.expiresAt, locale) })}</span>}
        </div>
        {p.message && <p className={styles.quote}>{p.message}</p>}
        {p.terms && (
          <div className={styles.terms}>
            <strong><FileText size={14} aria-hidden="true" />{t("termsTitle")}</strong>
            <span className={styles.quote}>{p.terms}</span>
          </div>
        )}

        {p.status === "ACCEPTED" && <OrderSync proposalId={p.proposalId} />}

        {live && canDecide && (
          <div className={styles.cardActions}>
            <Button leftIcon={<CheckCircle2 size={16} />} onClick={() => setAction("accept")}>{t("accept")}</Button>
            <Button variant="secondary" leftIcon={<XCircle size={16} />} onClick={() => setAction("reject")}>{t("decline")}</Button>
          </div>
        )}
      </Card>
      {action === "accept" && <AcceptModal row={row} jobId={jobId} onClose={() => setAction(null)} />}
      {action === "reject" && <RejectModal row={row} jobId={jobId} onClose={() => setAction(null)} />}
    </li>
  );
}

function AcceptModal({ row, jobId, onClose }: { row: Row; jobId: string; onClose: () => void }) {
  const t = useTranslations("proposals");
  const locale = useLocale();
  const toast = useToast();
  const quote = useRewardQuote();
  const accept = useAcceptProposal(jobId);
  const { proposal: p, application } = row;

  // Xem truoc diem thuong ngay khi mo hop (backend bat buoc co bao gia truoc khi chap nhan).
  const { mutate: loadQuote } = quote;
  useEffect(() => { loadQuote(p.proposalId); }, [loadQuote, p.proposalId]);

  const errorOf = (err: unknown) => {
    const info = classifyApiError(err);
    if (Number(info.code) === ACCEPTANCE_DISABLED) return t("acceptanceDisabled");
    if (info.kind === "network" || info.kind === "server") return t("errNetwork");
    return info.serverMessage || t("errGeneric");
  };
  const error = accept.isError ? errorOf(accept.error) : quote.isError ? errorOf(quote.error) : undefined;

  return (
    <ConfirmModal
      open
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={t("acceptTitle")}
      description={t("acceptText", { p0: application.providerName || t("providerFallback"), p1: formatVnd(p.price, locale), p2: p.estimatedDays })}
      confirmLabel={t("acceptConfirm")}
      busy={accept.isPending}
      error={error}
      onConfirm={() => {
        if (!quote.data) return;
        accept.mutate(p.proposalId, { onSuccess: () => { toast.show({ tone: "success", message: t("acceptedToast") }); onClose(); } });
      }}
    >
      {quote.isPending && <p className={styles.reward} aria-busy="true"><Spinner size={16} label="" /> {t("quoteLoading")}</p>}
      {quote.data && (
        <p className={styles.reward} role="status">
          {t("rewardText", { p0: quote.data.points })}
        </p>
      )}
    </ConfirmModal>
  );
}

function RejectModal({ row, jobId, onClose }: { row: Row; jobId: string; onClose: () => void }) {
  const t = useTranslations("proposals");
  const toast = useToast();
  const reject = useRejectProposal(jobId);
  const info = reject.isError ? classifyApiError(reject.error) : null;
  return (
    <ConfirmModal
      open
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={t("declineTitle")}
      description={t("declineText", { p0: row.application.providerName || t("providerFallback") })}
      confirmLabel={t("decline")}
      variant="danger"
      busy={reject.isPending}
      error={info ? (info.kind === "network" || info.kind === "server" ? t("errNetwork") : info.serverMessage || t("errGeneric")) : undefined}
      onConfirm={() => reject.mutate(row.proposal.proposalId, { onSuccess: () => { toast.show({ tone: "success", message: t("declinedToast") }); onClose(); } })}
    />
  );
}

/** Sau khi chap nhan, order-service tao don bat dong bo: hien tien do va duong vao don. */
function OrderSync({ proposalId }: { proposalId: string }) {
  const t = useTranslations("proposals");
  const toast = useToast();
  const { navigate } = useSiteNav();
  const sync = useOrderSync(proposalId, true);
  const retry = useRetryOrder(proposalId);
  const state = sync.data?.orderSyncStatus;
  const orderId = sync.data?.orderId;

  if (state === "SUCCEEDED" && orderId) {
    return (
      <div className={styles.sync}>
        <span><CheckCircle2 size={18} aria-hidden="true" />{t("orderCreated")}</span>
        <Button size="sm" onClick={() => navigate("orders", { orderId })}>{t("viewOrder")}</Button>
      </div>
    );
  }
  if (state === "FAILED" || sync.isError) {
    return (
      <div className={clsx(styles.sync, styles.failed)} role="alert">
        <span><XCircle size={18} aria-hidden="true" />{t("orderFailed")}</span>
        <Button
          size="sm"
          variant="dark"
          leftIcon={<RefreshCw size={14} />}
          loading={retry.isPending}
          onClick={() => retry.mutate(undefined, { onSuccess: () => toast.show({ tone: "success", message: t("retryToast") }), onError: () => toast.show({ tone: "danger", message: t("retryFailed") }) })}
        >
          {t("retryOrder")}
        </Button>
      </div>
    );
  }
  return (
    <div className={styles.sync} aria-live="polite">
      <span><Spinner size={16} label="" />{t("orderCreating")}</span>
      <Button size="sm" variant="secondary" loading={sync.isFetching} onClick={() => sync.refetch()}>{t("refresh")}</Button>
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className={clsx("wg-container", styles.page)}>
      <Skeleton width={120} height={16} />
      <Skeleton width="45%" height={36} />
      <SkeletonText lines={2} />
      <Skeleton height={180} radius={16} />
    </div>
  );
}
