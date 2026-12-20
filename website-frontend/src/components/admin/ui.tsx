"use client";

import { useCallback, useEffect, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Check, Copy, Eye, type LucideIcon } from "lucide-react";
import { ApiError } from "@/components/shell/backend";
import {
  Badge,
  Button,
  DataTable,
  Drawer as KitDrawer,
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  Pagination as KitPagination,
  type BadgeTone,
} from "@/components/ui";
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
    <DataTable
      headers={headers}
      loading={list.loading}
      error={list.error}
      empty={!list.items.length}
      onRetry={list.reload}
      pagination={
        paginate ? (
          <Pagination
            page={list.page}
            totalPages={list.totalPages}
            totalElements={list.totalElements}
            onChange={list.setPage}
          />
        ) : undefined
      }
    >
      {children}
    </DataTable>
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

export function IdBadge({ id, copyable = true }: { id?: string | null; copyable?: boolean }) {
  const t = useTranslations("adminOperations");
  const [copied, setCopied] = useState(false);

  if (!id) return <span className={styles.mono}>—</span>;
  const handleCopy = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return;
    navigator.clipboard.writeText(id).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }).catch(() => {});
  };

  return (
    <span className={styles.actorIdRow} title={id}>
      <span className={styles.mono}>{shortId(id)}</span>
      {copyable && (
        <button
          type="button"
          className={styles.actorCopyBtn}
          onClick={handleCopy}
          aria-label={copied ? t("copiedId") : t("copyId")}
          title={copied ? t("copiedId") : t("copyId")}
        >
          {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
        </button>
      )}
    </span>
  );
}

// ---------- Status ----------

const KNOWN_STATUSES = [
  "PENDING",
  "VERIFIED",
  "REJECTED",
  "SUSPENDED",
  "ACTIVE",
  "DISABLE",
  "REQUESTED",
  "APPROVED",
  "PROCESSING",
  "PAID",
  "FAILED",
  "UNKNOWN",
  "HOLDING",
  "FROZEN",
  "RELEASED",
  "REFUNDED",
  "OPEN",
  "UNDER_REVIEW",
  "RESOLVED",
  "CLOSED",
  "HIDDEN",
  "PUBLISHED",
  "DRAFT",
  "EXPIRED",
  "REVOKED",
  "SCHEDULED",
  "REVIEWING",
  "DISMISSED",
  "CANCELLED",
  "COMPLETED",
  "IN_PROGRESS",
  "DELIVERED",
  "CASH_SETTLED",
  "NEEDS_RECONCILIATION",
  "SUCCEEDED",
  "INITIATED",
  "PARTIAL",
  "SUPPORT_CLOSED",
] as const;

export const STATUS_LABEL = Object.fromEntries(
  ["PENDING", "VERIFIED", "REJECTED", "SUSPENDED", "ACTIVE", "DISABLE"].map((status) => [status, status]),
);

const STATUS_LABEL_SET = new Set<string>(KNOWN_STATUSES);

const STATUS_TONE: Record<string, BadgeTone> = {
  PENDING: "warning",
  REQUESTED: "warning",
  REVIEWING: "warning",
  UNDER_REVIEW: "warning",
  INITIATED: "warning",
  PARTIAL: "warning",
  SCHEDULED: "info",
  PROCESSING: "info",
  HOLDING: "info",
  IN_PROGRESS: "info",
  DELIVERED: "info",
  SUSPENDED: "info",
  VERIFIED: "success",
  ACTIVE: "success",
  APPROVED: "success",
  PAID: "success",
  RELEASED: "success",
  RESOLVED: "success",
  PUBLISHED: "success",
  COMPLETED: "success",
  CASH_SETTLED: "success",
  SUCCEEDED: "success",
  REJECTED: "danger",
  DISABLE: "danger",
  FAILED: "danger",
  FROZEN: "danger",
  HIDDEN: "danger",
  CANCELLED: "danger",
  NEEDS_RECONCILIATION: "danger",
  OPEN: "warning",
  UNKNOWN: "neutral",
  REFUNDED: "neutral",
  CLOSED: "neutral",
  DRAFT: "neutral",
  EXPIRED: "neutral",
  REVOKED: "neutral",
  DISMISSED: "neutral",
  SUPPORT_CLOSED: "neutral",
};

