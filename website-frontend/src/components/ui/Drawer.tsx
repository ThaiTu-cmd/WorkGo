"use client";

import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import clsx from "clsx";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import styles from "./Drawer.module.css";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  /** Block outside click / Esc dismissal (e.g. while a nested confirm dialog is open or busy). */
  dismissible?: boolean;
  closeLabel?: string;
  className?: string;
}

/** Accessible right-edge slide-over panel built on Radix Dialog. */
export function Drawer({
  open,
  onClose,
  title,
  description,
  footer,
  children,
  size = "md",
  dismissible = true,
  closeLabel,
  className,
}: DrawerProps) {
  const t = useTranslations("uiKit");

  const blockIfLocked = (e: Event) => {
    if (!dismissible) e.preventDefault();
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && dismissible) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content
          className={clsx(styles.content, styles[size], className)}
          onEscapeKeyDown={blockIfLocked}
          onPointerDownOutside={blockIfLocked}
          onInteractOutside={blockIfLocked}
        >
          <div className={styles.header}>
            <div className={styles.headerText}>
              <Dialog.Title className={styles.title}>{title}</Dialog.Title>
              {description ? (
                <Dialog.Description className={styles.description}>{description}</Dialog.Description>
              ) : (
                <Dialog.Description className={styles.srOnly}>{title}</Dialog.Description>
              )}
            </div>
            <button
              type="button"
              className={styles.close}
              onClick={onClose}
              aria-label={closeLabel ?? t("close")}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <div className={styles.body}>{children}</div>
          {footer && <div className={styles.footer}>{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
