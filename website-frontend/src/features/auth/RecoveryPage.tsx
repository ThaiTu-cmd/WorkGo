"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { CheckCircle2, KeyRound, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { LoadingState } from "@/components/ui/States";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { authApi } from "@/marketplace/api/authApi";
import { passwordSchema } from "@/features/auth/authValidation";
import { safeNext } from "./AuthPage";
import { PasswordField } from "./PasswordField";
import {
  clearPendingVerification, codeErrorKey, readPendingVerification, savePendingVerification, type CodeErrorKey,
} from "./verification";
import styles from "./Auth.module.css";

type Props = { mode: "reset" | "verify" | "register"; next?: string };

/**
 * /reset-password (quen mat khau, khong can dang nhap), /verify-email (xac minh email, can dang nhap)
 * va /register/verify (xac nhan email sau khi dang ky): gui ma 6 so qua email, nhap ma (+ mat khau moi khi dat lai).
 */
export default function RecoveryPage(props: Props) {
  const session = useSession();
  // Buoc dang ky doc sessionStorage nen chi dung form sau khi da o trinh duyet.
  if (props.mode === "register" && !session.ready) return <LoadingState />;
  return <Recovery key={props.mode} {...props} />;
}

function Recovery({ mode, next }: Props) {
  const t = useTranslations("authRecovery");
  const ui = useTranslations("authUi");
  const validation = useTranslations("authValidation");
  const locale = useLocale();
  const router = useRouter();
  const session = useSession();
  const verify = mode === "verify";
  const register = mode === "register";
  const reset = mode === "reset";

  const [pending] = useState(() => (register ? readPendingVerification() : null));
  const [email, setEmail] = useState(pending?.email ?? "");
  // Email da biet tu buoc truoc thi chi hien thi, khong bat nhap lai.
  const [editing, setEditing] = useState(!pending?.email);
  const userName = useRef(pending?.userName);
  const autoSend = !!(pending?.requestCode && pending.email);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState<string | null>(pending?.challengeId ?? null);
  const [seconds, setSeconds] = useState(pending?.resendIn ?? 0);
  const [busy, setBusy] = useState(autoSend);
  const [error, setError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => setSeconds((v) => Math.max(0, v - 1)), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const errorText = (key: CodeErrorKey) => t(key);

  const send = () => {
    const address = email.trim();
    return (register ? authApi.requestRegistrationCode(address) : authApi.requestEmailChallenge(address, verify))
      .then((res) => {
        const id = res?.result?.challengeId;
        if (!id) throw new Error("no challenge");
        const wait = res.result.resendAfterSeconds ?? 60;
        setChallenge(id);
        setCode("");
        setSeconds(wait);
        if (register) {
          savePendingVerification({ email: address, userName: userName.current, challengeId: id, resendAt: Date.now() + wait * 1000 });
        }
      })
      .catch((err) => {
        const key = codeErrorKey(err);
        setError(errorText(key === "invalid" ? "unavailable" : key));
      })
      .finally(() => setBusy(false));
  };

  // Vua dang ky xong: tu gui ma 1 lan. Xoa co truoc khi gui vi strict mode chay effect 2 lan.
  useEffect(() => {
    const saved = register ? readPendingVerification() : null;
    if (!saved?.requestCode || !saved.email) return;
    savePendingVerification({ email: saved.email, userName: saved.userName });
    void send();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const request = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy || seconds) return;
    setBusy(true);
    setError("");
    await send();
  };

  const changeEmail = () => {
    userName.current = undefined;
    setEditing(true);
    setChallenge(null);
    setSeconds(0);
    setCode("");
    setError("");
  };

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !challenge) return;
    if (reset) {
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
      if (register) {
        await authApi.confirmRegistrationCode(challenge, code.trim());
        clearPendingVerification();
        const q = new URLSearchParams({ registered: userName.current ?? "" });
        if (next) q.set("next", safeNext(next, localizedPagePath(locale, "catalog")));
        router.replace(`${loginHref}?${q}`);
        return;
      }
      await authApi.confirmEmailChallenge(challenge, code.trim(), password, verify);
      // Doi mat khau xong thi dang xuat de dang nhap lai bang mat khau moi.
      if (reset) await authApi.logout();
      setDone(true);
      setPassword("");
      setCode("");
    } catch (err) {
      const key = codeErrorKey(err);
      setError(register && key === "invalid" ? t("invalidCode") : errorText(key));
    } finally {
      setBusy(false);
    }
  };

  const loginHref = localizedPagePath(locale, "login");
  const icon = !reset ? <MailCheck size={24} aria-hidden="true" /> : <KeyRound size={24} aria-hidden="true" />;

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
          {register && !editing && <p className={styles.status}>{email}</p>}
          {(reset || (register && editing)) && (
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
        {!verify && (register ? !editing || !!challenge : !!challenge) && (
          <p className={styles.help}>
            <button type="button" className={styles.textLink} onClick={changeEmail} disabled={busy}>{t("changeEmail")}</button>
          </p>
        )}
        {challenge && (
          <form onSubmit={confirm} className={styles.form} noValidate>
            <p className={styles.notice} role="status">{register ? t("sentTo", { email: email.trim() }) : t("sent")}</p>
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
            {reset && (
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
        {register && (
          <p className={styles.help}>
            {t("wrongEmail")}{" "}
            <Link href={`${localizedPagePath(locale, "register")}${next ? `?next=${encodeURIComponent(next)}` : ""}`}>{t("backToRegister")}</Link>
          </p>
        )}
        {reset && (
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
        <h1 className={styles.title}>{t(reset ? "resetTitle" : "verifyTitle")}</h1>
        {body()}
      </section>
    </div>
  );
}
