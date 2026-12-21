"use client";

import { useRef, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import clsx from "clsx";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import styles from "./AdminModal.module.css";

export interface AdminModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  wide?: boolean;
  dismissible?: boolean;
}

/**
 * Centered dialog matching `docs/trungtu-fe/admin-mockup/style.css` lines 227-241:
 * - 510px default / 940px wide, 16px border radius, sticky bordered header.
 * - Prevents Radix from auto-focusing the Copy ID button with a harsh outline on open.
 */
export function AdminModal({
  open,
  onOpenChange,
  title,
  children,
  actions,
  wide = false,
  dismissible = true,
}: AdminModalProps) {
  const t = useTranslations("admin");
  const contentRef = useRef<HTMLDivElement>(null);

  const block = (event: Event) => {
    if (!dismissible) event.preventDefault();
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content
          ref={contentRef}
          tabIndex={-1}
          className={clsx(styles.dialog, wide && styles.wide)}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            contentRef.current?.focus({ preventScroll: true });
          }}
          onEscapeKeyDown={block}
          onPointerDownOutside={block}
          onInteractOutside={block}
        >
          <div className={styles.header}>
            <Dialog.Title className={styles.title}>{title}</Dialog.Title>
            <Dialog.Description className={styles.srOnly}>{title}</Dialog.Description>
            {dismissible && (
              <Dialog.Close className={styles.close} aria-label={t("common.close")} title={t("common.close")}>
                <X size={18} aria-hidden="true" />
              </Dialog.Close>
            )}
          </div>
          <div className={styles.body}>
            {children}
            {actions && <div className={styles.actions}>{actions}</div>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
