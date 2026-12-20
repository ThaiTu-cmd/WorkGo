"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from "lucide-react";
import { useTranslations } from "next-intl";
import styles from "./Toast.module.css";

export type ToastTone = "info" | "success" | "warning" | "danger";

export interface ToastOptions {
  title?: string;
  message: string;
  tone?: ToastTone;
  /** ms before auto-dismiss; 0 keeps it until closed. Default 4500. */
  duration?: number;
}

interface ToastItem extends Required<Omit<ToastOptions, "title">> {
  id: number;
  title?: string;
}

interface ToastApi {
  show: (opts: ToastOptions) => number;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const ICONS = { info: Info, success: CheckCircle2, warning: AlertTriangle, danger: XCircle } as const;

export function ToastProvider({ children }: { children: ReactNode }) {
  const t = useTranslations("uiKit");
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((list) => list.filter((item) => item.id !== id));
  }, []);

  const show = useCallback(
    ({ title, message, tone = "info", duration = 4500 }: ToastOptions) => {
      const id = nextId.current++;
      setItems((list) => [...list.slice(-3), { id, title, message, tone, duration }]);
      if (duration > 0) window.setTimeout(() => dismiss(id), duration);
      return id;
    },
    [dismiss],
  );

  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className={styles.viewport} aria-live="polite" aria-relevant="additions">
        {items.map((item) => {
          const Icon = ICONS[item.tone];
          return (
            <div key={item.id} className={clsx(styles.toast, styles[item.tone])} role={item.tone === "danger" ? "alert" : "status"}>
              <Icon size={20} className={styles.icon} aria-hidden="true" />
              <div className={styles.text}>
                {item.title && <p className={styles.title}>{item.title}</p>}
                <p className={styles.message}>{item.message}</p>
              </div>
              <button type="button" className={styles.close} onClick={() => dismiss(item.id)} aria-label={t("close")}>
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

/** `const toast = useToast(); toast.show({ tone: "success", message: "Saved" })` */
export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
