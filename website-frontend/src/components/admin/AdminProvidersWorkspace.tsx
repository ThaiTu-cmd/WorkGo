"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Eye, RefreshCw, ShieldAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { adminApi, ApiError, joinFullName, trustApi } from "@/components/shell/backend";
import { DataTable } from "@/components/ui";
import {
  ActorBadge,
  AdminTable,
  ConfirmDialog,
  Drawer,
  FilterBar,
  Notice,
  PageHeader,
  Pagination,
  StatusBadge,
  VERIFICATION_TRANSITIONS,
  cx,
  downloadAdminFile,
  errorMessage,
  formatDate,
  shortId,
  useAdminArray,
  useAdminList,
} from "./ui";
import {
  KYC_STATUS_FILTERS,
  PROVIDER_STATUS_FILTERS,
  buildProviderWorkspaceUrlParams,
  fetchVerificationsForProvider,
  getReputationBand,
  getSanctionStatus,
  isProviderFinanciallyRestricted,
  shouldCloseDrawer,
  shouldShowEmptyState,
  type ProviderVerificationItem,
} from "./identityWorkspaceModel";
import styles from "./admin.module.css";

type Provider = {
  providerProfileId: string;
  providerType?: string;
  businessName?: string;
  bio?: string;
  headline?: string;
  serviceArea?: string;
  yearsOfExperience?: number;
  verificationStatus: string;
  ratingAvg?: number;
  ratingCount?: number;
  completedOrderCount?: number;
  acceptingOrders?: boolean;
  isAcceptingOrders?: boolean;
  financiallyRestricted?: boolean;
  isFinanciallyRestricted?: boolean;
  joinedAt?: string;
  userId?: string;
};

type UserSummary = {
  userId: string;
  firstName?: string;
  lastName?: string;
  userName?: string;
  email?: string;
  phone?: string;
  status?: string;
  roles?: { roleName: string }[];
};

type SanctionRow = {
  id: string;
  providerId: string;
  scope: string;
  reason: string;
  reference: string;
  effectiveAt: string;
  expiresAt?: string | null;
  revokedAt?: string | null;
};

type VerificationDocument = {
  verificationDocumentId: string;
  originalName: string;
  mimeType: string;
  createdAt: string;
};

const TYPE_LABEL_KEY: Record<string, "providerTypeINDIVIDUAL" | "providerTypeCOMPANY"> = {
  INDIVIDUAL: "providerTypeINDIVIDUAL",
  COMPANY: "providerTypeCOMPANY",
};

const KYC_TYPE_KEY: Record<
  string,
  "kycTypeIDENTITY_CARD" | "kycTypeBUSINESS_LICENSE" | "kycTypeTAX_CODE" | "kycTypePROFESSIONAL_CERT"
> = {
  IDENTITY_CARD: "kycTypeIDENTITY_CARD",
  BUSINESS_LICENSE: "kycTypeBUSINESS_LICENSE",
  TAX_CODE: "kycTypeTAX_CODE",
  PROFESSIONAL_CERT: "kycTypePROFESSIONAL_CERT",
};

const ACTION_META: Record<
  string,
  {
    labelKey: "providerActionVerify" | "providerActionReject" | "providerActionSuspend";
    confirmKey: "providerConfirmVerify" | "providerConfirmReject" | "providerConfirmSuspend";
    className: string;
  }
> = {
  VERIFIED: {
    labelKey: "providerActionVerify",
    confirmKey: "providerConfirmVerify",
    className: styles.btnSuccess,
  },
  REJECTED: {
    labelKey: "providerActionReject",
    confirmKey: "providerConfirmReject",
    className: styles.btnDanger,
  },
  SUSPENDED: {
    labelKey: "providerActionSuspend",
    confirmKey: "providerConfirmSuspend",
    className: styles.btnDanger,
  },
};

