"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations , useTranslations as useUiCopy } from "next-intl";
import { BadgeCheck, FileCheck2, Hourglass, Users, type LucideIcon } from "lucide-react";
import { adminApi, useAuthToken } from "@/components/shell/backend";
import { canAccessAdminPath } from "@/components/admin/adminPolicy";
import { adminHref } from "@/components/admin/adminNav";
import { Notice, PageHeader, errorMessage } from "@/components/admin/ui";
import styles from "@/components/admin/admin.module.css";

type Stat = { key: string; icon: LucideIcon; path: string; status?: string; load: () => Promise<{ result?: { totalElements?: number } }> };

const STATS: Stat[] = [
  { key: "inputSupport",  icon: Hourglass,
    path: "order-support", load: () => adminApi.listInputSupport(0) },
  { key: "revisionSupport",  icon: FileCheck2,
    path: "order-support", load: () => adminApi.listRevisionSupport(0) },
  {
    key: "pendingProviders",
    icon: Hourglass,
    path: "providers",
    status: "PENDING",
    load: () => adminApi.listProviders({ status: "PENDING", size: 1 }),
  },
  {
    key: "verifiedProviders",
    icon: BadgeCheck,
    path: "providers",
    status: "VERIFIED",
    load: () => adminApi.listProviders({ status: "VERIFIED", size: 1 }),
  },
  {
    key: "pendingDocs",
    icon: FileCheck2,
    path: "verifications",
    load: () => adminApi.listVerifications({ status: "PENDING", size: 1 }),
  },
  {
    key: "users",
    icon: Users,
    path: "users",
    load: () => adminApi.listUsers({ size: 1 }),
  },
];

export default function AdminDashboardPage() {
  const uiCopy = useUiCopy('ui');

  const t = useTranslations("adminOperations");
  const token = useAuthToken();
  const stats = useMemo(() => STATS.filter(item => canAccessAdminPath(token, item.path)), [token]);
  const { locale = "vi" } = useParams<{ locale: string }>() ?? {};
  const [values, setValues] = useState<Record<string, number | null>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.allSettled(stats.map((s) => s.load())).then((results) => {
      if (!alive) return;
      const next: Record<string, number | null> = {};
      results.forEach((r, i) => {
        next[stats[i].key] = r.status === "fulfilled" ? (r.value?.result?.totalElements ?? 0) : null;
      });
      setValues(next);
      const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
      setError(failed ? errorMessage(failed.reason, t) : null);
    });
    return () => {
      alive = false;
    };
  }, [stats, t]);

  return (
    <>
      <PageHeader title={uiCopy('c120adc28a8')} sub={uiCopy('c5346e137db')} />
      {error && <Notice tone="error">{uiCopy('c185aceca85')}{" "}{error}</Notice>}
      <div className={styles.stats}>
        {stats.map((s) => {
          const v = values[s.key];
          return (
            <Link key={s.key} href={`${adminHref(locale, s.path)}${s.status ? `?status=${s.status}` : ""}`} className={`${styles.card} ${styles.stat}`}>
              <span className={styles.statLabel}>
                <s.icon size={16} aria-hidden="true" /> {t(s.key + "Stat")}
              </span>
              <span className={styles.statValue}>{v === undefined ? "…" : v === null ? "—" : v}</span>
              <span className={styles.statHint}>{t(s.key + "Hint")}</span>
            </Link>
          );
        })}
      </div>
      <div className={`${styles.card} ${styles.cardPad}`}>
        <h2 className={styles.dialogTitle}>{uiCopy('c0bd9e52ccd')}</h2>
        <ol className={styles.dialogBody} style={{ paddingLeft: 18, listStyle: "decimal" }}>
          <li>{uiCopy('c3d56566fd5')}</li>
          <li>{uiCopy('c4c1a75c2eb')}</li>
          <li>{uiCopy('c197806b5f5')}</li>
        </ol>
      </div>
    </>
  );
}
