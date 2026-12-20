"use client";

import { useCallback, useEffect, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Inbox,
  Loader2,
  X,
  type LucideIcon,
} from "lucide-react";
import { ApiError } from "@/components/shell/backend";
import { formatActorLabel, useActorDirectory, type AdminActorSummary } from "./useActorDirectory";
import styles from "./admin.module.css";

export type { AdminActorSummary };

export const cx = (...names: Array<string | false | null | undefined>) =>
  names.filter(Boolean).join(" ");

export function AdminTable({
  headers,
  children,
  list,
  paginate = true,
}: {
  headers: string[];
  children: ReactNode;
  list: ReturnType<typeof useAdminList<unknown>>;
  paginate?: boolean;
}) {
  return (
    <div className={styles.card}>
      <ListState loading={list.loading} error={list.error} empty={!list.items.length} onRetry={list.reload} />
      {!list.loading && !list.error && list.items.length > 0 && <>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr>{headers.map((header) => <th scope="col" key={header}>{header}</th>)}</tr></thead>
            <tbody>{children}</tbody>
          </table>
        </div>
        {paginate && <Pagination page={list.page} totalPages={list.totalPages} totalElements={list.totalElements} onChange={list.setPage} />}
      </>}
    </div>
  );
}

export function errorMessage(err: unknown, t: (key: "forbidden" | "failedRequest") => string): string {
  if (err instanceof ApiError && err.status === 403) {
    return t("forbidden");
  }
  return err instanceof Error ? err.message : t("failedRequest");
}

export function formatDate(value?: string | null, locale = "vi-VN"): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString(locale, { dateStyle: "short", timeStyle: "short" });
}

export function formatMoney(locale: string, amount?: number, currency = "VND") {
  if (amount == null) return "—";
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);
}

