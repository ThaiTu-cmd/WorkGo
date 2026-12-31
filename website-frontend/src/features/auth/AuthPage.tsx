"use client";

import { useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { CheckCircle2 } from "lucide-react";
import { LoadingState } from "@/components/ui/States";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { LoginForm } from "./LoginForm";
import { RegisterForm } from "./RegisterForm";
import styles from "./Auth.module.css";

/** Chi cho di tiep toi duong dan noi bo, tranh bi lua chuyen sang trang la. */
export function safeNext(next: string | undefined, fallback: string): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  return next;
}

interface AuthPageProps {
  mode: "login" | "register";
  next?: string;
  /** Ten dang nhap vua dang ky (sau khi dang ky chuyen ve /login). */
  registered?: string;
}

/** /login va /register: form ben trai, loi gioi thieu ben phai. */
export default function AuthPage({ mode, next, registered }: AuthPageProps) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const router = useRouter();
  const session = useSession();
  const target = safeNext(next, localizedPagePath(locale, "catalog"));
  const withNext = (path: string) => (next ? `${path}?next=${encodeURIComponent(next)}` : path);

  // Da dang nhap thi khong can o trang nay.
  useEffect(() => {
    if (session.ready && session.signedIn) router.replace(target);
  }, [session.ready, session.signedIn, router, target]);

  if (!session.ready || session.signedIn) return <LoadingState />;

  const goVerify = () => router.push(withNext(localizedPagePath(locale, "register-verification")));

  const isLogin = mode === "login";
  return (
    <div className={styles.split}>
      <section className={styles.formSide}>
        <div className={clsx(styles.formBox, !isLogin && styles.formBoxWide)}>
          <header className={styles.head}>
            <h1 className={styles.title}>{isLogin ? t("loginTitle") : t("registerTitle")}</h1>
            <p className={styles.subtitle}>{isLogin ? t("loginSubtitle") : t("registerSubtitle")}</p>
          </header>
          {isLogin ? (
            <LoginForm
              initialIdentifier={registered}
              // registered="" : xac nhan xong nhung khong biet ten dang nhap.
              notice={registered !== undefined ? t("registered") : undefined}
              onSuccess={() => router.replace(target)}
              onSwitch={() => router.push(withNext(localizedPagePath(locale, "register")))}
              onForgot={() => router.push(localizedPagePath(locale, "password-reset"))}
              onVerifyEmail={goVerify}
            />
          ) : (
            <RegisterForm
              onVerify={goVerify}
              onRegistered={(userName) => {
                const q = new URLSearchParams({ registered: userName });
                if (next) q.set("next", next);
                router.replace(`${localizedPagePath(locale, "login")}?${q}`);
              }}
              onSwitch={() => router.push(withNext(localizedPagePath(locale, "login")))}
            />
          )}
        </div>
      </section>
      <aside className={styles.panel} aria-label="WorkGo">
        <h2 className={styles.panelTitle}>{t("panelTitle")}</h2>
        <ul className={styles.points}>
          {(["panelEscrow", "panelVerified", "panelBoth"] as const).map((key) => (
            <li key={key}>
              <CheckCircle2 size={20} aria-hidden="true" />
              <span>{t(key)}</span>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
