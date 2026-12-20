"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { classifyApiError } from "@/lib/api/errors";
import { authApi } from "@/marketplace/api/authApi";
import { loginSchema } from "@/components/pages/auth/authValidation";
import { GoogleButton } from "./GoogleButton";
import { PasswordField } from "./PasswordField";
import styles from "./Auth.module.css";

interface LoginFormProps {
  onSuccess: () => void;
  onSwitch: () => void;
  onForgot: () => void;
  /** Dien san ten dang nhap, vd. vua dang ky xong. */
  initialIdentifier?: string;
  /** Dong thong bao phia tren form (vd. "Tao tai khoan xong, dang nhap de tiep tuc"). */
  notice?: string;
  autoFocus?: boolean;
}

export function LoginForm({ onSuccess, onSwitch, onForgot, initialIdentifier = "", notice, autoFocus = true }: LoginFormProps) {
  const t = useTranslations("auth");
  const validation = useTranslations("authValidation");
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ identifier?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const parsed = loginSchema.safeParse({ userName: identifier, password });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setErrors({
        identifier: flat.userName?.[0] && validation(flat.userName[0]),
        password: flat.password?.[0] && validation(flat.password[0]),
      });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await authApi.login(parsed.data.userName.trim(), parsed.data.password);
      onSuccess();
    } catch (err) {
      const { kind } = classifyApiError(err);
      const message =
        kind === "unauthorized" || kind === "validation" || kind === "notFound" ? t("errWrong")
        : kind === "network" || kind === "server" ? t("errNetwork")
        : (err as Error)?.message || t("errGeneric");
      setErrors({ form: message });
      setBusy(false);
    }
  };

  return (
    <div className={styles.formWrap}>
      {notice && <p className={styles.notice} role="status">{notice}</p>}
      <form onSubmit={submit} noValidate className={styles.form}>
        <Input
          label={t("identifier")}
          placeholder={t("identifierPlaceholder")}
          size="lg"
          autoFocus={autoFocus && !initialIdentifier}
          autoComplete="username"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          error={errors.identifier}
        />
        <PasswordField
          label={t("password")}
          placeholder={t("passwordPlaceholder")}
          size="lg"
          autoFocus={autoFocus && !!initialIdentifier}
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <div className={styles.rowEnd}>
          <button type="button" className={styles.textLink} onClick={onForgot}>{t("forgot")}</button>
        </div>
        {errors.form && <p className={styles.formError} role="alert">{errors.form}</p>}
        <Button type="submit" variant="dark" size="lg" fullWidth loading={busy}>
          {busy ? t("signingIn") : t("signIn")}
        </Button>
      </form>
      <div className={styles.divider}><span>{t("or")}</span></div>
      <GoogleButton />
      <p className={styles.swap}>
        {t("noAccount")}{" "}
        <button type="button" className={styles.textLink} onClick={onSwitch}>{t("join")}</button>
      </p>
    </div>
  );
}
