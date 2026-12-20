"use client";

import { useRef, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import RequireAuth from "@/components/layout/RequireAuth";
import { validateRegisterPasswords } from "@/components/pages/auth/authValidation";
import { Button, LoadingState, useToast } from "@/components/ui";
import { PasswordField } from "@/features/auth/PasswordField";
import { apiErrorMessage, classifyApiError } from "@/lib/api/errors";
import { localizedPagePath } from "@/lib/routes";
import { authApi } from "@/marketplace/api/authApi";
import styles from "./Settings.module.css";

export default function SecuritySettings() {
  const t = useTranslations("accountSettings");
  const validation = useTranslations("authValidation");
  const errors = useTranslations("apiErrors");
  const locale = useLocale();
  const router = useRouter();
  const toast = useToast();
  const [status, setStatus] = useState<"idle" | "saving" | "logout">("idle");
  const [error, setError] = useState("");
  const submitting = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status !== "idle" || submitting.current) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const current = String(values.get("current"));
    const password = String(values.get("password"));
    const invalid = validateRegisterPasswords(password, String(values.get("confirmation")));
    if (invalid) return setError(validation(invalid));
    if (current === password) return setError(t("differentPassword"));
    submitting.current = true;
    setStatus("saving");
    setError("");
    try {
      await authApi.changePassword(current, password);
    } catch (err) {
      setError(classifyApiError(err).code === 1020 ? t("wrongPassword") : apiErrorMessage(err, key => errors(key)));
      submitting.current = false;
      setStatus("idle");
      return;
    }
    form.reset();
    setStatus("logout");
    await authApi.logout();
    toast.show({ tone: "success", message: t("passwordSuccess") });
    router.replace(localizedPagePath(locale, "login"));
  }

  if (status === "logout") return <LoadingState />;
  return (
    <RequireAuth>
      <form onSubmit={submit}>
        <fieldset disabled={status === "saving"} className={styles.stack}>
          <div><h2>{t("password")}</h2><p className={styles.muted}>{t("passwordHint")}</p></div>
          <PasswordField name="current" label={t("current")} required autoComplete="current-password" />
          <PasswordField name="password" label={t("nextPassword")} required autoComplete="new-password" placeholder={t("minPassword")} />
          <PasswordField name="confirmation" label={t("confirmPassword")} required autoComplete="new-password" />
          {error && <p role="alert" className={styles.error}>{error}</p>}
          <div><Button variant="dark" type="submit" loading={status === "saving"}>{t("password")}</Button></div>
        </fieldset>
      </form>
    </RequireAuth>
  );
}
