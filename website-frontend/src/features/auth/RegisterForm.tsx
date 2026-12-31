"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { classifyApiError } from "@/lib/api/errors";
import { localizedPagePath } from "@/lib/routes";
import { authApi, splitFullName } from "@/marketplace/api/authApi";
import { registerSchema } from "@/features/auth/authValidation";
import { GoogleButton } from "./GoogleButton";
import { PasswordField } from "./PasswordField";
import { savePendingVerification } from "./verification";
import styles from "./Auth.module.css";

type Field = "name" | "userName" | "email" | "phone" | "password" | "confirmPassword";

interface RegisterFormProps {
  /** Dang ky xong: backend chua tu dang nhap, nen tra ten dang nhap de form dang nhap dien san. */
  onRegistered: (userName: string) => void;
  /** Backend bat buoc nhap ma email truoc khi dang nhap. */
  onVerify: () => void;
  onSwitch: () => void;
  next?: string;
}

export function RegisterForm({ onRegistered, onVerify, onSwitch, next }: RegisterFormProps) {
  const t = useTranslations("auth");
  const validation = useTranslations("authValidation");
  const locale = useLocale();
  const [values, setValues] = useState({ name: "", userName: "", email: "", phone: "", password: "", confirmPassword: "" });
  const [errors, setErrors] = useState<Partial<Record<Field | "form", string>>>({});
  const [busy, setBusy] = useState(false);

  const bind = (key: Field) => ({
    value: values[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [key]: e.target.value })),
    error: errors[key],
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const parsed = registerSchema.safeParse(values);
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      const next: typeof errors = {};
      (Object.keys(flat) as Field[]).forEach((k) => {
        const code = flat[k]?.[0];
        if (code) next[k] = validation(code);
      });
      setErrors(next);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const d = parsed.data;
      const res = await authApi.register({ ...splitFullName(d.name), userName: d.userName, email: d.email, phone: d.phone, password: d.password });
      if (res?.result?.emailVerificationRequired === true) {
        savePendingVerification({ email: d.email, userName: d.userName, requestCode: true });
        onVerify();
      } else {
        onRegistered(d.userName);
      }
    } catch (err) {
      const { kind } = classifyApiError(err);
      setErrors({ form: kind === "network" || kind === "server" ? t("errNetwork") : (err as Error)?.message || t("errGeneric") });
      setBusy(false);
    }
  };

  return (
    <div className={styles.formWrap}>
      <GoogleButton next={next} />
      <div className={styles.divider}><span>{t("or")}</span></div>
      <form onSubmit={submit} noValidate className={styles.form}>
        <Input label={t("fullName")} placeholder={t("fullNamePlaceholder")} autoFocus autoComplete="name" {...bind("name")} />
        <Input label={t("username")} hint={t("usernameHint")} autoComplete="username" {...bind("userName")} />
        <div className={styles.twoCols}>
          <Input label={t("email")} type="email" autoComplete="email" {...bind("email")} />
          <Input label={t("phone")} type="tel" placeholder="0901234567" autoComplete="tel" {...bind("phone")} />
        </div>
        <div className={styles.twoCols}>
          <PasswordField label={t("password")} hint={t("passwordHint")} autoComplete="new-password" {...bind("password")} />
          <PasswordField label={t("confirmPassword")} autoComplete="new-password" {...bind("confirmPassword")} />
        </div>
        {errors.form && <p className={styles.formError} role="alert">{errors.form}</p>}
        <Button type="submit" variant="dark" size="lg" fullWidth loading={busy}>
          {busy ? t("creating") : t("createAccount")}
        </Button>
        <p className={styles.legal}>
          {t.rich("legal", {
            terms: (chunks) => <Link href={localizedPagePath(locale, "terms")}>{chunks}</Link>,
            privacy: (chunks) => <Link href={localizedPagePath(locale, "privacy")}>{chunks}</Link>,
          })}
        </p>
      </form>
      <p className={styles.swap}>
        {t("haveAccount")}{" "}
        <button type="button" className={styles.textLink} onClick={onSwitch}>{t("signIn")}</button>
      </p>
    </div>
  );
}
