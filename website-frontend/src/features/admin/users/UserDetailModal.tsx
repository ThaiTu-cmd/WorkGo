"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { apiErrorMessage, classifyApiError } from "@/lib/api/errors";
import adminApi from "@/marketplace/api/adminApi";
import { useAdmin } from "../AdminShell";
import { sectionLabelKey } from "../adminPolicy";
import { shortCode } from "../adminFilter";
import { formatAdminTimestamp } from "../components/AdminDateCell";
import { AdminDetailPair } from "../components/AdminDetailPair";
import { AdminModal } from "../components/AdminModal";
import { AdminRoleBadges } from "../components/AdminRoleBadges";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { CopyIdButton } from "../components/CopyIdButton";
import {
  OTHER_REASON,
  ReasonRadioField,
  resolveSelectedReason,
} from "../components/ReasonRadioField";
import { SlideConfirm } from "../components/SlideConfirm";
import shared from "../components/AdminShared.module.css";

export type AdminUserRow = {
  userId: string;
  userName: string;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  status: string;
  createdAt?: string | null;
  roles?: { roleName: string }[] | null;
  hasProviderProfile?: boolean | null;
  version?: number | null;
};

const ASSIGNABLE_ROLES = ["ADMIN", "PROVIDER"] as const;
type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];
const isAssignableRole = (name: string): name is AssignableRole =>
  (ASSIGNABLE_ROLES as readonly string[]).includes(name);

type ConfirmOp = "edit" | "lock" | "roles" | null;
type FieldErrors = Partial<Record<"firstName" | "lastName" | "email" | "phone", string>>;

type Props = {
  user: AdminUserRow | null;
  onClose: () => void;
};

