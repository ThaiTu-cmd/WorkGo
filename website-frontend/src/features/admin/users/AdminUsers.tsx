"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { DataTable } from "@/components/ui/DataTable";
import { apiErrorMessage } from "@/lib/api/errors";
import adminApi from "@/marketplace/api/adminApi";
import { useAdmin } from "../AdminShell";
import { groupLabelKeyForSection, sectionLabelKey } from "../adminPolicy";
import {
  USER_SEARCH_FIELDS,
  buildUserListParams,
  shortCode,
  validateDateRange,
  type AdminFilterState,
} from "../adminFilter";
import { AdminDateCell } from "../components/AdminDateCell";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminPagination } from "../components/AdminPagination";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { UserDetailModal, type AdminUserRow } from "./UserDetailModal";
import shared from "../components/AdminShared.module.css";

const EMPTY_FILTER: AdminFilterState = {
  query: "",
  fields: [],
  status: "",
  from: "",
  to: "",
  page: 0,
  size: 10,
};

type UserPageResult = {
  data?: AdminUserRow[];
  totalElements?: number;
  totalPages?: number;
  currentPage?: number;
};

function fullName(user: AdminUserRow) {
  return [user.lastName, user.firstName].filter(Boolean).join(" ") || user.userName;
}

export default function AdminUsers() {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const { role, sessionKey } = useAdmin();

  const [draft, setDraft] = useState<AdminFilterState>(EMPTY_FILTER);
  const [applied, setApplied] = useState<AdminFilterState>(EMPTY_FILTER);
  const [selectedUser, setSelectedUser] = useState<AdminUserRow | null>(null);

  const dateErrorKey = validateDateRange(draft.from, draft.to);
  const dateError = dateErrorKey ? t(`users.${dateErrorKey}`) : null;

  const queryParams = useMemo(() => buildUserListParams(applied), [applied]);

  const usersQuery = useQuery({
    queryKey: ["admin", sessionKey, "users", queryParams],
    queryFn: async () => (await adminApi.listUsers(queryParams))?.result as UserPageResult,
  });

  const rows = usersQuery.data?.data ?? [];
  const totalElements = usersQuery.data?.totalElements ?? 0;
  const totalPages = usersQuery.data?.totalPages ?? 0;

  const statusOptions = [
    { value: "ACTIVE", label: t("users.active") },
    { value: "DISABLE", label: t("users.disabled") },
  ];

  const columnOptions = [
    { key: USER_SEARCH_FIELDS[0], label: t("users.account") },
    { key: USER_SEARCH_FIELDS[1], label: t("users.roles") },
    { key: USER_SEARCH_FIELDS[2], label: t("users.status") },
    { key: USER_SEARCH_FIELDS[3], label: t("users.time") },
  ];

  const commitFilter = (next: AdminFilterState) => {
    setDraft(next);
    if (!validateDateRange(next.from, next.to)) {
      setApplied({ ...next, page: 0 });
    }
  };

  const resetFilter = () => {
    setDraft(EMPTY_FILTER);
    setApplied(EMPTY_FILTER);
  };

  const pageTitle = t(sectionLabelKey(role, "users"));
  const groupTitle = t(groupLabelKeyForSection(role, "users"));

  return (
    <>
      <AdminPageHeader breadcrumb={`${groupTitle} / ${pageTitle}`} title={pageTitle} />

      <section className={shared.card}>
        <AdminTableToolbar
          searchAriaLabel={t("users.search")}
          searchPlaceholder={t("users.searchPlaceholder")}
          query={draft.query}
          onQueryChange={(query) => commitFilter({ ...draft, query, page: 0 })}
          statusAriaLabel={t("users.status")}
          allStatusesLabel={t("users.allStatuses")}
          statusOptions={statusOptions}
          status={draft.status}
          onStatusChange={(status) => commitFilter({ ...draft, status, page: 0 })}
          columnsLabel={t("users.columns")}
          columnsAriaLabel={t("users.columnsAria")}
          columns={columnOptions}
          selectedColumns={draft.fields}
          onColumnsChange={(fields) => commitFilter({ ...draft, fields, page: 0 })}
          showDateRange
          from={draft.from}
          to={draft.to}
          fromAriaLabel={t("users.fromDate")}
          toAriaLabel={t("users.toDate")}
          dateError={dateError}
          onFromChange={(from) => commitFilter({ ...draft, from, page: 0 })}
          onToChange={(to) => commitFilter({ ...draft, to, page: 0 })}
          resetLabel={t("users.reset")}
          onSubmit={() => commitFilter({ ...draft, page: 0 })}
          onReset={resetFilter}
        />

        <DataTable
          className={shared.innerTable}
          headers={[
            t("users.account"),
            t("users.roles"),
            t("users.status"),
            t("users.time"),
            "",
          ]}
          loading={usersQuery.isPending}
          error={usersQuery.isError ? apiErrorMessage(usersQuery.error, (key) => tErr(key)) : null}
          empty={!usersQuery.isPending && !usersQuery.isError && rows.length === 0}
          onRetry={() => void usersQuery.refetch()}
          pagination={
            totalElements > 0 ? (
              <AdminPagination
                page={applied.page}
                pageSize={applied.size}
                totalPages={totalPages}
                totalElements={totalElements}
                onChange={(page) => setApplied((prev) => ({ ...prev, page }))}
              />
            ) : undefined
          }
        >
          {rows.map((user) => {
            const name = fullName(user);
            const roleText = (user.roles ?? [])
              .map((item) => t(`roles.${item.roleName}` as "roles.CLIENT"))
              .join(" · ");
            return (
              <tr
                key={user.userId}
                className={shared.row}
                onClick={() => setSelectedUser(user)}
              >
                <td>
                  <div className={shared.primaryText}>
                    <strong>{name}</strong>
                    <small title={user.userId}>{shortCode("US", user.userId)}</small>
                  </div>
                </td>
                <td className={shared.wrapCell}>{roleText || t("users.missing")}</td>
                <td>
                  <AdminStatusBadge status={user.status} />
                </td>
                <td>
                  <AdminDateCell value={user.createdAt} />
                </td>
                <td className={shared.actionCell}>
                  <button
                    type="button"
                    className={shared.rowBtn}
                    aria-label={t("users.view", { name })}
                    onClick={(event) => {
                      event.stopPropagation();
                      setSelectedUser(user);
                    }}
                  >
                    <ChevronRight size={17} aria-hidden="true" />
                  </button>
                </td>
              </tr>
            );
          })}
        </DataTable>
      </section>

      <UserDetailModal
        user={selectedUser}
        onClose={() => setSelectedUser(null)}
      />
    </>
  );
}
