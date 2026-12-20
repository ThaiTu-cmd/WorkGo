"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { CheckCircle2, RefreshCw, Search, Send, ShieldAlert, XCircle } from "lucide-react";
import { ApiError, adminApi, useAuthToken } from "@/components/shell/backend";
import { canAccessAdminPath, canMutateAdminSection } from "./adminPolicy";
import { adminHref } from "./adminNav";
import {
  MAX_BROADCAST_BODY,
  MAX_BROADCAST_REASON,
  MAX_BROADCAST_RECIPIENTS,
  MAX_BROADCAST_TITLE,
  MAX_SECURITY_NOTE,
  buildBroadcastPayload,
  createIdempotencyKey,
  parseBroadcastRecipients,
  type BroadcastPayload,
} from "./financeAndAuditModel";
import { shouldShowEmptyState } from "./identityWorkspaceModel";
import {
  ActorBadge,
  AdminTable,
  ConfirmDialog,
  FilterBar,
  Notice,
  PageHeader,
  StatusBadge,
  cx,
  errorMessage,
  formatDate,
  shortId,
  useAdminArray,
  useAdminList,
} from "./ui";
import styles from "./admin.module.css";

type SupportTab = "security" | "broadcast";
type TicketStatusFilter = "OPEN" | "RESOLVED" | "REJECTED" | "ALL";
type TicketDecision = "RESOLVED" | "REJECTED";

type SecurityTicket = {
  id: string;
  contact: string;
  description: string;
  status: string;
  createdAt: string;
  resolvedAt?: string | null;
  resolvedBy?: string | null;
  resolutionNote?: string | null;
};

type UserRow = {
  userId: string;
  firstName?: string;
  lastName?: string;
  userName?: string;
  email?: string;
  status?: string;
  roles?: { roleName: string }[];
};

type UserMatchState = {
  loading: boolean;
  error: string | null;
  users: UserRow[];
};

type BroadcastReceipt = {
  broadcastId: string;
  totalRecipients: number;
  createdCount: number;
  replayedCount: number;
};

const TICKET_FILTERS: readonly TicketStatusFilter[] = ["OPEN", "RESOLVED", "REJECTED", "ALL"];
const BROADCAST_ROLE_FILTERS = ["ALL", "CLIENT", "PROVIDER", "ADMIN", "SUPER_ADMIN"] as const;

export default function AdminSupportCenter() {
  const t = useTranslations("adminOperations");
  const token = useAuthToken();
  const canView = canAccessAdminPath(token, "support");
  const canMutate = canMutateAdminSection(token, "support");
  const [tab, setTab] = useState<SupportTab>("security");

  if (!canView) {
    return (
      <section className={styles.stack}>
        <PageHeader title={t("supportCenterTitle")} />
        <Notice tone="error">{t("forbidden")}</Notice>
      </section>
    );
  }

  return (
    <section className={styles.stack}>
      <PageHeader title={t("supportCenterTitle")} sub={t("supportCenterSub")} />

      <div className={styles.tabs} role="tablist" aria-label={t("supportCenterTitle")}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "security"}
          className={cx(styles.tab, tab === "security" && styles.tabActive)}
          onClick={() => setTab("security")}
        >
          <ShieldAlert size={14} aria-hidden="true" /> {t("supportTabSecurity")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "broadcast"}
          className={cx(styles.tab, tab === "broadcast" && styles.tabActive)}
          onClick={() => setTab("broadcast")}
        >
          <Send size={14} aria-hidden="true" /> {t("supportTabBroadcast")}
        </button>
      </div>

      {tab === "security" ? (
        <SecuritySupportTab canMutate={canMutate} />
      ) : (
        <BroadcastTab canMutate={canMutate} />
      )}
    </section>
  );
}

