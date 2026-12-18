"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { KeyRound, Loader2 } from "lucide-react";
import { ApiError, authApi, decodeToken, useAuthToken } from "@/components/shell/backend";
import PasswordInput from "@/components/pages/auth/PasswordInput";
import { cx, errorMessage } from "./ui";
import styles from "./admin.module.css";

export function isReauthRequiredError(err: unknown): boolean {
  if (err instanceof ApiError && err.code === 1034) return true;
  return Boolean(err && typeof err === "object" && "code" in err && (err as { code?: unknown }).code === 1034);
}

export type ReauthDialogProps = {
  open: boolean;
  onReauthenticated: () => void | Promise<void>;
  onCancel: () => void;
};

export default function ReauthDialog({ open, onReauthenticated, onCancel }: ReauthDialogProps) {
  const t = useTranslations("adminOperations");
  const authTr = useTranslations("authUi");
  const token = useAuthToken() as string | null;
  const currentUserName = (decodeToken(token)?.sub as string | undefined) ?? "";

  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUserName || !password || busy) return;
    setBusy(true);
    setError(null);
    try {
      await authApi.reauthenticate(currentUserName, password);
      setPassword("");
      await onReauthenticated();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError(t("reauthInvalidPassword"));
      } else if (err instanceof ApiError && err.code === "ACCOUNT_MISMATCH") {
        setError(t("reauthMismatchAccount"));
      } else {
        setError(errorMessage(err, t));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={styles.dialogBackdrop}
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onCancel()}
    >
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-reauth-title"
      >
        <div className={styles.reauthHeader}>
          <span className={styles.reauthIcon}>
            <KeyRound size={18} aria-hidden="true" />
          </span>
          <h2 id="admin-reauth-title" className={styles.dialogTitle}>
            {t("reauthTitle")}
          </h2>
        </div>
        <p className={styles.dialogBody}>
          {t("reauthDesc", { userName: currentUserName || "—" })}
        </p>
        <form className={styles.form} onSubmit={submit} style={{ marginTop: 16 }}>
          <label className={styles.field}>
            {t("reauthAccount")}
            <input value={currentUserName} readOnly autoComplete="username" />
          </label>
          <label className={styles.field}>
            {t("reauthPassword")}
            <PasswordInput
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              autoFocus
              disabled={busy}
              showLabel={authTr("showPassword")}
              hideLabel={authTr("hidePassword")}
            />
          </label>
          {error && <p className={styles.stateError} role="alert">{error}</p>}
          <div className={styles.dialogActions}>
            <button type="button" className={styles.btn} onClick={onCancel} disabled={busy}>
              {t("cancel")}
            </button>
            <button
              type="submit"
              className={cx(styles.btn, styles.btnPrimary)}
              disabled={busy || !password || !currentUserName}
            >
              {busy && <Loader2 size={14} className={styles.spin} />}
              {t("reauthConfirm")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
