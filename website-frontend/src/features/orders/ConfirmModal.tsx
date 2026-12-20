"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button, type ButtonVariant } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

/** Hop xac nhan dung chung cho cac thao tac khong hoan tac duoc (nghiem thu, huy...). */
export default function ConfirmModal({ open, onOpenChange, title, description, confirmLabel, variant = "primary", busy, error, onConfirm, children }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel: ReactNode;
  variant?: ButtonVariant;
  busy?: boolean;
  error?: ReactNode;
  onConfirm: () => void;
  children?: ReactNode;
}) {
  const t = useTranslations("orders");
  return (
    <Modal
      open={open}
      onOpenChange={(v) => !busy && onOpenChange(v)}
      title={title}
      description={description}
      size="sm"
      dismissible={!busy}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={() => onOpenChange(false)}>{t("cancelAction")}</Button>
          <Button variant={variant} loading={busy} onClick={onConfirm}>{confirmLabel}</Button>
        </>
      }
    >
      {children}
      {error && <p role="alert" style={{ margin: 0, color: "var(--danger)", fontSize: "var(--text-sm)" }}>{error}</p>}
    </Modal>
  );
}
