"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { localizedPagePath } from "@/lib/routes";
import { completeGoogleLogin } from "@/marketplace/api/googleLogin";
import { safeNext } from "./AuthPage";
import styles from "./Auth.module.css";

/** /auth/google/callback: doi ma Google tra ve lay phien dang nhap, roi vao trang next (neu co) hoac danh sach dich vu. */
export default function GoogleCallbackPage() {
  const t = useTranslations("authRecovery");
  const locale = useLocale();
  const router = useRouter();
  const started = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const search = window.location.search;
    // Xoa ma khoi thanh dia chi ngay, tranh lo ra lich su trinh duyet.
    window.history.replaceState({}, "", window.location.pathname);
    completeGoogleLogin(search)
      .then((next) => router.replace(safeNext(next, localizedPagePath(locale, "catalog"))))
      .catch((err: Error) => setError(err.message === "accountExists" ? "accountExists" : "googleRejected"));
  }, [router, locale]);

  return (
    <div className={styles.center}>
      <section className={styles.card}>
        {error ? (
          <>
            <span className={styles.cardIcon}><AlertCircle size={24} aria-hidden="true" /></span>
            <p role="alert" className={styles.help}>{t(error)}</p>
            <Button size="lg" fullWidth onClick={() => router.push(localizedPagePath(locale, "login"))}>{t("login")}</Button>
          </>
        ) : (
          <p role="status" className={styles.status}><Spinner />{t("googleWaiting")}</p>
        )}
      </section>
    </div>
  );
}
