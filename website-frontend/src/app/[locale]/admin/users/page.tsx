"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Eye, Lock, RefreshCw, Unlock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { adminApi, decodeToken, joinFullName, useAuthToken } from "@/components/shell/backend";
import {
  ActorBadge,
  ConfirmDialog,
  Drawer,
  FilterBar,
  ListState,
  Notice,
  PageHeader,
  Pagination,
  StatusBadge,
  cx,
  errorMessage,
  formatDate,
  formatMoney,
  useAdminList,
} from "@/components/admin/ui";
import ReauthDialog, { isReauthRequiredError } from "@/components/admin/ReauthDialog";
import { adminUserDraftValid, adminUserUpdate } from "@/components/admin/adminUserUpdate";
import type { AdminActorSummary } from "@/components/admin/useActorDirectory";
import {
  MANAGED_ROLES,
  USER_ROLE_FILTERS,
  USER_STATUS_FILTERS,
  executeAccountAction,
  shouldCloseDrawer,
  shouldShowEmptyState,
  type AccountActionSelection,
  type AccountDraft,
  type UserRoleFilter,
  type UserStatusFilter,
} from "@/components/admin/identityWorkspaceModel";
import styles from "@/components/admin/admin.module.css";

type User = {
  userId: string;
  firstName?: string;
  lastName?: string;
  userName?: string;
  email?: string;
  phone?: string;
  status?: string;
  createdAt?: string;
  roles?: { roleName: string }[];
  version?: number;
};

type AdminOrderSummary = {
  orderId: string;
  orderNumber?: string;
  title?: string;
  orderStatus?: string;
  paymentMethod?: string;
  totalAmount?: number;
  currency?: string;
  createdAt?: string;
};

const ROLE_TONE: Record<string, string> = {
  ADMIN: styles.badgeDanger,
  SUPER_ADMIN: styles.badgeDanger,
  PROVIDER: styles.badgeSuccess,
  CLIENT: styles.badgeInfo,
};

export default function AdminUsersPage() {
  return (
    <Suspense fallback={null}>
      <AdminUsersRoute />
    </Suspense>
  );
}

function AdminUsersRoute() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("query") ?? "";
  return <UsersContent key={initialQuery} initialQuery={initialQuery} />;
}

