"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import { localizedPagePath } from "@/lib/routes";
import { LoginForm } from "./LoginForm";
import { RegisterForm } from "./RegisterForm";

interface AuthModalProps {
  initialMode?: "login" | "register";
  onClose: () => void;
  onLoginSuccess?: () => void;
}

/** Hop thoai dang nhap / dang ky mo tu header va tu cac trang can dang nhap. */
export default function AuthModal({ initialMode = "login", onClose, onLoginSuccess }: AuthModalProps) {
  const t = useTranslations("auth");
  const router = useRouter();
  const locale = useLocale();
  const [mode, setMode] = useState(initialMode);
  const [justRegistered, setJustRegistered] = useState<string | null>(null);

  const goForgot = () => {
    onClose();
    router.push(localizedPagePath(locale, "password-reset"));
  };

  return (
    <Modal
      open
      onOpenChange={(open) => { if (!open) onClose(); }}
      size={mode === "register" ? "lg" : "md"}
      title={mode === "login" ? t("loginTitle") : t("registerTitle")}
      description={mode === "login" ? t("loginSubtitle") : t("registerSubtitle")}
    >
      {mode === "login" ? (
        <LoginForm
          key={justRegistered ?? "login"}
          initialIdentifier={justRegistered ?? ""}
          notice={justRegistered ? t("registered") : undefined}
          onSuccess={() => { onClose(); onLoginSuccess?.(); }}
          onSwitch={() => setMode("register")}
          onForgot={goForgot}
        />
      ) : (
        <RegisterForm
          onRegistered={(userName) => { setJustRegistered(userName); setMode("login"); }}
          onSwitch={() => setMode("login")}
        />
      )}
    </Modal>
  );
}
