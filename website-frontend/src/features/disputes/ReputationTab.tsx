"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { Award, History } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SkeletonText } from "@/components/ui/Skeleton";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDateTime } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { reputationTier, useLedger, useReputation, useScoreReviews } from "./api";
import styles from "./Disputes.module.css";

const RULES = ["complete", "review", "late", "abandon", "fault"] as const;
const KNOWN_KINDS = ["INITIAL", "REWARD", "PENALTY", "CORRECTION", "RECOVERY"];

export default function ReputationTab({ providerId }: { providerId: string }) {
  const t = useTranslations("disputes.reputation");
  const score = useReputation(providerId);
  const reviews = useScoreReviews(providerId);
  const value = score.data;
  const tier = typeof value === "number" ? reputationTier(value) : null;

  return (
    <div className={styles.stack}>
      <Card padding="lg" as="section" className={styles.section} aria-labelledby="rep-title">
        {score.isPending ? (
          <SkeletonText lines={4} />
        ) : score.isError ? (
          <ApiErrorState error={score.error} onRetry={() => score.refetch()} retrying={score.isFetching} size="inline" />
        ) : (
          <div className={styles.scoreWrap}>
            <div className={clsx(styles.scoreRing, tier && styles[`tier${tier}`])} aria-hidden="true">
              <span className={styles.scoreNum}>{value ?? "–"}</span>
              <span className={styles.scoreMax}>/100</span>
            </div>
            <div className={styles.scoreText}>
              <h2 id="rep-title" className={styles.sectionTitle}><Award size={20} aria-hidden="true" />{t("title")}</h2>
              <p className={styles.srScore}>{t("scoreLabel", { p0: value ?? "–" })}</p>
              {tier ? (
                <>
                  <Badge tone={tier === "A" || tier === "B" ? "success" : tier === "C" ? "info" : tier === "D" ? "warning" : "danger"}>
                    {t(`tiers.${tier === "E" && value! < 5 ? "E0" : tier}`)}
                  </Badge>
                  <p className={styles.text}>{t(`limits.${tier}`)}</p>
                </>
              ) : (
                <p className={styles.muted}>{t("noData")}</p>
              )}
              <p className={styles.muted}>{t("newProvider")}</p>
            </div>
          </div>
        )}
        <dl className={styles.rules}>
          {RULES.map((r) => (
            <div key={r} className={styles.rule}>
              <dt>{t(`rules.${r}`)}</dt>
              <dd className={r === "complete" ? styles.pos : r === "review" ? undefined : styles.neg}>{t(`rules.${r}Value`)}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Ledger providerId={providerId} />

      {reviews.data && reviews.data.length > 0 && (
        <Card padding="lg" as="section" className={styles.section} aria-labelledby="score-review-title">
          <h2 id="score-review-title" className={styles.sectionTitle}><History size={20} aria-hidden="true" />{t("reviewsTitle")}</h2>
          <p className={styles.muted}>{t("reviewsHelp")}</p>
          <ul className={styles.list}>
            {reviews.data.map((r) => (
              <li key={r.reviewId} className={clsx(styles.item, styles.reportItem)}>
                <div className={styles.rowMain}>
                  <strong className={styles.rowTitle}>{t(`outcome.${r.outcome}`)}</strong>
                  <span className={styles.muted}>{t("reviewMeta", { p0: r.score, p1: r.reference })}</span>
                  <p className={styles.text}>{r.reason}</p>
                </div>
                <ReviewDate at={r.reviewedAt} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function ReviewDate({ at }: { at: string }) {
  const locale = useLocale();
  return <span className={styles.muted}>{formatDateTime(at, locale)}</span>;
}

function Ledger({ providerId }: { providerId: string }) {
  const t = useTranslations("disputes.reputation");
  const locale = useLocale();
  const ledger = useLedger(providerId);
  const rows = ledger.data?.pages.flatMap((p) => p?.content ?? []) ?? [];
  return (
    <Card padding="lg" as="section" className={styles.section} aria-labelledby="ledger-title">
      <div>
        <h2 id="ledger-title" className={styles.sectionTitle}><History size={20} aria-hidden="true" />{t("ledgerTitle")}</h2>
        <p className={styles.muted}>{t("ledgerHelp")}</p>
      </div>
      {ledger.isPending ? (
        <SkeletonText lines={4} />
      ) : ledger.isError ? (
        <ApiErrorState error={ledger.error} onRetry={() => ledger.refetch()} retrying={ledger.isFetching} size="inline" />
      ) : rows.length === 0 ? (
        <p className={styles.muted}>{t("ledgerEmpty")}</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">{t("colDate")}</th>
                <th scope="col">{t("colEvent")}</th>
                <th scope="col" className={styles.num}>{t("colChange")}</th>
                <th scope="col" className={styles.num}>{t("colScore")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td className={styles.nowrap}>{formatDateTime(e.createdAt, locale)}</td>
                  <td>
                    <div className={styles.rowTitle}>{KNOWN_KINDS.includes(e.kind) ? t(`kinds.${e.kind}`) : e.kind}</div>
                    <div className={styles.muted}>{e.reason}</div>
                    {e.orderId && (
                      <Link className={styles.link} href={localizedPagePath(locale, "orders", { orderId: e.orderId })}>{t("viewOrder")}</Link>
                    )}
                  </td>
                  <td className={clsx(styles.num, e.appliedDelta >= 0 ? styles.pos : styles.neg)}>
                    {e.appliedDelta > 0 ? `+${e.appliedDelta}` : e.appliedDelta}
                    {e.appliedDelta !== e.requestedDelta && <div className={styles.muted}>{t("capped", { p0: e.requestedDelta })}</div>}
                  </td>
                  <td className={styles.num}><strong>{e.afterScore}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {ledger.hasNextPage && (
        <div className={styles.center}>
          <Button variant="secondary" loading={ledger.isFetchingNextPage} onClick={() => ledger.fetchNextPage()}>{t("more")}</Button>
        </div>
      )}
    </Card>
  );
}
