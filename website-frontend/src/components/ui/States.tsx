"use client";

import type { ReactNode } from "react";
import clsx from "clsx";
import { Inbox, WifiOff, AlertCircle, RotateCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "./Button";
import { Spinner } from "./Spinner";
import styles from "./States.module.css";

interface StateBaseProps {
  title?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  /** "page" fills a section with generous spacing; "inline" fits inside a card. */
  size?: "page" | "inline";
  className?: string;
}

export interface EmptyStateProps extends StateBaseProps {
  /** Primary call to action, usually a <Button>. */
  action?: ReactNode;
}

/** Nothing to show yet: say why and what to do next. */
export function EmptyState({ title, description, icon, action, size = "page", className }: EmptyStateProps) {
  const t = useTranslations("uiKit");
  return (
    <div className={clsx(styles.state, styles[size], className)}>
      <span className={styles.icon}>{icon ?? <Inbox size={28} strokeWidth={1.75} />}</span>
      <h3 className={styles.title}>{title ?? t("emptyTitle")}</h3>
      {description && <p className={styles.description}>{description}</p>}
      {action && <div className={styles.actions}>{action}</div>}
    </div>
  );
}

export interface ErrorStateProps extends StateBaseProps {
  onRetry?: () => void;
  retrying?: boolean;
  /** Network failure gets its own icon and copy. */
  offline?: boolean;
  action?: ReactNode;
}

/** Something failed: plain-language message + retry. */
export function ErrorState({
  title,
  description,
  icon,
  onRetry,
  retrying,
  offline,
  action,
  size = "page",
  className,
}: ErrorStateProps) {
  const t = useTranslations("uiKit");
  return (
    <div className={clsx(styles.state, styles[size], className)} role="alert">
      <span className={clsx(styles.icon, styles.iconDanger)}>
        {icon ?? (offline ? <WifiOff size={28} strokeWidth={1.75} /> : <AlertCircle size={28} strokeWidth={1.75} />)}
      </span>
      <h3 className={styles.title}>{title ?? (offline ? t("offlineTitle") : t("errorTitle"))}</h3>
      <p className={styles.description}>{description ?? (offline ? t("offlineDescription") : t("errorDescription"))}</p>
      {(onRetry || action) && (
        <div className={styles.actions}>
          {onRetry && (
            <Button variant="secondary" onClick={onRetry} loading={retrying} leftIcon={<RotateCw size={16} />}>
              {t("retry")}
            </Button>
          )}
          {action}
        </div>
      )}
    </div>
  );
}

export interface LoadingStateProps {
  label?: ReactNode;
  size?: "page" | "inline";
  className?: string;
}

/** Spinner + short label, for when a skeleton of the real layout is overkill. */
export function LoadingState({ label, size = "page", className }: LoadingStateProps) {
  const t = useTranslations("uiKit");
  return (
    <div className={clsx(styles.state, styles[size], className)} aria-busy="true">
      <Spinner size={size === "page" ? 28 : 22} label="" />
      <p className={styles.description} role="status">{label ?? t("loading")}</p>
    </div>
  );
}