export function StatusBadge({ status }: { status?: string | null }) {
  const t = useTranslations("adminOperations");
  if (!status) return <Badge tone="neutral">—</Badge>;
  const label = STATUS_LABEL_SET.has(status) ? t(`status${status}` as Parameters<typeof t>[0]) : status;
  return (
    <Badge tone={STATUS_TONE[status] ?? "neutral"} className={styles.statusRectBadge}>
      {label}
    </Badge>
  );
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
          {STATUS_LABEL_SET.has(s) ? t(`status${s}` as Parameters<typeof t>[0]) : s}
        </button>
      ))}
    </div>
  );
}

// ---------- Layout bits ----------

export function PageHeader({
  title,
  sub,
  badge,
  children,
}: {
  title: string;
  sub?: string;
  badge?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={styles.pageHeader}>
      <div className={styles.pageHeaderText}>
        <div className={styles.pageTitleRow}>
          <h1 className={styles.pageTitle}>{title}</h1>
          {badge}
        </div>
        {sub && <p className={styles.pageSub}>{sub}</p>}
      </div>
      {children && <div className={styles.pageHeaderActions}>{children}</div>}
    </div>
  );
}

export function TechDetails({
  summary,
  entries,
}: {
  summary?: string;
  entries: Array<{ label: string; value: ReactNode }>;
}) {
  const t = useTranslations("adminOperations");
  const filtered = entries.filter((e) => e.value !== null && e.value !== undefined && e.value !== "");
  if (!filtered.length) return null;
  return (
    <details className={styles.techDetails}>
      <summary>{summary ?? t("technicalDetails")}</summary>
      <dl className={styles.techDetailsGrid}>
        {filtered.map((item) => (
          <div key={item.label} style={{ display: "contents" }}>
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
          </div>
        ))}
      </dl>
    </details>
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
    return <LoadingState size="inline" label={t("loading")} />;
  }
  if (error) {
    return <ErrorState size="inline" description={error} onRetry={onRetry} />;
  }
  if (empty) {
    return <EmptyState size="inline" title={t("empty")} />;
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
    <KitPagination
      page={page}
      totalPages={totalPages}
      totalElements={totalElements}
      onChange={onChange}
      summary={t("pagination", { p0: totalElements, p1: totalPages ? page + 1 : 0, p2: totalPages })}
      previousLabel={t("previousPage")}
      nextLabel={t("nextPage")}
    />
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
  return (
    <Modal
      open
      size="sm"
      title={title}
      dismissible={!busy}
      onOpenChange={(open) => {
        if (!open && !busy) onCancel();
      }}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            {t("cancel")}
          </Button>
          <Button
            variant={danger ? "danger" : "dark"}
            onClick={onConfirm}
            loading={busy}
            disabled={disabled}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className={styles.dialogBody}>{body}</div>
    </Modal>
  );
}

// ---------- V2 Shared Primitives ----------

export function ReadOnlyBanner({ text }: { text?: string }) {
  const t = useTranslations("adminOperations");
  return (
    <span role="status" data-testid="readonly-banner" className={styles.readOnlyBanner} title={t("readOnlyBannerHint")}>
      <Eye size={13} aria-hidden="true" className={styles.readOnlyBannerIcon} />
      <span className={styles.readOnlyBannerTitle}>{text || t("readOnlyBanner")}</span>
    </span>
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
        {Icon && <Icon size={15} aria-hidden="true" />} {label}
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
          <Button variant="secondary" size="sm" onClick={onReset}>
            {resetLabel || t("reset")}
          </Button>
        )}
      </form>
    );
  }
  return (
    <div className={cx(styles.card, styles.filterBar)}>
      <div className={styles.filters}>{children}</div>
      {onReset && (
        <Button variant="secondary" size="sm" onClick={onReset}>
          {resetLabel || t("reset")}
        </Button>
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
  size = "md",
  dismissible = true,
  children,
}: {
  open: boolean;
  title: ReactNode;
  sub?: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  dismissible?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("adminOperations");
  return (
    <KitDrawer
      open={open}
      onClose={onClose}
      title={title}
      description={sub}
      footer={footer}
      size={size}
      dismissible={dismissible}
      closeLabel={t("drawerClose")}
    >
      {children}
    </KitDrawer>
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
            <Badge key={role} tone="neutral" size="sm" className={styles.statusRectBadge}>{role}</Badge>
          ))}
          {resolved?.isFinanciallyRestricted && (
            <Badge tone="danger" size="sm" className={styles.statusRectBadge}>{t("actorRestricted")}</Badge>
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