export function downloadAdminFile(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function shortId(id?: string | null): string {
  return id ? `${id.slice(0, 8)}…` : "—";
}

// ---------- Status ----------

export const STATUS_LABEL = Object.fromEntries(["PENDING", "VERIFIED", "REJECTED", "SUSPENDED", "ACTIVE", "DISABLE"].map(status => [status, status]));

const STATUS_TONE: Record<string, string> = {
  PENDING: styles.badgeWarning,
  VERIFIED: styles.badgeSuccess,
  ACTIVE: styles.badgeSuccess,
  REJECTED: styles.badgeDanger,
  DISABLE: styles.badgeDanger,
  SUSPENDED: styles.badgeInfo,
};

export function StatusBadge({ status }: { status?: string | null }) {
  const t = useTranslations("adminOperations");
  if (!status) return <span className={styles.badge}>—</span>;
  return <span className={cx(styles.badge, STATUS_TONE[status])}>{status in STATUS_LABEL ? t("status" + status) : status}</span>;
}

// Mirrors identity-service VerificationStatus.canTransitionTo.
export const VERIFICATION_TRANSITIONS: Record<string, string[]> = {
  PENDING: ["VERIFIED", "REJECTED"],
  VERIFIED: ["SUSPENDED"],
  REJECTED: ["SUSPENDED"],
  SUSPENDED: ["VERIFIED", "REJECTED"],
};

export const VERIFICATION_STATUSES = ["PENDING", "VERIFIED", "REJECTED", "SUSPENDED"];

export function StatusTabs({
  value,
  options,
  onChange,
}: {
  value: string;
  options: string[];
  onChange: (next: string) => void;
}) {
  const t = useTranslations("adminOperations");
  return (
    <div className={styles.tabs} role="tablist">
      {options.map((s) => (
        <button
          key={s}
          type="button"
          role="tab"
          aria-selected={s === value}
          className={cx(styles.tab, s === value && styles.tabActive)}
          onClick={() => onChange(s)}
        >
          {s in STATUS_LABEL ? t("status" + s) : s}
        </button>
      ))}
    </div>
  );
}

// ---------- Layout bits ----------

export function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className={styles.pageHeader}>
      <div>
        <h1 className={styles.pageTitle}>{title}</h1>
        {sub && <p className={styles.pageSub}>{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function Notice({ tone, children }: { tone?: "success" | "error"; children: ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cx(styles.notice, tone === "success" && styles.noticeSuccess, tone === "error" && styles.noticeError)}
    >
      {children}
    </div>
  );
}

export function ListState({
  loading,
  error,
  empty,
  onRetry,
}: {
  loading: boolean;
  error: string | null;
  empty: boolean;
  onRetry?: () => void;
}) {
  const t = useTranslations("adminOperations");
  if (loading) {
    return (
      <div className={styles.state}>
        <Loader2 className={styles.spin} size={22} /> {t("loading")}
      </div>
    );
  }
  if (error) {
    return (
      <div className={cx(styles.state, styles.stateError)}>
        <AlertCircle size={22} />
        {error}
        {onRetry && (
          <button type="button" className={styles.btn} onClick={onRetry}>
            {t("retry")}
          </button>
        )}
      </div>
    );
  }
  if (empty) {
    return (
      <div className={styles.state}>
        <Inbox size={22} /> {t("empty")}
      </div>
    );
  }
  return null;
}

export function Pagination({
  page,
  totalPages,
  totalElements,
  onChange,
}: {
  page: number;
  totalPages: number;
  totalElements: number;
  onChange: (page: number) => void;
}) {
  const t = useTranslations("adminOperations");
  return (
    <div className={styles.pagination}>
      <span>
        {t("pagination", { p0: totalElements, p1: totalPages ? page + 1 : 0, p2: totalPages })}
      </span>
      <div className={styles.paginationButtons}>
        <button
          type="button"
          className={styles.btn}
          disabled={page <= 0}
          onClick={() => onChange(page - 1)}
          aria-label={t("previousPage")}
        >
          <ChevronLeft size={16} />
        </button>
        <button
          type="button"
          className={styles.btn}
          disabled={page + 1 >= totalPages}
          onClick={() => onChange(page + 1)}
          aria-label={t("nextPage")}
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  danger,
  busy,
  disabled,
  onConfirm,
  onCancel,
}: {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  disabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("adminOperations");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return (
    <div className={styles.dialogBackdrop} onMouseDown={(e) => e.target === e.currentTarget && !busy && onCancel()}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="admin-dialog-title">
        <h2 id="admin-dialog-title" className={styles.dialogTitle}>
          {title}
        </h2>
        <div className={styles.dialogBody}>{body}</div>
        <div className={styles.dialogActions}>
          <button type="button" className={styles.btn} onClick={onCancel} disabled={busy}>
            {t("cancel")}
          </button>
          <button
            type="button"
            className={cx(styles.btn, danger ? styles.btnDangerSolid : styles.btnPrimary)}
            onClick={onConfirm}
            disabled={busy || disabled}
            autoFocus
          >
            {busy && <Loader2 size={14} className={styles.spin} />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------- V2 Shared Primitives ----------

export function ReadOnlyBanner({ text }: { text?: string }) {
  const t = useTranslations("adminOperations");
  return (
    <div role="status" className={styles.readOnlyBanner}>
      <Eye size={16} aria-hidden="true" className={styles.readOnlyBannerIcon} />
      <div>
        <strong className={styles.readOnlyBannerTitle}>{text || t("readOnlyBanner")}</strong>
        <p className={styles.readOnlyBannerHint}>{t("readOnlyBannerHint")}</p>
      </div>
    </div>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  href,
  icon: Icon,
  tone = "default",
  onClick,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  href?: string;
  icon?: LucideIcon;
  tone?: "default" | "warning" | "danger" | "success" | "info";
  onClick?: () => void;
}) {
  const toneClass =
    tone === "warning" ? styles.kpiWarning
      : tone === "danger" ? styles.kpiDanger
        : tone === "success" ? styles.kpiSuccess
          : tone === "info" ? styles.kpiInfo
            : undefined;
  const content = (
    <>
      <span className={styles.statLabel}>
        {Icon && <Icon size={16} aria-hidden="true" />} {label}
      </span>
      <span className={styles.statValue}>{value}</span>
      {hint && <span className={styles.statHint}>{hint}</span>}
    </>
  );
  if (href) {
    return (
      <Link href={href} className={cx(styles.card, styles.stat, toneClass)}>
        {content}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cx(styles.card, styles.stat, styles.kpiButton, toneClass)}>
        {content}
      </button>
    );
  }
  return <div className={cx(styles.card, styles.stat, toneClass)}>{content}</div>;
}

export function FilterBar({
  children,
  onSubmit,
  onReset,
  resetLabel,
}: {
  children: ReactNode;
  onSubmit?: (e: FormEvent<HTMLFormElement>) => void;
  onReset?: () => void;
  resetLabel?: string;
}) {
  const t = useTranslations("adminOperations");
  if (onSubmit) {
    return (
      <form className={cx(styles.card, styles.filterBar)} onSubmit={onSubmit}>
        <div className={styles.filters}>{children}</div>
        {onReset && (
          <button type="button" className={styles.btn} onClick={onReset}>
            {resetLabel || t("reset")}
          </button>
        )}
      </form>
    );
  }
  return (
    <div className={cx(styles.card, styles.filterBar)}>
      <div className={styles.filters}>{children}</div>
      {onReset && (
        <button type="button" className={styles.btn} onClick={onReset}>
          {resetLabel || t("reset")}
        </button>
      )}
    </div>
  );
}

export function Drawer({
  open,
  title,
  sub,
  onClose,
  footer,
  children,
}: {
  open: boolean;
  title: ReactNode;
  sub?: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations("adminOperations");
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={styles.drawerBackdrop}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <aside className={styles.drawer} role="dialog" aria-modal="true" aria-labelledby="admin-drawer-title">
        <div className={styles.drawerHeader}>
          <div className={styles.drawerHeading}>
            <h2 id="admin-drawer-title" className={styles.dialogTitle}>{title}</h2>
            {sub && <div className={styles.pageSub}>{sub}</div>}
          </div>
          <button
            type="button"
            className={styles.btn}
            onClick={onClose}
            aria-label={t("drawerClose")}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className={styles.drawerBody}>{children}</div>
        {footer && <div className={styles.drawerFooter}>{footer}</div>}
      </aside>
    </div>
  );
}

export function ActorBadge({
  id,
  actor,
  showRole = false,
  copyable = true,
}: {
  id?: string | null;
  actor?: AdminActorSummary | null;
  showRole?: boolean;
  copyable?: boolean;
}) {
  const t = useTranslations("adminOperations");
  const directory = useActorDirectory(actor || !id ? [] : [id]);
  const [copied, setCopied] = useState(false);

  if (!id && !actor) return <span className={styles.mono}>—</span>;
  const resolved = actor ?? (id ? directory[id] ?? directory[id.toLowerCase()] : undefined);
  const label = formatActorLabel(resolved, id);
  const tooltipParts = [
    resolved?.displayName,
    resolved?.userName ? `@${resolved.userName}` : null,
    resolved?.businessName && resolved.businessName !== resolved.displayName ? resolved.businessName : null,
    id || resolved?.userId,
  ].filter(Boolean);

  const handleCopy = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const value = id || resolved?.userId;
    if (!value || typeof navigator === "undefined" || !navigator.clipboard?.writeText) return;
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }).catch(() => {});
  };

  return (
    <span className={styles.actorBadge} title={tooltipParts.join(" • ")}>
      <span className={styles.actorBadgeMain}>
        <span className={styles.actorName}>{label}</span>
        {id && (
          <span className={styles.actorIdRow}>
            <span className={styles.mono}>{shortId(id)}</span>
            {copyable && <button
              type="button"
              className={styles.actorCopyBtn}
              onClick={handleCopy}
              aria-label={copied ? t("copiedId") : t("copyId")}
              title={copied ? t("copiedId") : t("copyId")}
            >
              {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
            </button>}
          </span>
        )}
      </span>
      {(showRole && resolved?.roles?.length || resolved?.isFinanciallyRestricted) && (
        <span className={styles.badgeRow}>
          {showRole && resolved?.roles?.map((role) => (
            <span key={role} className={cx(styles.badge, styles.actorRoleChip)}>{role}</span>
          ))}
          {resolved?.isFinanciallyRestricted && (
            <span className={cx(styles.badge, styles.badgeDanger)}>{t("actorRestricted")}</span>
          )}
        </span>
      )}
    </span>
  );
}

// ---------- Data ----------

type PageResult<T> = { data?: T[]; totalElements?: number; totalPages?: number };

/**
 * Loads one page of an admin list endpoint. `load` receives the page index and
 * must resolve to the ApiResponse<PageResponse<T>> body. Changing `key`
 * (e.g. the status filter) resets to page 0.
 */
export function useAdminList<T>(load: (page: number) => Promise<{ result?: PageResult<T> }>, key: string) {
  const t = useTranslations("adminOperations");
  const [state, setState] = useState({ key, page: 0 });
  const page = state.key === key ? state.page : 0;
  const [nonce, setNonce] = useState(0);
  const request = `${key}|${page}|${nonce}`;
  const [loaded, setLoaded] = useState<{
    request: string;
    items: T[];
    totalElements: number;
    totalPages: number;
    error: string | null;
  }>({ request: "", items: [], totalElements: 0, totalPages: 0, error: null });

  useEffect(() => {
    let alive = true;
    load(page)
      .then((res) => {
        const r = res?.result ?? {};
        if (alive) {
          setLoaded({
            request,
            items: r.data ?? [],
            totalElements: r.totalElements ?? 0,
            totalPages: r.totalPages ?? 0,
            error: null,
          });
        }
      })
      .catch((err) => {
        if (alive) setLoaded({ request, items: [], totalElements: 0, totalPages: 0, error: errorMessage(err, t) });
      });
    return () => {
      alive = false;
    };
    // `load` is recreated each render; `request` captures its inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const setPage = useCallback((p: number) => setState({ key, page: p }), [key]);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const loading = loaded.request !== request;

  return {
    items: loaded.items,
    page,
    setPage,
    totalElements: loaded.totalElements,
    totalPages: loaded.totalPages,
    loading,
    error: loading ? null : loaded.error,
    reload,
  };
}

export function useAdminArray<T>(load: () => Promise<{ result?: T[] }>, key: string) {
  return useAdminList<T>(async () => ({ result: { data: (await load())?.result } }), key);
}