export default function AdminProvidersWorkspace({
  initialTab = "profiles",
}: {
  initialTab?: "profiles" | "verifications";
}) {
  const t = useTranslations("adminOperations");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [tab, setTab] = useState<"profiles" | "verifications">(initialTab);
  const urlStatus = searchParams.get("status");
  const urlQuery = searchParams.get("query") ?? "";

  const profileStatus =
    urlStatus && (PROVIDER_STATUS_FILTERS as readonly string[]).includes(urlStatus) ? urlStatus : "ALL";
  const kycStatus =
    urlStatus && (KYC_STATUS_FILTERS as readonly string[]).includes(urlStatus) ? urlStatus : "PENDING";
  const query = urlQuery.trim();

  // Keep input synced with external same-route ?query= changes without effects or remounting drawers.
  const [searchInput, setSearchInput] = useState({ urlQuery, value: urlQuery });
  const searchText = searchInput.urlQuery === urlQuery ? searchInput.value : urlQuery;

  const [drawerProvider, setDrawerProvider] = useState<Provider | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const profileList = useAdminList<Provider>(
    (page) => adminApi.listProviders({ status: profileStatus, page, size: 12, query }),
    `providers:${profileStatus}:${query}:${refreshTick}`,
  );
  const kycList = useAdminList<ProviderVerificationItem>(
    (page) => adminApi.listVerifications({ status: kycStatus, page, size: 12 }),
    `verifications:${kycStatus}:${refreshTick}`,
  );

  const [pendingProfile, setPendingProfile] = useState<{ provider: Provider; next: string } | null>(null);
  const [pendingKyc, setPendingKyc] = useState<{ item: ProviderVerificationItem; next: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [inlineVerificationId, setInlineVerificationId] = useState<string | null>(null);

  const updateUrlParams = (patch: { status?: string; query?: string | null }) => {
    const params = buildProviderWorkspaceUrlParams(searchParams.toString(), patch);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  };

  const openProvider360ById = async (providerProfileId: string) => {
    if (!providerProfileId || drawerLoading) return;
    setDrawerLoading(true);
    setNotice(null);
    try {
      const res = await adminApi.getProvider(providerProfileId);
      const profile = res?.result as Provider | undefined;
      if (profile?.providerProfileId) {
        setDrawerProvider(profile);
      }
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err, t) });
    } finally {
      setDrawerLoading(false);
    }
  };

  const confirmProfileChange = async () => {
    if (!pendingProfile || busy) return;
    setBusy(true);
    try {
      await adminApi.setProviderStatus(pendingProfile.provider.providerProfileId, pendingProfile.next);
      setNotice({
        tone: "success",
        text: t("providerStatusUpdated", {
          name: pendingProfile.provider.businessName || t("providerUnnamed"),
          status: t(`status${pendingProfile.next}`),
        }),
      });
      if (drawerProvider?.providerProfileId === pendingProfile.provider.providerProfileId) {
        setDrawerProvider({ ...drawerProvider, verificationStatus: pendingProfile.next });
      }
      setRefreshTick((n) => n + 1);
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err, t) });
    } finally {
      setBusy(false);
      setPendingProfile(null);
    }
  };

  const confirmKycChange = async () => {
    if (!pendingKyc || busy) return;
    setBusy(true);
    try {
      await adminApi.reviewVerification(pendingKyc.item.providerVerificationId, pendingKyc.next);
      setNotice({
        tone: "success",
        text: t("kycStatusUpdated", { status: t(`status${pendingKyc.next}`) }),
      });
      setRefreshTick((n) => n + 1);
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err, t) });
    } finally {
      setBusy(false);
      setPendingKyc(null);
    }
  };

  const reloadCurrent = () => {
    setRefreshTick((n) => n + 1);
  };

  return (
    <>
      <PageHeader title={t("providersWorkspaceTitle")} sub={t("providersWorkspaceSub")}>
        <button type="button" className={styles.btn} onClick={reloadCurrent}>
          <RefreshCw size={14} aria-hidden="true" /> {t("reload")}
        </button>
      </PageHeader>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <div className={styles.tabs} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "profiles"}
          className={cx(styles.tab, tab === "profiles" && styles.tabActive)}
          onClick={() => setTab("profiles")}
        >
          {t("tabProviderProfiles")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "verifications"}
          className={cx(styles.tab, tab === "verifications" && styles.tabActive)}
          onClick={() => setTab("verifications")}
        >
          {t("tabKycQueue")}
        </button>
      </div>

      {tab === "profiles" && (
        <>
          <div className={styles.tabs} role="tablist" aria-label={t("statusFilter")}>
            {PROVIDER_STATUS_FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                role="tab"
                aria-selected={profileStatus === st}
                className={cx(styles.tab, profileStatus === st && styles.tabActive)}
                onClick={() => {
                  updateUrlParams({ status: st });
                }}
              >
                {t(`status${st}`)}
              </button>
            ))}
          </div>

          <FilterBar
            onSubmit={(event) => {
              event.preventDefault();
              updateUrlParams({ query: searchText.trim() || null });
            }}
            onReset={() => {
              setSearchInput({ urlQuery: "", value: "" });
              updateUrlParams({ status: "ALL", query: null });
            }}
          >
            <label className={styles.field}>
              {t("search")}
              <input
                aria-label={t("searchProviders")}
                placeholder={t("searchProviders")}
                value={searchText}
                onChange={(event) => setSearchInput({ urlQuery, value: event.target.value })}
              />
            </label>
            <button type="submit" className={cx(styles.btn, styles.btnPrimary)}>
              {t("search")}
            </button>
          </FilterBar>

          <DataTable
            headers={[
              t("providerColumn"),
              t("providerTypeLabel"),
              t("providerRatingCol"),
              t("createdAt"),
              t("status"),
              t("actions"),
            ]}
            loading={profileList.loading}
            error={profileList.error}
            empty={!profileList.items.length}
            onRetry={profileList.reload}
            pagination={
              <Pagination
                page={profileList.page}
                totalPages={profileList.totalPages}
                totalElements={profileList.totalElements}
                onChange={profileList.setPage}
              />
            }
          >
            {profileList.items.map((p) => {
              const restricted = isProviderFinanciallyRestricted(p, null);
              const typeKey = TYPE_LABEL_KEY[p.providerType ?? ""];
              return (
                <tr
                  key={p.providerProfileId}
                  className={styles.rowClickable}
                  onClick={() => setDrawerProvider(p)}
                >
                  <td>
                    <div className={styles.cellMain}>{p.businessName || t("providerUnnamed")}</div>
                    {p.bio && (
                      <div className={styles.cellSub}>
                        {p.bio.length > 90 ? `${p.bio.slice(0, 90)}…` : p.bio}
                      </div>
                    )}
                    <div className={styles.cellSub}>
                      {t("providerOwner")}: <ActorBadge id={p.userId} />
                    </div>
                  </td>
                  <td>{typeKey ? t(typeKey) : p.providerType || "—"}</td>
                  <td>
                    {p.ratingCount ? `${(p.ratingAvg ?? 0).toFixed(1)} (${p.ratingCount})` : "—"}
                    <div className={styles.cellSub}>
                      {t("providerCompletedOrders", { count: p.completedOrderCount ?? 0 })}
                    </div>
                  </td>
                  <td>{formatDate(p.joinedAt, locale)}</td>
                  <td>
                    <div className={styles.badgeRow}>
                      <StatusBadge status={p.verificationStatus} />
                      {restricted && (
                        <span className={cx(styles.badge, styles.badgeDanger)}>
                          {t("actorRestricted")}
                        </span>
                      )}
                    </div>
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={styles.btn}
                        onClick={() => setDrawerProvider(p)}
                      >
                        <Eye size={14} aria-hidden="true" /> {t("providerView360")}
                      </button>
                      {(VERIFICATION_TRANSITIONS[p.verificationStatus] ?? []).map((next) => (
                        <button
                          key={next}
                          type="button"
                          className={cx(styles.btn, ACTION_META[next].className)}
                          onClick={() => setPendingProfile({ provider: p, next })}
                        >
                          {t(ACTION_META[next].labelKey)}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </DataTable>
        </>
      )}

      {tab === "verifications" && (
        <div className={styles.stack}>
          <Notice>{t("kycNotice")}</Notice>

          <div className={styles.tabs} role="tablist" aria-label={t("statusFilter")}>
            {KYC_STATUS_FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                role="tab"
                aria-selected={kycStatus === st}
                className={cx(styles.tab, kycStatus === st && styles.tabActive)}
                onClick={() => {
                  setInlineVerificationId(null);
                  updateUrlParams({ status: st });
                }}
              >
                {t(`status${st}`)}
              </button>
            ))}
          </div>

          <DataTable
            headers={[
              t("kycTypeCol"),
              t("providerColumn"),
              t("kycSubmittedAt"),
              t("kycReviewedAt"),
              t("status"),
              t("actions"),
            ]}
            loading={kycList.loading}
            error={kycList.error}
            empty={!kycList.items.length}
            onRetry={kycList.reload}
            pagination={
              <Pagination
                page={kycList.page}
                totalPages={kycList.totalPages}
                totalElements={kycList.totalElements}
                onChange={kycList.setPage}
              />
            }
          >
            {kycList.items.map((v) => {
              const typeKey = KYC_TYPE_KEY[v.verificationType ?? ""];
              return (
                <tr key={v.providerVerificationId}>
                  <td>
                    <div className={styles.cellMain}>
                      {typeKey ? t(typeKey) : v.verificationType || "—"}
                    </div>
                    {v.documentType && <div className={styles.cellSub}>{v.documentType}</div>}
                  </td>
                  <td>
                    <button
                      type="button"
                      className={styles.btn}
                      onClick={() => v.providerProfileId && void openProvider360ById(v.providerProfileId)}
                      disabled={!v.providerProfileId || drawerLoading}
                    >
                      <ActorBadge id={v.providerProfileId} copyable={false} />
                    </button>
                  </td>
                  <td>{formatDate(v.submittedAt, locale)}</td>
                  <td>
                    {formatDate(v.verifiedAt, locale)}
                    {v.verifiedBy && (
                      <div className={styles.cellSub}>
                        {t("kycReviewedBy")}: <ActorBadge id={v.verifiedBy} />
                      </div>
                    )}
                  </td>
                  <td>
                    <StatusBadge status={v.verificationStatus} />
                  </td>
                  <td>
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={styles.btn}
                        onClick={() => setInlineVerificationId(v.providerVerificationId)}
                        aria-pressed={inlineVerificationId === v.providerVerificationId}
                      >
                        {t("verificationDocuments")}
                      </button>
                      {(VERIFICATION_TRANSITIONS[v.verificationStatus] ?? []).map((next) => (
                        <button
                          key={next}
                          type="button"
                          className={cx(styles.btn, ACTION_META[next].className)}
                          onClick={() => setPendingKyc({ item: v, next })}
                        >
                          {t(ACTION_META[next].labelKey)}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </DataTable>

          {inlineVerificationId && (() => {
            const activeItem = kycList.items.find((x) => x.providerVerificationId === inlineVerificationId);
            const activeTypeKey = KYC_TYPE_KEY[activeItem?.verificationType ?? ""];
            return (
              <Drawer
                open
                size="xl"
                title={t("verificationDocuments")}
                sub={
                  activeItem && (
                    <div className={styles.badgeRow}>
                      <span>{activeTypeKey ? t(activeTypeKey) : activeItem.verificationType || "—"}</span>
                      <StatusBadge status={activeItem.verificationStatus} />
                    </div>
                  )
                }
                dismissible={!pendingKyc && !busy}
                onClose={() => {
                  if (shouldCloseDrawer({ hasDialogOpen: Boolean(pendingProfile || pendingKyc), busy })) {
                    setInlineVerificationId(null);
                  }
                }}
                footer={
                  <>
                    {activeItem && (VERIFICATION_TRANSITIONS[activeItem.verificationStatus] ?? []).map((next) => (
                      <button
                        key={next}
                        type="button"
                        className={cx(styles.btn, ACTION_META[next].className)}
                        onClick={() => setPendingKyc({ item: activeItem, next })}
                      >
                        {t(ACTION_META[next].labelKey)}
                      </button>
                    ))}
                    <button type="button" className={styles.btn} onClick={() => setInlineVerificationId(null)}>
                      {t("close")}
                    </button>
                  </>
                }
              >
                <div className={styles.kycSplit}>
                  <section className={styles.sectionCard}>
                    <h3 className={styles.sectionHeading}>{t("providerColumn")}</h3>
                    {activeItem?.providerProfileId && <ActorBadge id={activeItem.providerProfileId} />}
                    <div className={styles.detailGrid}>
                      <div className={styles.detailItem}>
                        <span className={styles.detailLabel}>{t("kycTypeCol")}</span>
                        <span className={styles.detailValue}>
                          {activeTypeKey ? t(activeTypeKey) : activeItem?.verificationType || "—"}
                        </span>
                      </div>
                      <div className={styles.detailItem}>
                        <span className={styles.detailLabel}>{t("document")}</span>
                        <span className={styles.detailValue}>{activeItem?.documentType || "—"}</span>
                      </div>
                      <div className={styles.detailItem}>
                        <span className={styles.detailLabel}>{t("kycSubmittedAt")}</span>
                        <span className={styles.detailValue}>{formatDate(activeItem?.submittedAt, locale)}</span>
                      </div>
                      <div className={styles.detailItem}>
                        <span className={styles.detailLabel}>{t("kycReviewedAt")}</span>
                        <span className={styles.detailValue}>{formatDate(activeItem?.verifiedAt, locale)}</span>
                      </div>
                    </div>
                  </section>
                  <VerificationDocumentsPanel
                    key={inlineVerificationId}
                    verificationId={inlineVerificationId}
                    onClose={() => setInlineVerificationId(null)}
                  />
                </div>
              </Drawer>
            );
          })()}
        </div>
      )}

      {drawerProvider && (
        <Provider360Drawer
          key={`${drawerProvider.providerProfileId}:${refreshTick}`}
          provider={drawerProvider}
          locale={locale}
          onClose={() => {
            if (shouldCloseDrawer({ hasDialogOpen: Boolean(pendingProfile || pendingKyc), busy })) {
              setDrawerProvider(null);
            }
          }}
          onChangeProviderStatus={(next) => setPendingProfile({ provider: drawerProvider, next })}
          onReviewKyc={(item, next) => setPendingKyc({ item, next })}
        />
      )}

      {pendingProfile && (
        <ConfirmDialog
          title={t("providerConfirmTitle", {
            action: t(ACTION_META[pendingProfile.next].labelKey),
            name: pendingProfile.provider.businessName || t("providerUnnamed"),
          })}
          body={t(ACTION_META[pendingProfile.next].confirmKey)}
          confirmLabel={t(ACTION_META[pendingProfile.next].labelKey)}
          danger={pendingProfile.next !== "VERIFIED"}
          busy={busy}
          onConfirm={() => void confirmProfileChange()}
          onCancel={() => setPendingProfile(null)}
        />
      )}

      {pendingKyc && (
        <ConfirmDialog
          title={t("kycConfirmTitle", {
            action: t(ACTION_META[pendingKyc.next].labelKey),
          })}
          body={t("kycConfirmBody", {
            docType: KYC_TYPE_KEY[pendingKyc.item.verificationType ?? ""]
              ? t(KYC_TYPE_KEY[pendingKyc.item.verificationType ?? ""])
              : pendingKyc.item.verificationType || t("document"),
            provider: shortId(pendingKyc.item.providerProfileId),
            action: t(ACTION_META[pendingKyc.next].labelKey),
          })}
          confirmLabel={t(ACTION_META[pendingKyc.next].labelKey)}
          danger={pendingKyc.next !== "VERIFIED"}
          busy={busy}
          onConfirm={() => void confirmKycChange()}
          onCancel={() => setPendingKyc(null)}
        />
      )}
    </>
  );
}

function Provider360Drawer({
  provider,
  locale,
  onClose,
  onChangeProviderStatus,
  onReviewKyc,
}: {
  provider: Provider;
  locale: string;
  onClose: () => void;
  onChangeProviderStatus: (next: string) => void;
  onReviewKyc: (item: ProviderVerificationItem, next: string) => void;
}) {
  const t = useTranslations("adminOperations");
  const [expandedKycId, setExpandedKycId] = useState<string | null>(null);
  const [state, setState] = useState<{
    loading: boolean;
    detail: Provider;
    owner: UserSummary | null;
    score: number | null;
    reputationError: boolean;
    sanctions: SanctionRow[];
    sanctionsError: string | null;
    kycItems: ProviderVerificationItem[];
    kycPartial: boolean;
  }>({
    loading: true,
    detail: provider,
    owner: null,
    score: null,
    reputationError: false,
    sanctions: [],
    sanctionsError: null,
    kycItems: [],
    kycPartial: false,
  });

  useEffect(() => {
    let active = true;
    const pid = provider.providerProfileId;
    const load = async () => {
      const [detailRes, repRes, sanctionsRes, kycRes, ownerRes] = await Promise.allSettled([
        adminApi.getProvider(pid),
        trustApi.getReputation(pid),
        trustApi.getSanctions(pid),
        fetchVerificationsForProvider(pid, adminApi.listProviderVerifications),
        provider.userId ? adminApi.getUser(provider.userId) : Promise.resolve({ result: null }),
      ]);

      const detail =
        detailRes.status === "fulfilled" && detailRes.value?.result
          ? (detailRes.value.result as Provider)
          : provider;

      const repScore =
        repRes.status === "fulfilled"
          ? ((repRes.value as { result?: { score?: number } })?.result?.score ?? null)
          : null;

      const sanctions =
        sanctionsRes.status === "fulfilled" && Array.isArray(sanctionsRes.value?.result)
          ? (sanctionsRes.value.result as SanctionRow[])
          : [];
      const sanctionsError =
        sanctionsRes.status === "rejected" ? errorMessage(sanctionsRes.reason, t) : null;

      const kycItems = kycRes.status === "fulfilled" ? kycRes.value.items : [];
      const kycPartial = kycRes.status === "fulfilled" ? kycRes.value.partialError : true;
      const owner =
        ownerRes.status === "fulfilled" && ownerRes.value?.result
          ? (ownerRes.value.result as UserSummary)
          : null;

      if (active) {
        setState({
          loading: false,
          detail,
          owner,
          score: typeof repScore === "number" ? repScore : null,
          reputationError: repRes.status === "rejected" && (!(repRes.reason instanceof ApiError) || repRes.reason.status !== 404),
          sanctions,
          sanctionsError,
          kycItems,
          kycPartial,
        });
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [provider, t]);

  const detail = state.detail;
  const restricted = isProviderFinanciallyRestricted(detail, null);
  const accepting =
    typeof detail.acceptingOrders === "boolean"
      ? detail.acceptingOrders
      : typeof detail.isAcceptingOrders === "boolean"
        ? detail.isAcceptingOrders
        : null;
  const band = getReputationBand(state.score, detail.completedOrderCount ?? null);
  const typeKey = TYPE_LABEL_KEY[detail.providerType ?? ""];
  const bandToneClass =
    band.tone === "success"
      ? styles.badgeSuccess
      : band.tone === "danger"
        ? styles.badgeDanger
        : band.tone === "warning"
          ? styles.badgeWarning
          : band.tone === "info"
            ? styles.badgeInfo
            : undefined;

  return (
    <Drawer
      open
      size="xl"
      title={t("provider360Title")}
      sub={
        <div className={styles.badgeRow}>
          <span>{detail.businessName || t("providerUnnamed")}</span>
          <StatusBadge status={detail.verificationStatus} />
        </div>
      }
      onClose={onClose}
      footer={
        <>
          {(VERIFICATION_TRANSITIONS[detail.verificationStatus] ?? []).map((next) => (
            <button
              key={next}
              type="button"
              className={cx(styles.btn, ACTION_META[next].className)}
              onClick={() => onChangeProviderStatus(next)}
            >
              {t(ACTION_META[next].labelKey)}
            </button>
          ))}
          <button type="button" className={styles.btn} onClick={onClose}>
            {t("close")}
          </button>
        </>
      }
    >
      <div className={styles.kycSplit}>
        <div className={styles.stack}>
          {restricted && (
            <div className={styles.dangerBanner} role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>{t("providerRestrictedWarning")}</span>
            </div>
          )}

          <section className={styles.sectionCard}>
          <h3 className={styles.sectionHeading}>{t("provider360Business")}</h3>
          <div className={styles.detailGrid}>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("providerColumn")}</span>
              <span className={styles.detailValue}>{detail.businessName || t("providerUnnamed")}</span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("providerTypeLabel")}</span>
              <span className={styles.detailValue}>{typeKey ? t(typeKey) : detail.providerType || "—"}</span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("providerServiceArea")}</span>
              <span className={styles.detailValue}>{detail.serviceArea || "—"}</span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("providerRatingCol")}</span>
              <span className={styles.detailValue}>
                {detail.ratingCount ? `${(detail.ratingAvg ?? 0).toFixed(1)} (${detail.ratingCount})` : "—"} ·{" "}
                {t("providerCompletedOrders", { count: detail.completedOrderCount ?? 0 })}
              </span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("status")}</span>
              <span className={styles.detailValue}>
                {accepting === null
                  ? "—"
                  : accepting
                    ? t("providerAcceptingOrders")
                    : t("providerNotAccepting")}
              </span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>{t("createdAt")}</span>
              <span className={styles.detailValue}>{formatDate(detail.joinedAt, locale)}</span>
            </div>
          </div>
          {detail.bio && <p className={styles.cellSub}>{detail.bio}</p>}
          {detail.yearsOfExperience != null && (
            <p className={styles.cellSub}>
              {t("providerExperienceYears", { count: detail.yearsOfExperience })}
            </p>
          )}
        </section>

        <section className={styles.sectionCard}>
          <h3 className={styles.sectionHeading}>{t("provider360OwnerAccount")}</h3>
          <ActorBadge id={detail.userId} showRole />
          {state.owner && (
            <div className={styles.detailGrid}>
              <div className={styles.detailItem}>
                <span className={styles.detailLabel}>{t("users")}</span>
                <span className={styles.detailValue}>
                  {joinFullName(state.owner)} (@{state.owner.userName})
                </span>
              </div>
              <div className={styles.detailItem}>
                <span className={styles.detailLabel}>{t("email")}</span>
                <span className={styles.detailValue}>{state.owner.email || "—"}</span>
              </div>
              <div className={styles.detailItem}>
                <span className={styles.detailLabel}>{t("phone")}</span>
                <span className={styles.detailValue}>{state.owner.phone || "—"}</span>
              </div>
              <div className={styles.detailItem}>
                <span className={styles.detailLabel}>{t("status")}</span>
                <div>
                  <StatusBadge status={state.owner.status} />
                </div>
              </div>
            </div>
          )}
        </section>

        <section className={styles.sectionCard}>
          <h3 className={styles.sectionHeading}>{t("provider360Reputation")}</h3>
          {state.loading ? (
            <p className={styles.cellSub}>{t("loading")}</p>
          ) : state.reputationError ? (
            <Notice tone="error">{t("failedRequest")}</Notice>
          ) : state.score === null ? (
            <p className={styles.cellSub}>{t("provider360ReputationMissing")}</p>
          ) : (
            <div className={styles.badgeRow}>
              <span className={cx(styles.badge, bandToneClass)}>
                {t("provider360ReputationScore", { score: state.score })}
              </span>
              <span className={cx(styles.badge, bandToneClass)}>{t(`provider360D09_${band.key}`)}</span>
            </div>
          )}
        </section>

        <section className={styles.sectionCard}>
          <div className={styles.sectionHeading}>
            <span>{t("provider360Sanctions")}</span>
            <Link href={`/${locale}/admin/sanctions`} className={styles.btn}>
              <ShieldAlert size={14} aria-hidden="true" /> {t("provider360OpenSanctions")}
            </Link>
          </div>
          {state.sanctionsError && <Notice tone="error">{state.sanctionsError}</Notice>}
          {state.loading ? (
            <p className={styles.cellSub}>{t("loading")}</p>
          ) : shouldShowEmptyState({
              loading: state.loading,
              error: state.sanctionsError,
              count: state.sanctions.length,
            }) ? (
            <p className={styles.cellSub}>{t("provider360NoSanctions")}</p>
          ) : state.sanctions.length > 0 ? (
            <ul className={styles.miniList}>
              {state.sanctions.map((s) => {
                const st = getSanctionStatus(s);
                return (
                  <li key={s.id} className={styles.miniListItem}>
                    <div className={styles.miniListHeader}>
                      <span className={cx(styles.badge, styles.badgeInfo)}>{s.scope}</span>
                      <span
                        className={cx(
                          styles.badge,
                          st === "ACTIVE"
                            ? styles.badgeDanger
                            : st === "REVOKED"
                              ? styles.badgeSuccess
                              : styles.badgeWarning,
                        )}
                      >
                        {t(`sanctionStatus${st}`)}
                      </span>
                    </div>
                    <p className={styles.detailValue}>{s.reason}</p>
                    <span className={styles.cellSub}>
                      {t("reference")}: {s.reference} · {t("sanctionEffective")}:{" "}
                      {formatDate(s.effectiveAt, locale)} · {t("sanctionExpires")}:{" "}
                      {s.expiresAt ? formatDate(s.expiresAt, locale) : t("sanctionIndefinite")}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </section>

        </div>

        <section className={styles.sectionCard}>
          <h3 className={styles.sectionHeading}>{t("provider360KycRequests")}</h3>
          {state.kycPartial && <Notice>{t("provider360KycPartial")}</Notice>}
          {state.loading ? (
            <p className={styles.cellSub}>{t("loading")}</p>
          ) : shouldShowEmptyState({
              loading: state.loading,
              error: state.kycPartial,
              count: state.kycItems.length,
            }) ? (
            <p className={styles.cellSub}>{t("provider360NoKyc")}</p>
          ) : state.kycItems.length > 0 ? (
            <ul className={styles.miniList}>
              {state.kycItems.map((item) => {
                const kycTypeKey = KYC_TYPE_KEY[item.verificationType ?? ""];
                const expanded = expandedKycId === item.providerVerificationId;
                return (
                  <li key={item.providerVerificationId} className={styles.miniListItem}>
                    <div className={styles.miniListHeader}>
                      <div>
                        <span className={styles.cellMain}>
                          {kycTypeKey ? t(kycTypeKey) : item.verificationType || "—"}
                        </span>
                        {item.documentType && <div className={styles.cellSub}>{item.documentType}</div>}
                      </div>
                      <StatusBadge status={item.verificationStatus} />
                    </div>
                    <div className={styles.cellSub}>
                      {t("kycSubmittedAt")}: {formatDate(item.submittedAt, locale)}
                    </div>
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={styles.btn}
                        aria-pressed={expanded}
                        onClick={() =>
                          setExpandedKycId(expanded ? null : item.providerVerificationId)
                        }
                      >
                        {t("verificationDocuments")}
                      </button>
                      {(VERIFICATION_TRANSITIONS[item.verificationStatus] ?? []).map((next) => (
                        <button
                          key={next}
                          type="button"
                          className={cx(styles.btn, ACTION_META[next].className)}
                          onClick={() => onReviewKyc(item, next)}
                        >
                          {t(ACTION_META[next].labelKey)}
                        </button>
                      ))}
                    </div>
                    {expanded && (
                      <VerificationDocumentsPanel
                        key={item.providerVerificationId}
                        verificationId={item.providerVerificationId}
                        onClose={() => setExpandedKycId(null)}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </section>
      </div>
    </Drawer>
  );
}

function VerificationDocumentsPanel({
  verificationId,
  onClose,
}: {
  verificationId: string;
  onClose: () => void;
}) {
  const t = useTranslations("adminOperations");
  const locale = useLocale();
  const list = useAdminArray<VerificationDocument>(
    () => adminApi.listVerificationDocuments(verificationId),
    verificationId,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ name: string; url: string; mimeType: string } | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  async function view(file: VerificationDocument) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await adminApi.downloadVerificationDocument(
        verificationId,
        file.verificationDocumentId,
      );
      if (!(blob instanceof Blob)) throw new Error(t("downloadFailed"));
      if (!blob.type.startsWith("image/") && blob.type !== "application/pdf") {
        throw new Error(t("downloadFailed"));
      }
      const objectUrl = URL.createObjectURL(blob);
      if (!mountedRef.current) {
        URL.revokeObjectURL(objectUrl);
        return;
      }
      setPreview({ name: file.originalName, url: objectUrl, mimeType: blob.type });
    } catch (err) {
      if (mountedRef.current) setError(errorMessage(err, t));
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }

  async function download(file: VerificationDocument) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await adminApi.downloadVerificationDocument(
        verificationId,
        file.verificationDocumentId,
      );
      if (!(blob instanceof Blob)) throw new Error(t("downloadFailed"));
      downloadAdminFile(blob, file.originalName);
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err instanceof Error && err.message === "INVALID_VERIFICATION_DOCUMENT_LINK"
            ? t("downloadFailed")
            : errorMessage(err, t),
        );
      }
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }

  return (
    <section
      className={cx(styles.card, styles.cardPad, styles.stack)}
      aria-label={t("verificationDocuments")}
    >
      <div className={styles.sectionHeading}>
        <span>{t("verificationDocuments")}</span>
        <button type="button" className={styles.btn} onClick={onClose}>
          {t("close")}
        </button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <AdminTable list={list} paginate={false} headers={[t("document"), t("createdAt"), t("actions")]}>
        {list.items.map((file) => (
          <tr key={file.verificationDocumentId}>
            <td>
              {file.originalName}
              <div className={styles.cellSub}>{file.mimeType}</div>
            </td>
            <td>{formatDate(file.createdAt, locale)}</td>
            <td>
              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.btn}
                  disabled={busy}
                  onClick={() => void view(file)}
                >
                  {t("preview")}
                </button>
                <button
                  type="button"
                  className={styles.btn}
                  disabled={busy}
                  onClick={() => void download(file)}
                >
                  {t("download")}
                </button>
              </div>
            </td>
          </tr>
        ))}
      </AdminTable>
      {preview && (
        <div className={styles.stack}>
          <div className={styles.miniListHeader}>
            <strong>{preview.name}</strong>
            <button type="button" className={styles.btn} onClick={() => setPreview(null)}>
              {t("close")}
            </button>
          </div>
          {preview.mimeType.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preview.url}
              alt={t("kycPreviewImage")}
              className={styles.docPreviewImg}
            />
          ) : (
            <iframe src={preview.url} title={preview.name} className={styles.docPreviewFrame} />
          )}
        </div>
      )}
    </section>
  );
}