function SecuritySupportTab({ canMutate }: { canMutate: boolean }) {
  const t = useTranslations("adminOperations");
  const locale = useLocale();
  const [statusFilter, setStatusFilter] = useState<TicketStatusFilter>("OPEN");
  const list = useAdminArray<SecurityTicket>(
    () => adminApi.securitySupport({ status: statusFilter }),
    `security-support:${statusFilter}`,
  );
  const [matches, setMatches] = useState<Record<string, UserMatchState>>({});
  const [target, setTarget] = useState<{ ticket: SecurityTicket; decision: TicketDecision } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const lookupContact = async (ticket: SecurityTicket) => {
    setMatches((prev) => ({
      ...prev,
      [ticket.id]: { loading: true, error: null, users: [] },
    }));
    try {
      const res = await adminApi.listUsers({ query: ticket.contact, page: 0, size: 5 });
      const users = Array.isArray(res?.result?.data) ? (res.result.data as UserRow[]) : [];
      setMatches((prev) => ({
        ...prev,
        [ticket.id]: { loading: false, error: null, users },
      }));
    } catch (err) {
      setMatches((prev) => ({
        ...prev,
        [ticket.id]: { loading: false, error: errorMessage(err, t), users: [] },
      }));
    }
  };

  const openDecision = (ticket: SecurityTicket, decision: TicketDecision) => {
    setTarget({ ticket, decision });
    setNote("");
    setDialogError(null);
    setNotice(null);
  };

  const closeDecision = () => {
    if (busy) return;
    setDialogError(null);
    setTarget(null);
  };

  const confirmDecision = async () => {
    if (!canMutate || !target || busy) return;
    const cleanNote = note.trim();
    if (!cleanNote) {
      setDialogError(t("reasonRequired"));
      return;
    }
    if (cleanNote.length > MAX_SECURITY_NOTE) {
      setDialogError(t("secErrNoteTooLong"));
      return;
    }
    setBusy(true);
    setDialogError(null);
    try {
      await adminApi.resolveSecuritySupport(target.ticket.id, {
        status: target.decision,
        resolutionNote: cleanNote,
      });
      setTarget(null);
      setNotice(t("secTicketUpdated"));
      list.reload();
    } catch (err) {
      const msg = errorMessage(err, t);
      if (err instanceof ApiError && (err.code === 1028 || err.status === 409)) {
        list.reload();
      }
      setDialogError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.stack}>
      <FilterBar>
        <div className={styles.tabs} role="tablist" aria-label={t("status")}>
          {TICKET_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              role="tab"
              aria-selected={statusFilter === st}
              className={cx(styles.tab, statusFilter === st && styles.tabActive)}
              onClick={() => setStatusFilter(st)}
            >
              {t(`secStatus_${st}`)}
            </button>
          ))}
        </div>
        <button type="button" className={styles.btn} onClick={list.reload}>
          <RefreshCw size={14} aria-hidden="true" /> {t("refresh")}
        </button>
      </FilterBar>

      {notice && <Notice tone="success">{notice}</Notice>}

      <AdminTable
        list={list}
        paginate={false}
        headers={[
          t("secColContact"),
          t("secColDescription"),
          t("status"),
          t("secColResolution"),
          t("createdAt"),
          t("actions"),
        ]}
      >
        {list.items.map((ticket) => {
          const match = matches[ticket.id];
          return (
            <tr key={ticket.id}>
              <td>
                <div className={styles.cellMain}>{ticket.contact}</div>
                <div className={cx(styles.cellSub, styles.mono)}>{shortId(ticket.id)}</div>
                <div className={styles.badgeRow}>
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => void lookupContact(ticket)}
                    disabled={match?.loading}
                  >
                    <Search size={12} aria-hidden="true" /> {t("secLookupUser")}
                  </button>
                  <Link
                    className={styles.quickLink}
                    href={`${adminHref(locale, "users")}?query=${encodeURIComponent(ticket.contact)}`}
                  >
                    {t("secOpenUsers")}
                  </Link>
                </div>
                {match && (
                  <div className={styles.matchBox}>
                    {match.loading && <span>{t("loading")}</span>}
                    {!match.loading && match.error && (
                      <span className={styles.amountDanger}>{match.error}</span>
                    )}
                    {shouldShowEmptyState({
                      loading: match.loading,
                      error: match.error,
                      count: match.users.length,
                    }) && <span>{t("secNoMatchedUser")}</span>}
                    {!match.loading && !match.error && match.users.length > 0 && (
                      <div className={styles.stack}>
                        {match.users.map((u) => (
                          <Link
                            key={u.userId}
                            className={styles.quickLink}
                            href={`${adminHref(locale, "users")}?query=${encodeURIComponent(u.email || u.userName || u.userId)}`}
                          >
                            {u.email || u.userName} ({u.status || "—"})
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </td>
              <td className={styles.stateDetails}>{ticket.description}</td>
              <td>
                <StatusBadge status={ticket.status} />
              </td>
              <td>
                {ticket.resolutionNote ? (
                  <div className={styles.stack}>
                    <span>{ticket.resolutionNote}</span>
                    {ticket.resolvedBy && <ActorBadge id={ticket.resolvedBy} />}
                    <span className={styles.cellSub}>{formatDate(ticket.resolvedAt, locale)}</span>
                  </div>
                ) : (
                  "—"
                )}
              </td>
              <td>{formatDate(ticket.createdAt, locale)}</td>
              <td>
                {canMutate && ticket.status === "OPEN" ? (
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className={cx(styles.btn, styles.btnSuccess)}
                      onClick={() => openDecision(ticket, "RESOLVED")}
                    >
                      <CheckCircle2 size={14} aria-hidden="true" /> {t("secResolve")}
                    </button>
                    <button
                      type="button"
                      className={cx(styles.btn, styles.btnDanger)}
                      onClick={() => openDecision(ticket, "REJECTED")}
                    >
                      <XCircle size={14} aria-hidden="true" /> {t("secReject")}
                    </button>
                  </div>
                ) : (
                  "—"
                )}
              </td>
            </tr>
          );
        })}
      </AdminTable>

      {target && (
        <ConfirmDialog
          title={target.decision === "RESOLVED" ? t("secResolveTitle") : t("secRejectTitle")}
          confirmLabel={target.decision === "RESOLVED" ? t("secResolve") : t("secReject")}
          danger={target.decision === "REJECTED"}
          busy={busy}
          disabled={!note.trim()}
          onConfirm={() => void confirmDecision()}
          onCancel={closeDecision}
          body={
            <div className={styles.form}>
              <p>{target.ticket.contact}</p>
              <label className={styles.field}>
                {t("secResolutionNoteLabel")}
                <textarea
                  required
                  maxLength={MAX_SECURITY_NOTE}
                  value={note}
                  disabled={busy}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t("secResolutionNotePlaceholder")}
                />
                <span className={styles.charCount}>
                  {note.trim().length}/{MAX_SECURITY_NOTE}
                </span>
              </label>
              {dialogError && <Notice tone="error">{dialogError}</Notice>}
            </div>
          }
        />
      )}
    </div>
  );
}

function BroadcastTab({ canMutate }: { canMutate: boolean }) {
  const t = useTranslations("adminOperations");
  const [userQueryInput, setUserQueryInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rawIds, setRawIds] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmPayload, setConfirmPayload] = useState<BroadcastPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<BroadcastReceipt | null>(null);

  const idemRef = useRef<{ signature: string; key: string } | null>(null);

  const usersList = useAdminList<UserRow>(
    (page) =>
      adminApi.listUsers({
        page,
        size: 15,
        query: appliedQuery,
        role: roleFilter === "ALL" ? undefined : roleFilter,
      }),
    `bc-users:${appliedQuery}:${roleFilter}`,
  );

  const parsedRecipients = useMemo(
    () => parseBroadcastRecipients(rawIds, selectedIds),
    [rawIds, selectedIds],
  );

  const toggleUser = (userId: string) => {
    const normalized = userId.toLowerCase();
    setSelectedIds((prev) =>
      prev.includes(normalized) ? prev.filter((id) => id !== normalized) : [...prev, normalized],
    );
  };

  const selectCurrentPage = () => {
    setSelectedIds((prev) => {
      const merged = new Set(prev);
      for (const user of usersList.items) {
        if (merged.size >= MAX_BROADCAST_RECIPIENTS) break;
        merged.add(user.userId.toLowerCase());
      }
      return Array.from(merged);
    });
  };

  const clearSelection = () => {
    setSelectedIds([]);
    setRawIds("");
  };

  const searchUsers = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAppliedQuery(userQueryInput.trim());
    usersList.setPage(0);
    usersList.reload();
  };

  const errorText = (code: string) => {
    switch (code) {
      case "recipientsRequired": return t("bcErrRecipientsRequired");
      case "tooManyRecipients": return t("bcErrTooMany", { p0: MAX_BROADCAST_RECIPIENTS });
      case "invalidRecipientIds": return t("bcErrInvalidIds");
      case "titleRequired": return t("bcErrTitleRequired");
      case "titleTooLong": return t("bcErrTitleTooLong", { p0: MAX_BROADCAST_TITLE });
      case "bodyRequired": return t("bcErrBodyRequired");
      case "bodyTooLong": return t("bcErrBodyTooLong", { p0: MAX_BROADCAST_BODY });
      case "reasonRequired": return t("reasonRequired");
      case "reasonTooLong": return t("bcErrReasonTooLong", { p0: MAX_BROADCAST_REASON });
      default: return t("failedRequest");
    }
  };

  const handlePrepareSend = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setReceipt(null);
    if (!parsedRecipients.ok) {
      if (parsedRecipients.invalidTokens.length > 0) setFormError(t("bcErrInvalidIds"));
      else if (parsedRecipients.exceedsLimit) setFormError(t("bcErrTooMany", { p0: MAX_BROADCAST_RECIPIENTS }));
      else setFormError(t("bcErrRecipientsRequired"));
      return;
    }
    const validation = buildBroadcastPayload({
      recipientIds: parsedRecipients.ids,
      title,
      body,
      reason,
    });
    if (!validation.ok) {
      setFormError(errorText(validation.error));
      return;
    }
    setDialogError(null);
    setConfirmPayload(validation.payload);
  };

  const handleSend = async () => {
    if (!confirmPayload || busy || !canMutate) return;
    const signature = JSON.stringify(confirmPayload);
    if (!idemRef.current || idemRef.current.signature !== signature) {
      idemRef.current = { signature, key: createIdempotencyKey() };
    }
    setBusy(true);
    setDialogError(null);
    try {
      const res = await adminApi.broadcastNotification(confirmPayload, idemRef.current.key);
      const data = res?.result as BroadcastReceipt | undefined;
      if (!data) {
        throw new Error(t("failedRequest"));
      }
      setReceipt(data);
      setConfirmPayload(null);
      idemRef.current = null;
      setTitle("");
      setBody("");
      setReason("");
      setSelectedIds([]);
      setRawIds("");
    } catch (err) {
      setDialogError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.stack}>
      {receipt && (
        <div className={cx(styles.card, styles.cardPad, styles.activePolicyCard)}>
          <div className={styles.sectionHeading}>
            <span>{t("bcReceiptTitle")}</span>
            <span className={cx(styles.badge, styles.badgeSuccess)}>{t("bcSentBadge")}</span>
          </div>
          <div className={styles.detailGrid}>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("bcReceiptBroadcastId")}</span>
              <span className={cx(styles.detailValue, styles.mono)}>{receipt.broadcastId}</span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("bcReceiptRecipients")}</span>
              <span className={styles.detailValue}>{receipt.totalRecipients}</span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("bcReceiptCreated")}</span>
              <span className={styles.detailValue}>{receipt.createdCount}</span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("bcReceiptReplayed")}</span>
              <span className={styles.detailValue}>{receipt.replayedCount}</span>
            </div>
          </div>
        </div>
      )}

      <div className={styles.card}>
        <div className={styles.cardPad}>
          <div className={styles.sectionHeading}>
            <span>{t("bcPickerTitle")}</span>
            <span className={styles.badge}>
              {parsedRecipients.ids.length} / {MAX_BROADCAST_RECIPIENTS}
            </span>
          </div>
          <p className={styles.pageSub}>{t("bcPickerSub")}</p>
        </div>

        <FilterBar onSubmit={searchUsers}>
          <label className={styles.field}>
            {t("search")}
            <input
              value={userQueryInput}
              onChange={(e) => setUserQueryInput(e.target.value)}
              placeholder={t("searchUsers")}
            />
          </label>
          <label className={styles.field}>
            {t("roleFilter")}
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                usersList.setPage(0);
              }}
            >
              {BROADCAST_ROLE_FILTERS.map((role) => (
                <option key={role} value={role}>{t(`role${role}`)}</option>
              ))}
            </select>
          </label>
          <button type="submit" className={styles.btn}>{t("filter")}</button>
          <button type="button" className={styles.btn} onClick={selectCurrentPage}>
            {t("bcSelectPage")}
          </button>
          <button type="button" className={styles.btn} onClick={clearSelection}>
            {t("bcClearRecipients")}
          </button>
        </FilterBar>

        <AdminTable
          list={usersList}
          headers={[t("bcColPick"), t("secColContact"), t("status"), t("roleFilter")]}
        >
          {usersList.items.map((user) => {
            const id = user.userId.toLowerCase();
            const checked = selectedIds.includes(id);
            const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.userName || user.email || id;
            return (
              <tr key={user.userId}>
                <td>
                  <input
                    type="checkbox"
                    checked={checked}
                    aria-label={fullName}
                    onChange={() => toggleUser(user.userId)}
                  />
                </td>
                <td>
                  <div className={styles.cellMain}>{fullName}</div>
                  <div className={styles.cellSub}>{user.email || user.userName || shortId(user.userId)}</div>
                </td>
                <td>
                  <StatusBadge status={user.status} />
                </td>
                <td>
                  <div className={styles.badgeRow}>
                    {(user.roles ?? []).map((r) => (
                      <span key={r.roleName} className={styles.badge}>{r.roleName}</span>
                    ))}
                  </div>
                </td>
              </tr>
            );
          })}
        </AdminTable>
      </div>

      <form className={cx(styles.card, styles.cardPad, styles.form)} onSubmit={handlePrepareSend}>
        <h2>{t("bcComposeTitle")}</h2>

        <label className={styles.field}>
          {t("bcPasteIdsLabel")}
          <textarea
            rows={3}
            value={rawIds}
            onChange={(e) => setRawIds(e.target.value)}
            placeholder={t("bcPasteIdsPlaceholder")}
          />
        </label>

        <div className={styles.recipientSelectedBar}>
          <span>
            {t("bcRecipientSummary", {
              p0: parsedRecipients.ids.length,
              p1: MAX_BROADCAST_RECIPIENTS,
              p2: parsedRecipients.duplicateCount,
            })}
          </span>
          {parsedRecipients.exceedsLimit && (
            <span className={styles.amountDanger}>
              {t("bcErrTooMany", { p0: MAX_BROADCAST_RECIPIENTS })}
            </span>
          )}
          {parsedRecipients.invalidTokens.length > 0 && (
            <span className={styles.amountDanger}>
              {t("bcInvalidTokens", { p0: parsedRecipients.invalidTokens.slice(0, 5).join(", ") })}
            </span>
          )}
        </div>

        <label className={styles.field}>
          {t("bcTitleLabel")}
          <input
            required
            maxLength={MAX_BROADCAST_TITLE}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("bcTitlePlaceholder")}
          />
          <span className={styles.charCount}>{title.length}/{MAX_BROADCAST_TITLE}</span>
        </label>

        <label className={styles.field}>
          {t("bcBodyLabel")}
          <textarea
            required
            rows={4}
            maxLength={MAX_BROADCAST_BODY}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t("bcBodyPlaceholder")}
          />
          <span className={styles.charCount}>{body.length}/{MAX_BROADCAST_BODY}</span>
        </label>

        <label className={styles.field}>
          {t("reason")}
          <textarea
            required
            rows={2}
            maxLength={MAX_BROADCAST_REASON}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("bcReasonPlaceholder")}
          />
          <span className={styles.charCount}>{reason.length}/{MAX_BROADCAST_REASON}</span>
        </label>

        {(title.trim() || body.trim()) && (
          <div className={styles.sectionCard} aria-label={t("broadcastPreviewHeading")}>
            <div className={styles.miniListHeader}>
              <strong>{t("broadcastPreviewHeading")}</strong>
              <span className={cx(styles.badge, styles.badgeInfo)}>
                {t("broadcastRecipientCount", { count: parsedRecipients.ids.length })}
              </span>
            </div>
            <div className={styles.miniListItem}>
              <div className={styles.cellMain}>{title.trim() || "—"}</div>
              <p className={styles.cellSub} style={{ whiteSpace: "pre-wrap" }}>{body.trim() || "—"}</p>
            </div>
          </div>
        )}

        {formError && <Notice tone="error">{formError}</Notice>}

        <div>
          <button
            type="submit"
            className={cx(styles.btn, styles.btnPrimary)}
            disabled={!canMutate || !parsedRecipients.ok}
          >
            <Send size={14} aria-hidden="true" /> {t("bcSendButton")}
          </button>
        </div>
      </form>

      {confirmPayload && (
        <ConfirmDialog
          title={t("bcConfirmTitle")}
          confirmLabel={t("bcSendButton")}
          busy={busy}
          onConfirm={() => void handleSend()}
          onCancel={() => {
            if (!busy) {
              setDialogError(null);
              setConfirmPayload(null);
            }
          }}
          body={
            <div className={styles.form}>
              <p>
                {t("bcConfirmBody", {
                  p0: confirmPayload.recipientIds.length,
                  p1: confirmPayload.title,
                })}
              </p>
              <div className={styles.detailItem}>
                <span className={styles.detailLabel}>{t("reason")}</span>
                <span className={styles.detailValue}>{confirmPayload.reason}</span>
              </div>
              {dialogError && <Notice tone="error">{dialogError}</Notice>}
            </div>
          }
        />
      )}
    </div>
  );
}
