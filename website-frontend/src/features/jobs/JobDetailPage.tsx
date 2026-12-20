"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { ArrowLeft, CalendarClock, Download, FileText, Pencil, Users } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Skeleton, SkeletonText } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { useSiteNav } from "@/components/layout/SiteNav";
import ConfirmModal from "@/features/orders/ConfirmModal";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { classifyApiError } from "@/lib/api/errors";
import { formatDate, formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { decodeToken } from "@/marketplace/utils/jwt";
import { JobStatusBadge, JobTypeBadge } from "./JobBadges";
import { cleanText, DESC_MIN, downloadJobAttachment, TITLE_MAX, TITLE_MIN, useDeleteJob, useJob, useUpdateJob } from "./api";
import catalog from "@/features/catalog/CatalogPage.module.css";
import styles from "./Jobs.module.css";

type Confirm = "close" | "delete" | null;

/** /jobs/[id]: xem viec; chu viec quan ly (sua, tam dung, dong, xoa), nguoi khac ung tuyen. */
export default function JobDetailPage({ jobId }: { jobId: string }) {
  const t = useTranslations("jobs");
  const locale = useLocale();
  const toast = useToast();
  const session = useSession();
  const { navigate, openAuth } = useSiteNav();
  const job = useJob(jobId);
  const update = useUpdateJob(jobId);
  const remove = useDeleteJob(jobId);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  const listHref = localizedPagePath(locale, "job-list");

  if (job.isPending) return <DetailSkeleton />;
  if (job.isError) {
    const notFound = classifyApiError(job.error).kind === "notFound";
    return (
      <div className="wg-container">
        {notFound ? (
          <EmptyState
            title={t("notFoundTitle")}
            description={t("notFoundText")}
            action={<Button asChild variant="secondary"><Link href={listHref}>{t("backToJobs")}</Link></Button>}
          />
        ) : (
          <ApiErrorState error={job.error} onRetry={() => job.refetch()} retrying={job.isFetching} />
        )}
      </div>
    );
  }

  const j = job.data;
  const userId = session.signedIn ? decodeToken(session.token)?.userId : undefined;
  const owner = !!userId && j.clientId === userId;
  const editable = owner && (j.status === "OPEN" || j.status === "PAUSED");
  const budget = j.budgetMax && j.budgetMax !== j.budgetMin ? `${formatVnd(j.budgetMin, locale)} – ${formatVnd(j.budgetMax, locale)}` : formatVnd(j.budgetMin, locale);
  const clientName = j.client?.displayName || j.client?.fullName || t("clientFallback");

  const setStatus = (status: "OPEN" | "PAUSED", message: string) =>
    update.mutate({ status }, { onSuccess: () => toast.show({ tone: "success", message }) });

  const doConfirm = () => {
    if (confirm === "close") {
      update.mutate({ status: "CLOSED" }, { onSuccess: () => { setConfirm(null); toast.show({ tone: "success", message: t("closedToast") }); } });
    } else if (confirm === "delete") {
      remove.mutate(undefined, { onSuccess: () => { toast.show({ tone: "success", message: t("deletedToast") }); navigate("job-list"); } });
    }
  };
  const confirmError = (confirm === "close" ? update.error : remove.error);
  const conflict = confirmError && classifyApiError(confirmError).kind === "conflict";

  const download = async (id: string | undefined, name: string) => {
    if (!id || downloading) return;
    setDownloading(id);
    try {
      await downloadJobAttachment(j.jobId, id, name);
    } catch {
      toast.show({ tone: "danger", message: t("downloadFailed") });
    } finally {
      setDownloading(null);
    }
  };

  const applyHref = localizedPagePath(locale, "submit-proposal", { jobId: j.jobId });
  const onApply = () => {
    if (!session.signedIn) openAuth("login", applyHref);
    else navigate("submit-proposal", { jobId: j.jobId });
  };

  return (
    <div className={clsx("wg-container", catalog.page)}>
      <Link href={listHref} className={styles.back}><ArrowLeft size={16} aria-hidden="true" />{t("backToJobs")}</Link>

      <div className={styles.detail}>
        <article className={styles.detailMain}>
          <header style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
              <JobTypeBadge type={j.executionType} />
              <JobStatusBadge status={j.status} />
            </div>
            <h1 className={styles.detailTitle}>{j.title}</h1>
            <p className={styles.detailMeta}>
              <span>{t("postedOn", { p0: formatDate(j.createdAt, locale) })}</span>
              {j.deadlineAt && <span><CalendarClock size={14} aria-hidden="true" />{t("dueOn", { p0: formatDate(j.deadlineAt, locale) })}</span>}
            </p>
          </header>

          <section>
            <h2 className={styles.sectionTitle}>{t("description")}</h2>
            <p className={styles.body}>{j.description}</p>
          </section>

          {(j.attachments?.length ?? 0) > 0 && (
            <section>
              <h2 className={styles.sectionTitle}>{t("attachments")}</h2>
              <ul className={styles.files}>
                {j.attachments!.map((f) => (
                  <li key={f.attachmentId ?? f.fileUrl} className={styles.file}>
                    <span className={styles.fileName}><FileText size={18} aria-hidden="true" />{f.fileName}</span>
                    {f.attachmentId && (
                      <Button size="sm" variant="secondary" leftIcon={<Download size={16} />} loading={downloading === f.attachmentId} onClick={() => download(f.attachmentId, f.fileName)}>
                        {t("download")}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </article>

        <aside className={styles.side} aria-label={t("summary")}>
          <Card>
            <div className={styles.sideBudget}>
              <span className={styles.budgetLabel}>{t("budget")}</span>
              <strong>{budget}</strong>
            </div>
            <dl className={styles.facts} style={{ marginTop: "var(--space-4)" }}>
              <div><dt>{t("statusLabel")}</dt><dd>{t(`status_${j.status}`)}</dd></div>
              {j.deadlineAt && <div><dt>{t("deadline")}</dt><dd>{formatDate(j.deadlineAt, locale)}</dd></div>}
              <div><dt>{t("posted")}</dt><dd>{formatDate(j.createdAt, locale)}</dd></div>
            </dl>

            <div className={styles.sideActions} style={{ marginTop: "var(--space-5)" }}>
              {owner ? (
                <>
                  <Button leftIcon={<Users size={18} />} onClick={() => navigate("proposal-review", { jobId: j.jobId })}>{t("viewApplications")}</Button>
                  {editable && (
                    <>
                      <Button variant="secondary" leftIcon={<Pencil size={16} />} onClick={() => setEditing(true)}>{t("edit")}</Button>
                      {j.status === "OPEN"
                        ? <Button variant="secondary" loading={update.isPending && update.variables?.status === "PAUSED"} onClick={() => setStatus("PAUSED", t("pausedToast"))}>{t("pause")}</Button>
                        : <Button variant="secondary" loading={update.isPending && update.variables?.status === "OPEN"} onClick={() => setStatus("OPEN", t("reopenedToast"))}>{t("reopen")}</Button>}
                      <Button variant="ghost" onClick={() => setConfirm("close")}>{t("close")}</Button>
                      <Button variant="ghost" className={styles.dangerText} onClick={() => setConfirm("delete")}>{t("delete")}</Button>
                    </>
                  )}
                </>
              ) : j.status === "OPEN" ? (
                <Button size="lg" onClick={onApply}>{session.signedIn ? t("apply") : t("signInToApply")}</Button>
              ) : (
                <p className={styles.hint}>{t("notAccepting")}</p>
              )}
            </div>
          </Card>

          <Card>
            {j.clientId ? (
              <Link href={localizedPagePath(locale, "client-profile", { userId: j.clientId })} className={styles.client}>
                <span className={styles.avatar} aria-hidden="true">{clientName.charAt(0).toUpperCase()}</span>
                <span className={styles.clientText}><small>{t("postedBy")}</small><strong>{clientName}</strong></span>
              </Link>
            ) : (
              <p className={styles.hint}>{clientName}</p>
            )}
          </Card>
        </aside>
      </div>

      {editing && <EditModal jobId={j.jobId} title={j.title} description={j.description} onClose={() => setEditing(false)} />}

      <ConfirmModal
        open={confirm !== null}
        onOpenChange={(o) => { if (!o) { setConfirm(null); update.reset(); remove.reset(); } }}
        title={confirm === "delete" ? t("confirmDeleteTitle") : t("confirmCloseTitle")}
        description={confirm === "delete" ? t("confirmDeleteText") : t("confirmCloseText")}
        confirmLabel={confirm === "delete" ? t("delete") : t("close")}
        variant="danger"
        busy={update.isPending || remove.isPending}
        error={conflict ? t("conflict") : undefined}
        onConfirm={doConfirm}
      />
    </div>
  );
}

function EditModal({ jobId, title, description, onClose }: { jobId: string; title: string; description: string; onClose: () => void }) {
  const t = useTranslations("jobs");
  const toast = useToast();
  const update = useUpdateJob(jobId);
  const [name, setName] = useState(title);
  const [desc, setDesc] = useState(description);
  const [errors, setErrors] = useState<{ title?: string; description?: string }>({});

  const save = () => {
    const n = cleanText(name);
    const d = cleanText(desc);
    const next: typeof errors = {};
    if (n.length < TITLE_MIN || n.length > TITLE_MAX) next.title = t("errTitle", { p0: TITLE_MIN, p1: TITLE_MAX });
    if (d.length < DESC_MIN) next.description = t("errDescription", { p0: DESC_MIN });
    setErrors(next);
    if (Object.keys(next).length) return;
    update.mutate({ title: n, description: d }, { onSuccess: () => { toast.show({ tone: "success", message: t("savedToast") }); onClose(); } });
  };

  return (
    <Modal
      open
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={t("editTitle")}
      size="md"
      dismissible={!update.isPending}
      footer={
        <>
          <Button variant="secondary" disabled={update.isPending} onClick={onClose}>{t("cancel")}</Button>
          <Button loading={update.isPending} onClick={save}>{t("save")}</Button>
        </>
      }
    >
      <div className={styles.editFields}>
        <Input label={t("fieldTitle")} value={name} maxLength={TITLE_MAX + 20} onChange={(e) => setName(e.target.value)} error={errors.title} required />
        <Textarea label={t("fieldDescription")} rows={8} value={desc} onChange={(e) => setDesc(e.target.value)} error={errors.description} required />
      </div>
    </Modal>
  );
}

function DetailSkeleton() {
  return (
    <div className={clsx("wg-container", catalog.page)}>
      <Skeleton width={120} height={16} />
      <div className={styles.detail}>
        <div className={styles.detailMain}>
          <Skeleton width="70%" height={40} />
          <SkeletonText lines={6} />
        </div>
        <Skeleton height={260} radius={16} />
      </div>
    </div>
  );
}
