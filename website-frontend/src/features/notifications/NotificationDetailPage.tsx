"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton, SkeletonText } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import RequireAuth from "@/components/layout/RequireAuth";
import PrivateAttachments from "@/components/common/PrivateAttachments";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDateTime, formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import axiosClient from "@/marketplace/api/axiosClient";
import styles from "./Notifications.module.css";

// Ban ghi ma thong bao tro toi nhung chua co trang rieng: de xuat, bao cao vi pham, lenh rut tien, che tai.
const ENDPOINTS: Record<string, [path: string, idField: string]> = {
  PROPOSAL: ["/job/proposals/", "proposalId"],
  REPORT: ["/trust/reports/", "reportId"],
  PAYOUT: ["/payment/wallet/payouts/", "payoutId"],
  SANCTION: ["/identity/sanctions/", "id"],
};

const TEXT_FIELDS = ["reason", "description", "message", "resolutionNote", "scope"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SUCCESS = new Set(["ACCEPTED", "RESOLVED", "PAID", "ACTIVE"]);
const DANGER = new Set(["REJECTED", "FAILED", "REVOKED"]);
const WARNING = new Set(["PENDING", "REVIEWING", "REQUESTED", "PROCESSING", "UNKNOWN"]);
const statusTone = (s: string): BadgeTone => (SUCCESS.has(s) ? "success" : DANGER.has(s) ? "danger" : WARNING.has(s) ? "warning" : "neutral");

type Record_ = Record<string, unknown>;

/** /notifications/[type]/[id]: xem ban ghi ma mot thong bao tro toi. */
export default function NotificationDetailPage({ referenceType, referenceId }: { referenceType: string; referenceId: string }) {
  return (
    <RequireAuth>
      <DetailContent referenceType={referenceType} referenceId={referenceId} />
    </RequireAuth>
  );
}

function DetailContent({ referenceType, referenceId }: { referenceType: string; referenceId: string }) {
  const t = useTranslations("notificationDetail");
  const locale = useLocale();
  const { signedIn } = useSession();
  const endpoint = ENDPOINTS[referenceType];
  const listHref = localizedPagePath(locale, "notifications");

  const query = useQuery({
    queryKey: ["notifications", "reference", referenceType, referenceId],
    enabled: signedIn && !!endpoint,
    queryFn: async () => {
      const [path, idField] = endpoint;
      const res = (await axiosClient.get(path + encodeURIComponent(referenceId))) as { result?: Record_ };
      // Chi nhan ban ghi dung ma da hoi: tranh hien nham ban ghi khac.
      if (res?.result?.[idField] !== referenceId) throw new Error("Invalid reference receipt");
      return res.result;
    },
  });

  const back = (
    <Link href={listHref} className={styles.back}><ArrowLeft size={16} aria-hidden="true" />{t("back")}</Link>
  );

  if (!endpoint) {
    return (
      <div className={`wg-container ${styles.page}`}>
        <div className={styles.column}>
          {back}
          <EmptyState size="inline" title={t("unavailableTitle")} description={t("unavailable")} />
        </div>
      </div>
    );
  }

  const data = query.data;
  const status = data ? String(data.status ?? (data.revokedAt ? "REVOKED" : "ACTIVE")) : "";
  const amount = data ? (data.amount ?? data.price) : null;

  return (
    <div className={`wg-container ${styles.page}`}>
      <div className={styles.column}>
        {back}
        <header className={styles.head}>
          <h1 className={styles.title}>{t(referenceType)}</h1>
          {data && <Badge tone={statusTone(status)} dot>{t.has(`status_${status}`) ? t(`status_${status}`) : status}</Badge>}
        </header>

        {query.isPending ? (
          <Card><Skeleton width="40%" height={16} /><SkeletonText lines={4} /></Card>
        ) : query.isError || !data ? (
          <ApiErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isRefetching} size="inline" />
        ) : (
          <>
            <Card>
              <dl className={styles.facts}>
                <div><dt>{t("reference")}</dt><dd className={styles.mono}>{referenceId}</dd></div>
                {typeof data.createdAt === "string" && <div><dt>{t("createdAt")}</dt><dd>{formatDateTime(data.createdAt, locale)}</dd></div>}
                {amount != null && amount !== "" && <div><dt>{t("amount")}</dt><dd>{formatVnd(Number(amount), locale)}</dd></div>}
                {TEXT_FIELDS.map((key) =>
                  typeof data[key] === "string" && data[key] ? <div key={key}><dt>{t(key)}</dt><dd className={styles.pre}>{String(data[key])}</dd></div> : null,
                )}
              </dl>
              {typeof data.jobId === "string" && (
                <Button asChild variant="secondary" className={styles.cardAction}>
                  <Link href={localizedPagePath(locale, "job-detail", { jobId: data.jobId })}>{t("openJob")}</Link>
                </Button>
              )}
            </Card>
            {UUID.test(referenceId) && (referenceType === "REPORT" || referenceType === "SANCTION") && (
              <Card>
                <PrivateAttachments
                  kind={referenceType === "REPORT" ? "report" : "sanction"}
                  id={referenceId}
                  canUpload={referenceType === "REPORT" && ["PENDING", "REVIEWING"].includes(status)}
                />
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
}
