"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { AlertCircle, CheckCircle2, Video } from "lucide-react";
import { Button, Card, Spinner } from "@/components/ui";
import { useSiteNav } from "@/components/layout/SiteNav";
import { orderApi, useAuthToken } from "@/components/shell/backend";
import styles from "@/features/help/HelpPage.module.css";

function MeetCallbackContent() {
  const t = useTranslations("livePreview");
  const th = useTranslations("help");
  const locale = useLocale();
  const { openAuth } = useSiteNav();
  const params = useSearchParams();
  const token = useAuthToken();
  const [code] = useState(() => params.get("code") ?? "");
  const [state] = useState(() => params.get("state") ?? "");
  const [status, setStatus] = useState<"pending" | "authorized" | "failed">(() =>
    code && state ? "pending" : "failed",
  );

  useEffect(() => {
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);

  useEffect(() => {
    if (!token || !code || !state) return;
    let alive = true;
    orderApi
      .completeMeetAuthorization(state, code)
      .then((response) => {
        if (alive) setStatus(response?.result === true ? "authorized" : "failed");
      })
      .catch(() => {
        if (alive) setStatus("failed");
      });
    return () => {
      alive = false;
    };
  }, [token, code, state]);

  const appUrl = `workgo:///meet/callback?state=${encodeURIComponent(state)}&code=${encodeURIComponent(code)}`;
  const hasParams = Boolean(code && state);

  return (
    <div className={clsx("wg-container", styles.narrow)}>
      <Card padding="lg">
        <div className={styles.statusCard}>
          <div
            className={clsx(styles.statusIcon, status === "failed" && styles.statusIconDanger)}
            aria-hidden="true"
          >
            {status === "authorized" ? (
              <CheckCircle2 size={24} />
            ) : status === "failed" ? (
              <AlertCircle size={24} />
            ) : (
              <Video size={24} />
            )}
          </div>

          <h1 className={styles.title}>{t("authorizationTitle")}</h1>

          <div
            className={clsx(styles.alert, status === "failed" && styles.alertDanger)}
            role="status"
            aria-live="polite"
          >
            {status === "authorized" ? (
              t("authorized")
            ) : status === "failed" ? (
              t("authorizationFailed")
            ) : !token ? (
              th("meetSignInHint")
            ) : (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-2)" }}>
                <Spinner size={16} label="" />
                {t("authorizationPending")}
              </span>
            )}
          </div>

          <div className={styles.bottomNavActions}>
            {hasParams && !token && (
              <Button type="button" variant="dark" onClick={() => openAuth("login")}>
                {th("meetGoLogin")}
              </Button>
            )}
            {hasParams && status !== "authorized" && (
              <a href={appUrl} className={clsx(styles.linkButton, styles.linkSecondary)}>
                {t("continueInApp")}
              </a>
            )}
            <Link
              href={`/${locale}`}
              className={clsx(styles.linkButton, status === "authorized" ? styles.linkPrimary : styles.linkSecondary)}
            >
              {th("backHome")}
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}

export default function MeetCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className={clsx("wg-container", styles.narrow)}>
          <Card padding="lg">
            <Spinner />
          </Card>
        </div>
      }
    >
      <MeetCallbackContent />
    </Suspense>
  );
}