function displayName(user: AdminUserRow) {
  return [user.lastName, user.firstName].filter(Boolean).join(" ") || user.userName;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[0-9+\-\s]{8,20}$/;

export function UserDetailModal({ user, onClose }: Props) {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { role, actorId, isSuperAdmin, sessionKey } = useAdmin();

  const [confirmOp, setConfirmOp] = useState<ConfirmOp>(null);
  const [sliderOpen, setSliderOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [lockOption, setLockOption] = useState("");
  const [lockCustom, setLockCustom] = useState("");
  const [selectedRoles, setSelectedRoles] = useState<AssignableRole[]>([]);

  const resetAll = () => {
    setConfirmOp(null);
    setSliderOpen(false);
    setActionError(null);
    setFieldErrors({});
    setLockOption("");
    setLockCustom("");
  };

  const closeAll = () => {
    resetAll();
    onClose();
  };

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "users"] });
    await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "stats"] });
  };

  const mapError = (error: unknown) => {
    const info = classifyApiError(error);
    if (info.code === 1034) return t("users.reauthError");
    if (info.code === 1024) return t("users.providerRequiresProfile");
    return apiErrorMessage(error, (key) => tErr(key));
  };

  const unlockMutation = useMutation({
    mutationFn: (target: AdminUserRow) =>
      adminApi.unlockUser(target.userId, {
        version: target.version ?? 0,
        reason: "ACCOUNT_UNLOCK_CONFIRMED",
      }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("users.unlockSuccess") });
      await invalidate();
      closeAll();
    },
    onError: (error) => setActionError(mapError(error)),
  });

  const updateMutation = useMutation({
    mutationFn: (target: AdminUserRow) =>
      adminApi.updateUser(target.userId, {
        firstName: firstName.trim() || undefined,
        lastName: lastName.trim() || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        version: target.version ?? 0,
        reason: "ACCOUNT_UPDATED",
      }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("users.updateSuccess") });
      await invalidate();
      closeAll();
    },
    onError: (error) => setActionError(mapError(error)),
  });

  const lockMutation = useMutation({
    mutationFn: ({ target, reason }: { target: AdminUserRow; reason: string }) =>
      adminApi.deleteUser(target.userId, {
        version: target.version ?? 0,
        reason,
      }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("users.lockSuccess") });
      await invalidate();
      closeAll();
    },
    onError: (error) => setActionError(mapError(error)),
  });

  const rolesMutation = useMutation({
    mutationFn: ({ target, nextRoles }: { target: AdminUserRow; nextRoles: string[] }) =>
      adminApi.replaceUserRoles(target.userId, {
        roles: nextRoles,
        expectedVersion: target.version ?? 0,
        reason: "ACCOUNT_ROLES_UPDATED",
      }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("users.rolesSuccess") });
      await invalidate();
      closeAll();
    },
    onError: (error) => setActionError(mapError(error)),
  });

  const busy =
    unlockMutation.isPending ||
    updateMutation.isPending ||
    lockMutation.isPending ||
    rolesMutation.isPending;

  const roles = (user?.roles ?? []).map((item) => item.roleName);
  const hadAdmin = roles.includes("ADMIN");
  const isSuperTarget = roles.includes("SUPER_ADMIN");
  const isPrivileged = hadAdmin || isSuperTarget;
  const isSelf = Boolean(user && user.userId === actorId);

  const canManage = Boolean(user && !isSelf && (isSuperAdmin || !isPrivileged));
  const canEdit = Boolean(canManage && user?.status === "ACTIVE");
  const canLock = Boolean(canManage && user?.status === "ACTIVE");
  const canUnlock = Boolean(canManage && user?.status === "DISABLE");
  const canManageRoles = Boolean(user && isSuperAdmin && !isSelf && !isSuperTarget && user.status === "ACTIVE");

  const openOp = (op: ConfirmOp) => {
    setActionError(null);
    setFieldErrors({});
    if (op === "edit" && user) {
      setFirstName(user.firstName ?? "");
      setLastName(user.lastName ?? "");
      setEmail(user.email ?? "");
      setPhone(user.phone ?? "");
    }
    if (op === "lock") {
      setLockOption("");
      setLockCustom("");
    }
    if (op === "roles") {
      setSelectedRoles(roles.filter(isAssignableRole));
    }
    setConfirmOp(op);
  };

  const validateEdit = (): boolean => {
    const errors: FieldErrors = {};
    if (email.trim() && !EMAIL_RE.test(email.trim())) errors.email = t("users.validationError");
    if (phone.trim() && !PHONE_RE.test(phone.trim())) errors.phone = t("users.validationError");
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const resolvedLockReason = resolveSelectedReason(lockOption, lockCustom);
  const lockReasons = (t.raw("users.lockReasons") as string[]) ?? [];
  const lockReasonError =
    lockOption === OTHER_REASON && !lockCustom.trim() ? t("users.reasonRequired") : null;

  const initialAssignable = roles.filter(isAssignableRole);
  const canToggleProvider = Boolean(user?.hasProviderProfile) || initialAssignable.includes("PROVIDER");
  const isRevokingRole = initialAssignable.some((item) => !selectedRoles.includes(item));
  const roleChanged =
    initialAssignable.length !== selectedRoles.length ||
    initialAssignable.some((item) => !selectedRoles.includes(item));
  const nextRoles = [
    ...roles.filter((item) => !isAssignableRole(item)),
    ...selectedRoles,
  ];

  const toggleRole = (roleName: AssignableRole, checked: boolean) => {
    setSelectedRoles((prev) =>
      checked
        ? (prev.includes(roleName) ? prev : [...prev, roleName])
        : prev.filter((item) => item !== roleName),
    );
  };

  const code = user ? shortCode("US", user.userId) : "";

  const summaryBlock = user ? (
    <div className={shared.summary}>
      <AdminStatusBadge status={user.status} />
      <h2>{displayName(user)}</h2>
      <div className={shared.pairs}>
        <AdminDetailPair label={t("users.email")} value={user.email || t("users.missing")} />
        <AdminDetailPair label={t("users.phone")} value={user.phone || t("users.missing")} />
        <AdminDetailPair label={t("users.roles")} value={<AdminRoleBadges roles={roles} align="end" />} />
        <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(user.createdAt, locale)} />
      </div>
    </div>
  ) : null;

  const hasDetailActions = canUnlock || canLock || canEdit || canManageRoles;

  return (
    <>
      <AdminModal
        open={Boolean(user) && !confirmOp}
        onOpenChange={(open) => {
          if (!open) closeAll();
        }}
        dismissible={!sliderOpen && !busy}
        title={
          user ? (
            <span className={shared.titleRow}>
              <span>{t(sectionLabelKey(role, "users"))} · {code}</span>
              <CopyIdButton value={user.userId} label={t("copyId")} copiedMessage={t("copiedId")} />
            </span>
          ) : ""
        }
        actions={
          user && hasDetailActions ? (
            <>
              {canLock && (
                <Button variant="secondary" disabled={busy} onClick={() => openOp("lock")}>
                  {t("users.lockAccount")}
                </Button>
              )}
              {canEdit && (
                <Button variant={canManageRoles ? "secondary" : "dark"} disabled={busy} onClick={() => openOp("edit")}>
                  {t("users.editProfile")}
                </Button>
              )}
              {canUnlock && (
                <SlideConfirm
                  tone="positive"
                  buttonVariant={canManageRoles ? "secondary" : "dark"}
                  triggerLabel={t("users.unlock")}
                  sliderLabel={t("users.unlockSlide")}
                  loading={unlockMutation.isPending}
                  onOpenChange={setSliderOpen}
                  onConfirm={() => unlockMutation.mutateAsync(user)}
                />
              )}
              {canManageRoles && (
                <Button variant="dark" disabled={busy} onClick={() => openOp("roles")}>
                  {t("users.classifyRoles")}
                </Button>
              )}
            </>
          ) : undefined
        }
      >
        {summaryBlock}
        {actionError && <p className={shared.inlineError} role="alert">{actionError}</p>}
      </AdminModal>

      <AdminModal
        open={Boolean(user) && confirmOp !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmOp(null);
            setSliderOpen(false);
            setActionError(null);
          }
        }}
        dismissible={!sliderOpen && !busy}
        title={
          confirmOp === "edit"
            ? t("users.editProfile")
            : confirmOp === "lock"
              ? t("users.lockAccount")
              : t("users.classifyRoles")
        }
        actions={
          user && confirmOp ? (
            <>
              <Button variant="secondary" disabled={busy} onClick={() => setConfirmOp(null)}>
                {t("common.cancel")}
              </Button>
              {confirmOp === "edit" && (
                <SlideConfirm
                  tone="positive"
                  buttonVariant="dark"
                  triggerLabel={t("common.confirm")}
                  sliderLabel={t("users.saveSlide")}
                  disabled={Object.keys(fieldErrors).length > 0}
                  loading={updateMutation.isPending}
                  onOpenChange={setSliderOpen}
                  onConfirm={() => {
                    if (!validateEdit()) return;
                    return updateMutation.mutateAsync(user);
                  }}
                />
              )}
              {confirmOp === "lock" && (
                <SlideConfirm
                  tone="danger"
                  buttonVariant="dark"
                  triggerLabel={t("common.confirm")}
                  sliderLabel={t("users.lockSlide")}
                  disabled={!resolvedLockReason}
                  loading={lockMutation.isPending}
                  onOpenChange={setSliderOpen}
                  onConfirm={() => lockMutation.mutateAsync({ target: user, reason: resolvedLockReason })}
                />
              )}
              {confirmOp === "roles" && (
                <SlideConfirm
                  tone={isRevokingRole ? "danger" : "positive"}
                  buttonVariant="dark"
                  triggerLabel={t("common.confirm")}
                  sliderLabel={t("users.roleSlide")}
                  disabled={!roleChanged}
                  loading={rolesMutation.isPending}
                  onOpenChange={setSliderOpen}
                  onConfirm={() => rolesMutation.mutateAsync({ target: user, nextRoles })}
                />
              )}
            </>
          ) : undefined
        }
      >
        {summaryBlock}

        {confirmOp === "edit" && (
          <div className={shared.stack}>
            <div className={shared.twoCol}>
              <Input
                label={t("users.lastName")}
                value={lastName}
                error={fieldErrors.lastName}
                onChange={(event) => {
                  setLastName(event.target.value);
                  setFieldErrors((prev) => ({ ...prev, lastName: undefined }));
                }}
              />
              <Input
                label={t("users.firstName")}
                value={firstName}
                error={fieldErrors.firstName}
                onChange={(event) => {
                  setFirstName(event.target.value);
                  setFieldErrors((prev) => ({ ...prev, firstName: undefined }));
                }}
              />
            </div>
            <Input
              label={t("users.email")}
              type="email"
              value={email}
              error={fieldErrors.email}
              onChange={(event) => {
                const val = event.target.value;
                setEmail(val);
                setFieldErrors((prev) => ({
                  ...prev,
                  email: val.trim() && !EMAIL_RE.test(val.trim()) ? t("users.validationError") : undefined,
                }));
              }}
            />
            <Input
              label={t("users.phone")}
              value={phone}
              error={fieldErrors.phone}
              onChange={(event) => {
                const val = event.target.value;
                setPhone(val);
                setFieldErrors((prev) => ({
                  ...prev,
                  phone: val.trim() && !PHONE_RE.test(val.trim()) ? t("users.validationError") : undefined,
                }));
              }}
            />
          </div>
        )}

        {confirmOp === "lock" && (
          <ReasonRadioField
            legend={t("users.reasonLegend")}
            options={lockReasons}
            otherLabel={t("users.otherReason")}
            otherPlaceholder={t("users.otherReasonPlaceholder")}
            selected={lockOption}
            customReason={lockCustom}
            error={lockReasonError}
            onSelect={setLockOption}
            onCustomChange={setLockCustom}
          />
        )}

        {confirmOp === "roles" && (
          <div className={shared.stack}>
            <p className={shared.notice}>{t("users.rolesHint")}</p>
            {ASSIGNABLE_ROLES.map((roleName) => {
              const checked = selectedRoles.includes(roleName);
              const disabled = roleName === "PROVIDER" && !canToggleProvider;
              return (
                <label
                  key={roleName}
                  className={`${shared.checkboxRow} ${disabled ? shared.checkboxRowDisabled : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled || busy}
                    onChange={(event) => toggleRole(roleName, event.target.checked)}
                  />
                  <span className={shared.checkboxText}>
                    <span>{t(`roles.${roleName}` as "roles.ADMIN")}</span>
                    {disabled && (
                      <small className={shared.checkboxHint}>{t("users.providerRequiresProfile")}</small>
                    )}
                  </span>
                </label>
              );
            })}
            <AdminDetailPair
              label={t("users.roles")}
              value={<AdminRoleBadges roles={nextRoles} align="end" />}
            />
          </div>
        )}

        {actionError && <p className={shared.inlineError} role="alert">{actionError}</p>}
      </AdminModal>
    </>
  );
}
