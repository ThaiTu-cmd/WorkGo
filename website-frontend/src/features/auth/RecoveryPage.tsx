"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { CheckCircle2, KeyRound, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { LoadingState } from "@/components/ui/States";
import { classifyApiError } from "@/lib/api/errors";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { authApi } from "@/marketplace/api/authApi";
import { passwordSchema } from "@/components/pages/auth/authValidation";
import { PasswordField } from "./PasswordField";
import styles from "./Auth.module.css";

const RATE_LIMITED = 1093;

/**
 * /reset-password (quen mat khau, khong can dang nhap) va /verify-email (xac minh email, can dang nhap):
 * gui ma 6 so qua email, nhap ma (+ mat khau moi khi dat lai).
 */
export default function RecoveryPage({ mode }: { mode: "reset" | "verify" }) {
  const t = useTranslations("authRecovery");
  const ui = useTranslations("authUi");
  const validation = useTranslations("authValidation");
  const locale = useLocale();
  const router = useRouter();
  const session = useSession();
  const verify = mode === "verify";

  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => setSeconds((v) => Math.max(0, v - 1)), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const request = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy || seconds) return;
    setBusy(true);
    setError("");
    try {
      const res = await authApi.requestEmailChallenge(email.trim(), verify);
      if (!res?.result?.challengeId) throw new Error("no challenge");
      setChallenge(res.result.challengeId);
      setCode("");
      setSeconds(res.result.resendAfterSeconds ?? 60);
    } catch (err) {
      setError(classifyApiError(err).code === RATE_LIMITED ? t("rateLimited") : t("unavailable"));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !challenge) return;
    if (!verify) {
      const parsed = passwordSchema.safeParse(password);
      if (!parsed.success) {
        setPasswordError(validation(parsed.error.issues[0]?.message ?? "passwordMin"));
        return;
      }
    }
    setPasswordError("");
    setBusy(true);
    setError("");
    try {
      await authApi.confirmEmailChallenge(challenge, code.trim(), password, verify);
      // Doi mat khau xong thi dang xuat de dang nhap lai bang mat khau moi.
      if (!verify) await authApi.logout();
      setDone(true);
      setPassword("");
      setCode("");
    } catch {
      setError(t("invalid"));
    } finally {
      setBusy(false);
    }
  };

  const loginHref = localizedPagePath(locale, "login");
  const icon = verify ? <MailCheck size={24} aria-hidden="true" /> : <KeyRound size={24} aria-hidden="true" />;

  const body = () => {
    if (verify && !session.ready) return <LoadingState size="inline" />;
    if (verify && !session.signedIn) {
      return (
        <>
          <p className={styles.help}>{t("verifyNeedsLogin")}</p>
          <Button size="lg" fullWidth onClick={() => router.push(`${loginHref}?next=${encodeURIComponent(localizedPagePath(locale, "email-verification"))}`)}>
            {t("login")}
          </Button>
        </>
      );
    }
    if (done) {
      return (
        <>
          <p className={styles.status} role="status"><CheckCircle2 size={20} color="var(--primary)" aria-hidden="true" />{t("done")}</p>
          <Button size="lg" fullWidth onClick={() => router.push(verify ? localizedPagePath(locale, "profile-settings") : loginHref)}>
            {verify ? t("profile") : t("login")}
          </Button>
        </>
      );
    }
    return (
      <>
        <form onSubmit={request} className={styles.form} noValidate>
          <p className={styles.help}>{t("instructions")}</p>
          {!verify && (
            <Input
              label={t("email")}
              type="email"
              size="lg"
              autoFocus
              required
              maxLength={254}
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy || !!challenge}
            />
          )}
          <Button type="submit" variant={challenge ? "secondary" : "dark"} size="lg" fullWidth loading={busy && !challenge} disabled={busy || seconds > 0 || (!verify && !email.trim())}>
            {seconds ? t("resendIn", { seconds }) : challenge ? t("resend") : t("send")}
          </Button>
        </form>
        {challenge && (
          <form onSubmit={confirm} className={styles.form} noValidate>
            <p className={styles.notice} role="status">{t("sent")}</p>
            <Input
              label={t("code")}
              className={styles.codeInput}
              size="lg"
              inputMode="numeric"
              pattern="[0-9]{6}"
              autoComplete="one-time-code"
              autoFocus
              required
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
            {!verify && (
              <PasswordField
                label={t("newPassword")}
                size="lg"
                required
                maxLength={128}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={passwordError}
              />
            )}
            <Button type="submit" variant="dark" size="lg" fullWidth loading={busy} disabled={code.length !== 6}>
              {t("confirm")}
            </Button>
          </form>
        )}
        {error && <p className={styles.formError} role="alert">{error}</p>}
        {!verify && (
          <p className={styles.help}>
            <Link href={`/${locale}/security-support`}>{ui("securitySupportLink")}</Link>
          </p>
        )}
      </>
    );
  };

  return (
    <div className={styles.center}>
      <section className={styles.card}>
        <span className={styles.cardIcon}>{icon}</span>
        <h1 className={styles.title}>{t(verify ? "verifyTitle" : "resetTitle")}</h1>
        {body()}
      </section>
    </div>
  );
}