function UsersContent({ initialQuery }: { initialQuery: string }) {
  const t = useTranslations("adminOperations");
  const locale = useLocale();
  const [searchText, setSearchText] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery.trim());
  const [statusFilter, setStatusFilter] = useState<UserStatusFilter>("ALL");
  const [roleFilter, setRoleFilter] = useState<UserRoleFilter>("ALL");

  const list = useAdminList<User>(
    (page) =>
      adminApi.listUsers({
        page,
        size: 15,
        query,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        role: roleFilter === "ALL" ? undefined : roleFilter,
      }),
    `users:${query}:${statusFilter}:${roleFilter}`,
  );

  const token = useAuthToken();
  const currentUserId = decodeToken(token)?.userId as string | undefined;

  const [selection, setSelection] = useState<AccountActionSelection<User> | null>(null);
  const [reason, setReason] = useState("");
  const [draft, setDraft] = useState<AccountDraft>({ firstName: "", lastName: "", email: "", phone: "" });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [reauthOpen, setReauthOpen] = useState(false);
  const [drawerUser, setDrawerUser] = useState<User | null>(null);

  const choose = (next: AccountActionSelection<User>) => {
    setReason("");
    setDraft({
      firstName: next.user.firstName ?? "",
      lastName: next.user.lastName ?? "",
      email: next.user.email ?? "",
      phone: next.user.phone ?? "",
    });
    setNotice(null);
    setReauthOpen(false);
    setSelection(next);
  };

  const resetFilters = () => {
    setSearchText("");
    setQuery("");
    setStatusFilter("ALL");
    setRoleFilter("ALL");
  };

  const runPendingAction = async (fromReauth = false) => {
    if (!selection || !reason.trim() || busy) return;
    if (selection.user.version == null) return;
    if (selection.action === "edit") {
      const update = adminUserUpdate(selection.user, draft, reason);
      if (!update || !adminUserDraftValid(draft)) return;
    }

    setBusy(true);
    try {
      const done = await executeAccountAction(selection, { reason, draft }, adminApi);
      if (!done) return;
      const successMsg = selection.action === "unlock" ? t("unlockSuccess") : t("saved");
      setReauthOpen(false);
      setSelection(null);
      setNotice({ tone: "success", message: successMsg });
      if (drawerUser && drawerUser.userId === selection.user.userId) {
        setDrawerUser(null);
      }
      list.reload();
    } catch (err) {
      if (isReauthRequiredError(err)) {
        // Keep selection, reason, and draft intact while asking admin to re-authenticate.
        setNotice(null);
        setReauthOpen(true);
        if (fromReauth) {
          throw err;
        }
        return;
      }
      const code = err && typeof err === "object" && "code" in err ? Number(err.code) : null;
      const message = code === 1033 ? t("staleUser") : errorMessage(err, t);
      if (fromReauth) setReauthOpen(false);
      setNotice({ tone: "error", message });
      if (code === 1033) {
        setSelection(null);
        list.reload();
      }
    } finally {
      setBusy(false);
    }
  };

  const actionTitle = selection
    ? selection.action === "lock"
      ? t("lock")
      : selection.action === "unlock"
        ? t("unlock")
        : selection.action === "edit"
          ? t("editUser")
          : selection.action === "grant" || selection.action === "revoke"
            ? t(selection.action, { p0: selection.role })
            : ""
    : "";

  const editInvalid =
    selection?.action === "edit" &&
    (!adminUserUpdate(selection.user, draft, reason) || !adminUserDraftValid(draft));

  return (
    <>
      <PageHeader title={t("users")} sub={t("usersSub")}>
        <button type="button" className={styles.btn} onClick={list.reload}>
          <RefreshCw size={14} aria-hidden="true" /> {t("reload")}
        </button>
      </PageHeader>

      {notice && !selection && <Notice tone={notice.tone}>{notice.message}</Notice>}

      <FilterBar
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(searchText.trim());
        }}
        onReset={resetFilters}
      >
        <label className={styles.field}>
          {t("search")}
          <input
            aria-label={t("searchUsers")}
            placeholder={t("searchUsers")}
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
          />
        </label>
        <label className={styles.field}>
          {t("statusFilter")}
          <select
            aria-label={t("statusFilter")}
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as UserStatusFilter)}
          >
            {USER_STATUS_FILTERS.map((st) => (
              <option key={st} value={st}>
                {t(`status${st}`)}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          {t("roleFilter")}
          <select
            aria-label={t("roleFilter")}
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value as UserRoleFilter)}
          >
            {USER_ROLE_FILTERS.map((role) => (
              <option key={role} value={role}>
                {role === "ALL" ? t("roleALL") : role}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={cx(styles.btn, styles.btnPrimary)}>
          {t("search")}
        </button>
      </FilterBar>

      <div className={styles.card}>
        <ListState loading={list.loading} error={list.error} empty={!list.items.length} onRetry={list.reload} />
        {!list.loading && !list.error && list.items.length > 0 && (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>{t("users")}</th>
                    <th>{t("contact")}</th>
                    <th>{t("roles")}</th>
                    <th>{t("status")}</th>
                    <th>{t("createdAt")}</th>
                    <th>{t("actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.items.map((u) => {
                    const roles = Array.from(new Set((u.roles ?? []).map((r) => r.roleName)));
                    const canManage = Boolean(currentUserId && u.userId !== currentUserId && u.version != null);
                    return (
                      <tr key={u.userId}>
                        <td>
                          <div className={styles.cellMain}>{joinFullName(u)}</div>
                          <div className={styles.cellSub}>@{u.userName}</div>
                        </td>
                        <td>
                          <div>{u.email || "—"}</div>
                          {u.phone && <div className={styles.cellSub}>{u.phone}</div>}
                        </td>
                        <td>
                          <div className={styles.badgeRow}>
                            {roles.length
                              ? roles.map((r) => (
                                  <span key={r} className={cx(styles.badge, ROLE_TONE[r])}>
                                    {r}
                                  </span>
                                ))
                              : "—"}
                          </div>
                        </td>
                        <td>
                          <StatusBadge status={u.status} />
                        </td>
                        <td>{formatDate(u.createdAt, locale)}</td>
                        <td>
                          <div className={styles.actions}>
                            <button type="button" className={styles.btn} onClick={() => setDrawerUser(u)}>
                              <Eye size={14} aria-hidden="true" /> {t("viewProfile360")}
                            </button>
                            {canManage && (
                              <details>
                                <summary className={styles.btn}>{t("manageAccount")}</summary>
                                <div className={styles.badgeRow} style={{ marginTop: 6 }}>
                                  {u.status === "ACTIVE" && <button
                                    type="button"
                                    className={styles.btn}
                                    onClick={() => choose({ user: u, action: "edit" })}
                                  >
                                    {t("editUser")}
                                  </button>}
                                  {u.status === "ACTIVE" && MANAGED_ROLES.map((role) => {
                                    const action = roles.includes(role) ? "revoke" : "grant";
                                    return (
                                      <button
                                        key={role}
                                        type="button"
                                        className={styles.btn}
                                        onClick={() => choose({ user: u, role, action })}
                                      >
                                        {t(action, { p0: role })}
                                      </button>
                                    );
                                  })}
                                  {u.status === "ACTIVE" && (
                                    <button
                                      type="button"
                                      className={cx(styles.btn, styles.btnDanger)}
                                      onClick={() => choose({ user: u, action: "lock" })}
                                    >
                                      <Lock size={14} aria-hidden="true" /> {t("lock")}
                                    </button>
                                  )}
                                  {u.status === "DISABLE" && (
                                    <button
                                      type="button"
                                      className={cx(styles.btn, styles.btnSuccess)}
                                      onClick={() => choose({ user: u, action: "unlock" })}
                                    >
                                      <Unlock size={14} aria-hidden="true" /> {t("unlock")}
                                    </button>
                                  )}
                                </div>
                              </details>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              page={list.page}
              totalPages={list.totalPages}
              totalElements={list.totalElements}
              onChange={list.setPage}
            />
          </>
        )}
      </div>

      {drawerUser && (
        <User360Drawer
          key={drawerUser.userId}
          user={drawerUser}
          locale={locale}
          canManage={Boolean(currentUserId && drawerUser.userId !== currentUserId && drawerUser.version != null)}
          onClose={() => {
            if (shouldCloseDrawer({ hasDialogOpen: Boolean(selection || reauthOpen), busy })) {
              setDrawerUser(null);
            }
          }}
          onAction={(action) => choose({ user: drawerUser, action })}
        />
      )}

      {selection && !reauthOpen && (
        <ConfirmDialog
          title={actionTitle}
          body={
            <div className={styles.stack}>
              <p>
                {joinFullName(selection.user)} (@{selection.user.userName})
              </p>
              {selection.action === "edit" && (
                <>
                  {(["firstName", "lastName", "email", "phone"] as const).map((field) => (
                    <label key={field} className={styles.field}>
                      {t(field)}
                      <input
                        type={field === "email" ? "email" : field === "phone" ? "tel" : "text"}
                        required={field !== "phone"}
                        value={draft[field]}
                        disabled={busy}
                        onChange={(event) =>
                          setDraft((current) => ({ ...current, [field]: event.target.value }))
                        }
                      />
                    </label>
                  ))}
                  {!adminUserUpdate(selection.user, draft, reason) && <p className={styles.cellSub}>{t("noChanges")}</p>}
                  {!adminUserDraftValid(draft) && <p className={styles.stateError}>{t("invalidProfile")}</p>}
                </>
              )}
              <label className={styles.field}>
                {t("reason")}
                <textarea
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  disabled={busy}
                />
              </label>
              {notice && <Notice tone={notice.tone}>{notice.message}</Notice>}
            </div>
          }
          confirmLabel={t("confirm")}
          danger={selection.action === "lock" || selection.action === "revoke"}
          busy={busy}
          disabled={!reason.trim() || editInvalid}
          onConfirm={() => void runPendingAction(false)}
          onCancel={() => {
            setReauthOpen(false);
            setSelection(null);
          }}
        />
      )}

      <ReauthDialog
        open={reauthOpen}
        onReauthenticated={() => runPendingAction(true)}
        onCancel={() => setReauthOpen(false)}
      />
    </>
  );
}

function User360Drawer({
  user,
  locale,
  canManage,
  onClose,
  onAction,
}: {
  user: User;
  locale: string;
  canManage: boolean;
  onClose: () => void;
  onAction: (action: "edit" | "lock" | "unlock") => void;
}) {
  const t = useTranslations("adminOperations");
  const roles = Array.from(new Set((user.roles ?? []).map((r) => r.roleName)));
  const [state, setState] = useState<{
    loading: boolean;
    actor: AdminActorSummary | null;
    clientOrders: AdminOrderSummary[];
    providerOrders: AdminOrderSummary[];
    clientOrdersError: string | null;
    providerOrdersError: string | null;
  }>({
    loading: true,
    actor: null,
    clientOrders: [],
    providerOrders: [],
    clientOrdersError: null,
    providerOrdersError: null,
  });

  useEffect(() => {
    let active = true;
    const load = async () => {
      const [actorRes, clientOrdersRes] = await Promise.allSettled([
        adminApi.lookupActors([user.userId]),
        adminApi.listOrders({ clientId: user.userId, page: 0, size: 10 }),
      ]);

      let actor: AdminActorSummary | null = null;
      if (actorRes.status === "fulfilled") {
        const list = (actorRes.value?.result ?? []) as AdminActorSummary[];
        actor = list.find((a) => a.userId?.toLowerCase() === user.userId.toLowerCase()) ?? list[0] ?? null;
      }

      let clientOrders: AdminOrderSummary[] = [];
      let clientOrdersError: string | null = null;
      if (clientOrdersRes.status === "fulfilled") {
        clientOrders = (clientOrdersRes.value?.result?.data ?? []) as AdminOrderSummary[];
      } else {
        clientOrdersError = errorMessage(clientOrdersRes.reason, t);
      }

      let providerOrders: AdminOrderSummary[] = [];
      let providerOrdersError: string | null = null;
      if (actor?.providerProfileId) {
        try {
          const pRes = await adminApi.listOrders({ providerId: actor.providerProfileId, page: 0, size: 10 });
          providerOrders = (pRes?.result?.data ?? []) as AdminOrderSummary[];
        } catch (err) {
          providerOrdersError = errorMessage(err, t);
        }
      }

      if (active) {
        setState({ loading: false, actor, clientOrders, providerOrders, clientOrdersError, providerOrdersError });
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [user.userId, t]);

  return (
    <Drawer
      open
      title={t("user360Title")}
      sub={
        <div className={styles.badgeRow}>
          <span>{joinFullName(user)}</span>
          <StatusBadge status={user.status} />
        </div>
      }
      onClose={onClose}
      footer={
        <>
          {canManage && (
            <>
              {user.status === "ACTIVE" && <button type="button" className={styles.btn} onClick={() => onAction("edit")}>
                {t("editUser")}
              </button>}
              {user.status === "ACTIVE" && (
                <button type="button" className={cx(styles.btn, styles.btnDanger)} onClick={() => onAction("lock")}>
                  <Lock size={14} aria-hidden="true" /> {t("lock")}
                </button>
              )}
              {user.status === "DISABLE" && (
                <button type="button" className={cx(styles.btn, styles.btnSuccess)} onClick={() => onAction("unlock")}>
                  <Unlock size={14} aria-hidden="true" /> {t("unlock")}
                </button>
              )}
            </>
          )}
          <button type="button" className={styles.btn} onClick={onClose}>
            {t("close")}
          </button>
        </>
      }
    >
      <div className={styles.stack}>
        <section className={styles.sectionCard}>
          <h3 className={styles.sectionHeading}>{t("user360Account")}</h3>
          <ActorBadge id={user.userId} actor={state.actor} showRole />
          <div className={styles.detailGrid}>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("user360UserName")}</span>
              <span className={styles.detailValue}>@{user.userName || "—"}</span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("email")}</span>
              <span className={styles.detailValue}>{user.email || "—"}</span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("phone")}</span>
              <span className={styles.detailValue}>{user.phone || "—"}</span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("createdAt")}</span>
              <span className={styles.detailValue}>{formatDate(user.createdAt, locale)}</span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("user360Version")}</span>
              <span className={styles.mono}>{user.version ?? "—"}</span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("roles")}</span>
              <div className={styles.badgeRow}>
                {roles.length
                  ? roles.map((r) => (
                      <span key={r} className={cx(styles.badge, ROLE_TONE[r])}>
                        {r}
                      </span>
                    ))
                  : "—"}
              </div>
            </div>
          </div>
        </section>

        <section className={styles.sectionCard}>
          <h3 className={styles.sectionHeading}>{t("user360Provider")}</h3>
          {state.loading ? (
            <p className={styles.cellSub}>{t("loading")}</p>
          ) : state.actor?.providerProfileId ? (
            <div className={styles.stack} style={{ gap: 10 }}>
              {state.actor.isFinanciallyRestricted && (
                <div className={styles.dangerBanner} role="alert">
                  <AlertTriangle size={16} aria-hidden="true" />
                  <span>{t("providerRestrictedWarning")}</span>
                </div>
              )}
              <div className={styles.detailGrid}>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>{t("providerColumn")}</span>
                  <span className={styles.detailValue}>
                    {state.actor.businessName || t("providerUnnamed")}
                  </span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>{t("user360ProviderType")}</span>
                  <span className={styles.detailValue}>
                    {state.actor.providerType
                      ? t(`providerType${state.actor.providerType}`)
                      : "—"}
                  </span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>{t("user360Verification")}</span>
                  <div>
                    <StatusBadge status={state.actor.verificationStatus} />
                  </div>
                </div>
              </div>
              <div>
                <Link
                  href={`/${locale}/admin/providers?query=${encodeURIComponent(
                    state.actor.businessName || state.actor.providerProfileId,
                  )}`}
                  className={styles.btn}
                >
                  {t("user360OpenProvider")}
                </Link>
              </div>
            </div>
          ) : (
            <p className={styles.cellSub}>{t("user360NoProvider")}</p>
          )}
        </section>

        <section className={styles.sectionCard}>
          <h3 className={styles.sectionHeading}>{t("user360ClientOrders")}</h3>
          {state.clientOrdersError && <Notice tone="error">{state.clientOrdersError}</Notice>}
          {state.loading ? (
            <p className={styles.cellSub}>{t("loading")}</p>
          ) : shouldShowEmptyState({
              loading: state.loading,
              error: state.clientOrdersError,
              count: state.clientOrders.length,
            }) ? (
            <p className={styles.cellSub}>{t("user360NoOrders")}</p>
          ) : state.clientOrders.length > 0 ? (
            <OrderMiniList orders={state.clientOrders} locale={locale} />
          ) : null}
        </section>

        {state.actor?.providerProfileId && (
          <section className={styles.sectionCard}>
            <h3 className={styles.sectionHeading}>{t("user360ProviderOrders")}</h3>
            {state.providerOrdersError && <Notice tone="error">{state.providerOrdersError}</Notice>}
            {state.loading ? (
              <p className={styles.cellSub}>{t("loading")}</p>
            ) : shouldShowEmptyState({
                loading: state.loading,
                error: state.providerOrdersError,
                count: state.providerOrders.length,
              }) ? (
              <p className={styles.cellSub}>{t("user360NoOrders")}</p>
            ) : state.providerOrders.length > 0 ? (
              <OrderMiniList orders={state.providerOrders} locale={locale} />
            ) : null}
          </section>
        )}
      </div>
    </Drawer>
  );
}

function OrderMiniList({ orders, locale }: { orders: AdminOrderSummary[]; locale: string }) {
  const t = useTranslations("adminOperations");
  return (
    <ul className={styles.miniList}>
      {orders.map((order) => (
        <li key={order.orderId} className={styles.miniListItem}>
          <div className={styles.miniListHeader}>
            <span className={styles.cellMain}>{order.orderNumber || order.title || order.orderId}</span>
            <StatusBadge status={order.orderStatus} />
          </div>
          {order.title && <div className={styles.cellSub}>{order.title}</div>}
          <div className={styles.miniListHeader}>
            <span className={styles.cellSub}>
              {formatMoney(locale, order.totalAmount, order.currency || "VND")} · {formatDate(order.createdAt, locale)}
            </span>
            <Link href={`/${locale}/admin/monitoring?orderId=${encodeURIComponent(order.orderId)}`} className={styles.btn}>
              {t("user360OpenOrder")}
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}
