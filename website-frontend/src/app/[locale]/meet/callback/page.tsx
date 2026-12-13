"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { orderApi, useAuthToken } from "@/components/shell/backend";

function CallbackContent() {
  const t = useTranslations("livePreview");
  const params = useSearchParams();
  const token = useAuthToken();
  const [code] = useState(() => params.get("code") ?? "");
  const [state] = useState(() => params.get("state") ?? "");
  const [result, setResult] = useState("");
  useEffect(() => {
    window.history.replaceState(null, "", window.location.pathname);
  }, []);
  useEffect(() => {
    if (!token || !code || !state) return;
    let alive = true;
    orderApi.completeMeetAuthorization(state, code).then(response => {
      if (alive) setResult(response?.result === true ? t("authorized") : t("authorizationFailed"));
    }).catch(() => { if (alive) setResult(t("authorizationFailed")); });
    return () => { alive = false; };
  }, [token, code, state, t]);
  const appUrl = `workgo:///meet/callback?state=${encodeURIComponent(state)}&code=${encodeURIComponent(code)}`;
  return <main style={{ maxWidth: 600, margin: "64px auto", padding: 24 }}>
    <h1>{t("authorizationTitle")}</h1>
    <p role="status">{result || (code && state ? t("authorizationPending") : t("authorizationFailed"))}</p>
    {code && state && result !== t("authorized") && <a href={appUrl}>{t("continueInApp")}</a>}
  </main>;
}

export default function MeetCallbackPage() { return <Suspense fallback={null}><CallbackContent /></Suspense>; }
