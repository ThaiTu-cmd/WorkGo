"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useSiteNav } from "@/components/layout/SiteNav";
import { Button, Card, EmptyState, Modal, Skeleton, Textarea, useToast } from "@/components/ui";
import { identityMediaUrl, authApi, joinFullName } from "@/marketplace/api/authApi";
import { publicReviews } from "@/marketplace/api/profileOverview";
import { trustApi } from "@/marketplace/api/trustApi";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDate, formatRating } from "@/lib/format";
import { useSession } from "@/lib/session";
import { decodeToken } from "@/marketplace/utils/jwt";
import { publicKey, result, type PublicUser } from "@/features/settings/api";
import { Avatar, Pagination, SubmitError } from "@/features/settings/shared";
import styles from "@/features/settings/Settings.module.css";

type Reviews = {
  ratingAvg: number | null;
  ratingCount: number | null;
  totalPages: number;
  items: { reviewId: string; rating: number; comment?: string; createdAt?: string }[];
};

export default function ClientProfile({ userId }: { userId: string }) {
  const t = useTranslations("customerPage");
  const locale = useLocale();
  const { ready, signedIn, token } = useSession();
  const viewerId = (decodeToken(token) as { userId?: string } | null)?.userId;
  const self = Boolean(viewerId && viewerId === userId);
  const { openAuth } = useSiteNav();
  const [reporting, setReporting] = useState(false);
  const [page, setPage] = useState(0);
  const profile = useQuery({
    queryKey: publicKey(userId),
    queryFn: async () => result<PublicUser>(await authApi.getPublicUserProfile(userId)),
  });
  const reviews = useQuery<Reviews>({
    queryKey: ["reviews", "client", userId, page],
    enabled: profile.isSuccess,
    queryFn: async () => {
      const response = await trustApi.getClientReviews(userId, { page, size: 10 });
      result(response);
      return publicReviews(response);
    },
  });
  const user = profile.data;
  const name = user && (joinFullName(user) || user.userName);
  return <div className={`wg-container ${styles.page}`}>
    <h1>{t("title")}</h1>
    {profile.isPending && <Skeleton height={220} />}
    {profile.isError && <ApiErrorState error={profile.error} onRetry={() => profile.refetch()} retrying={profile.isFetching} />}
    {user && name && <div className={styles.visitor}>
      <Card className={styles.stack}>
        <div className={styles.person}>
          <Avatar name={name} url={identityMediaUrl(user.avatarUrl)} />
          <div className={styles.details}><h2>{name}</h2><p>@{user.userName}</p></div>
        </div>
        <div className={styles.details}>
          {user.city && <p>{user.city}</p>}
          {user.languages && <p>{user.languages}</p>}
          {user.createdAt && <p>{t("joined", { date: formatDate(user.createdAt, locale) })}</p>}
          {user.bio && <p>{user.bio}</p>}
        </div>
        {!self && <Button variant="secondary" disabled={!ready} onClick={() => signedIn ? setReporting(true) : openAuth("login")}>{t("report")}</Button>}
      </Card>
      <section className={styles.stack}>
        <div className={styles.row}>
          <h2>{t("reviews")}</h2>
          {reviews.data?.ratingCount ? <strong className={styles.rating}>{t("rating", { value: formatRating(reviews.data.ratingAvg) })} ({reviews.data.ratingCount})</strong> : null}
        </div>
        {reviews.isPending && <Skeleton height={100} />}
        {reviews.isError && <ApiErrorState error={reviews.error} onRetry={() => reviews.refetch()} retrying={reviews.isFetching} />}
        {reviews.data && <>
          {reviews.data.items.length ? <div>
            {reviews.data.items.map(item => <article className={styles.item} key={item.reviewId}>
              <div className={styles.details}>
                <h3>{t("reviewer")} · {t("rating", { value: item.rating })}</h3>
                {item.comment && <p>{item.comment}</p>}
              </div>
              {item.createdAt && <small>{formatDate(item.createdAt, locale)}</small>}
            </article>)}
          </div> : <EmptyState title={t("noReviews")} />}
          <Pagination page={page} total={reviews.data.totalPages} onChange={setPage} />
        </>}
      </section>
    </div>}
    {reporting && signedIn && !self && <ReportDialog userId={userId} close={() => setReporting(false)} />}
  </div>;
}

function ReportDialog({ userId, close }: { userId: string; close: () => void }) {
  const t = useTranslations("customerPage");
  const toast = useToast();
  const [reason, setReason] = useState("");
  const report = useMutation({
    mutationFn: async (value: string) => result(await trustApi.submitReport({ targetType: "USER", targetId: userId, reason: value })),
    onSuccess: () => { toast.show({ tone: "success", message: t("reported") }); close(); },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (!report.isPending && trimmed.length >= 20 && trimmed.length <= 150) report.mutate(trimmed);
  }
  return <Modal open title={t("report")} onOpenChange={close} dismissible={!report.isPending}>
    <form className={styles.stack} onSubmit={submit}>
      <Textarea label={t("reason")} value={reason} onChange={event => setReason(event.target.value)} minLength={20} maxLength={150} required />
      <p className={styles.muted}>{t("reasonHint")}</p>
      <SubmitError error={report.error} />
      <Button variant="dark" type="submit" disabled={reason.trim().length < 20 || reason.trim().length > 150 || report.isPending}>{t("submit")}</Button>
    </form>
  </Modal>;
}
