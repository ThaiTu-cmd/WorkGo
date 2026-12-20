"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ExternalLink } from "lucide-react";
import PrivateAttachments from "../common/PrivateAttachments";
import OrderContextCard from "./OrderContextCard";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { adminApi, decodeToken, hasRole, useAuthToken } from "@/components/shell/backend";
import { canMutateAdminSection, isReadOnlyOversight } from "./adminPolicy";
import {
  buildCategoryTree,
  buildCaseFilters,
  CASE_STATUSES,
  EMPTY_CASE_FILTERS,
  REPORT_TARGETS,
  buildJobModerationParams,
  buildReviewModerationParams,
  EMPTY_JOB_FILTERS,
  EMPTY_REVIEW_FILTERS,
  flattenCategorySelectOptions,
  JOB_EXECUTION_TYPE_OPTIONS,
  JOB_STATUS_OPTIONS,
  REVIEW_DIRECTION_OPTIONS,
  REVIEW_SORT_OPTIONS,
  REVIEW_STATUS_OPTIONS,
  UUID_RE,
  type CategoryRecord,
  type JobModerationFilters,
  type ReviewModerationFilters,
} from "./catalogModerationModel";
import { disputeDecisionBody, moderationActions, moderationDetailVisible } from "./moderationPolicy";
import {
  ActorBadge,
  AdminTable,
  ConfirmDialog,
  FilterBar,
  Notice,
  PageHeader,
  ReadOnlyBanner,
  StatusBadge,
  cx,
  downloadAdminFile,
  errorMessage,
  formatDate,
  formatMoney,
  shortId,
  useAdminList,
} from "./ui";
import styles from "./admin.module.css";

type Section = "jobs" | "reviews" | "reports" | "disputes";
type Entry = Record<string, unknown> & {
  job?: {
    jobId: string;
    title: string;
    status: string;
    clientId: string;
    categoryId?: string;
    executionType?: string;
    budgetMin?: number;
    budgetMax?: number;
    currency?: string;
    deadlineAt?: string;
    applicationCount?: number;
    createdAt?: string;
  };
  jobId?: string;
  reviewId?: string;
  reportId?: string;
  disputeId?: string;
  orderId?: string;
  serviceId?: string;
  reviewerId?: string;
  revieweeId?: string;
  direction?: string;
  targetId?: string;
  targetType?: string;
  comment?: string;
  description?: string;
  reason?: string;
  rating?: number;
  moderationStatus?: string;
  moderationHidden?: boolean;
  status?: string;
  version?: number;
  createdAt?: string;
  assignedAdminId?: string;
  evidenceRequest?: string;
  decisionId?: string;
  caseType?: string;
  clientEvidenceDeadline?: string;
  providerEvidenceDeadline?: string;
  clientExtensionUsed?: boolean;
  providerExtensionUsed?: boolean;
  decision?: Decision;
};
type Evidence = { id: string; mimeType: string; sizeBytes: number; createdAt: string; uploaderId: string };
type Decision = { decisionId: string; version: number; operation: string; faultType: string; lateCycles: number; supersedesDecisionId?: string; executionStatus: string; paymentStatus: string; orderStatus: string; lastError?: string; terminalConflict?: boolean };
type Detail = { id: string; userId?: string; entry: Entry; evidence: Evidence[]; decision?: Decision | null };
type History = { id?: string; adminActionLogId?: string; actorId: string; action: string; createdAt: string; correlationId?: string };

const listApi = {
  jobs: adminApi.listModerationJobs,
  reviews: adminApi.listModerationReviews,
  reports: adminApi.listModerationReports,
  disputes: adminApi.listModerationDisputes,
};
const detailApi = {
  jobs: adminApi.getModerationJob,
  reviews: adminApi.getModerationReview,
  reports: adminApi.getModerationReport,
  disputes: adminApi.getModerationDispute,
};

function entryId(section: Section, entry: Entry) {
  if (section === "jobs") return entry.job?.jobId ?? entry.jobId;
  if (section === "reviews") return entry.reviewId;
  if (section === "reports") return entry.reportId;
  return entry.disputeId;
}

const REVIEW_SORT_KEY_MAP: Record<string, string> = {
  "createdAt,desc": "modReviewSort_createdAtDesc",
  "createdAt,asc": "modReviewSort_createdAtAsc",
  "rating,desc": "modReviewSort_ratingDesc",
  "rating,asc": "modReviewSort_ratingAsc",
};

function resolveInitialStatus(section: Section, raw: string | null): string {
  const value = (raw ?? "").trim();
  if (!value) return "";
  if (section === "jobs") return (JOB_STATUS_OPTIONS as readonly string[]).includes(value) ? value : "";
  if (section === "reviews") return (REVIEW_STATUS_OPTIONS as readonly string[]).includes(value) ? value : "";
  return CASE_STATUSES[section].includes(value) ? value : "";
}

export default function AdminModeration({ section }: { section: Section }) {
  const searchParams = useSearchParams();
  const safeInitialStatus = resolveInitialStatus(section, searchParams.get("status"));
  const rawOrderId = searchParams.get("orderId");
  const safeInitialOrderId = rawOrderId && UUID_RE.test(rawOrderId) ? rawOrderId : "";
  return (
    <AdminModerationContent
      key={`${section}|${safeInitialStatus}|${safeInitialOrderId}`}
      section={section}
      initialStatus={safeInitialStatus}
      initialOrderId={safeInitialOrderId}
    />
  );
}

function AdminModerationContent({
  section,
  initialStatus,
  initialOrderId,
}: {
  section: Section;
  initialStatus: string;
  initialOrderId: string;
}) {
  const t = useTranslations("adminModeration");
  const tOps = useTranslations("adminOperations");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const token = useAuthToken();
  const roles = ["ADMIN", "SUPER_ADMIN"].filter((role) => hasRole(token, role));
  const userId = decodeToken(token)?.userId as string | undefined;
  const canMutate = canMutateAdminSection(token, section);
  const readOnly = isReadOnlyOversight(token, section);

  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [jobDraft, setJobDraft] = useState<JobModerationFilters>(() => ({
    ...EMPTY_JOB_FILTERS,
    status: section === "jobs" ? initialStatus : "",
  }));
  const [jobParams, setJobParams] = useState<Record<string, string | boolean>>((): Record<string, string | boolean> =>
    section === "jobs" && initialStatus ? { status: initialStatus } : {},
  );
  const [reviewDraft, setReviewDraft] = useState<ReviewModerationFilters>(() => ({
    ...EMPTY_REVIEW_FILTERS,
    status: section === "reviews" ? initialStatus : "",
    orderId: initialOrderId,
  }));
  const [reviewParams, setReviewParams] = useState<Record<string, string>>(() => {
    if (section !== "reviews") return {};
    const next: Record<string, string> = {};
    if (initialStatus) next.status = initialStatus;
    if (initialOrderId) {
      next.orderId = initialOrderId;
      next.sort = "createdAt,desc";
    }
    return next;
  });
  const [filterError, setFilterError] = useState<string | null>(null);
  const [caseDraft, setCaseDraft] = useState(() => ({
    ...EMPTY_CASE_FILTERS,
    status: section === "reports" || section === "disputes" ? initialStatus : "",
  }));
  const [appliedCase, setAppliedCase] = useState(() => ({
    ...EMPTY_CASE_FILTERS,
    status: section === "reports" || section === "disputes" ? initialStatus : "",
  }));

  useEffect(() => {
    if (section !== "jobs") return;
    let alive = true;
    adminApi
      .listCategories({ page: 0, size: 200 })
      .then((res) => {
        if (alive) setCategories((res?.result?.data ?? []) as CategoryRecord[]);
      })
      .catch(() => {
        if (alive) setCategories([]);
      });
    return () => {
      alive = false;
    };
  }, [section]);

  const categoryOptions = useMemo(
    () => flattenCategorySelectOptions(buildCategoryTree(categories)),
    [categories],
  );
  const categoryNameById = useMemo(
    () => new Map(categoryOptions.map((opt) => [opt.categoryId, opt.label])),
    [categoryOptions],
  );

  const activeParams = section === "jobs" ? jobParams : section === "reviews" ? reviewParams : buildCaseFilters(section, appliedCase, userId).params;
  const listKey = `${section}:${userId}:${JSON.stringify(activeParams)}`;
  const list = useAdminList<Entry>(
    (page) => listApi[section](page, activeParams),
    listKey,
  );

  const candidate = searchParams.get("id");
  const selectedId = candidate && UUID_RE.test(candidate) ? candidate : null;
  const [reload, setReload] = useState(0);
  const requestKey = `${section}:${selectedId}:${userId}:${reload}`;
  const [loaded, setLoaded] = useState<{ key: string; detail: Detail | null; error: string | null }>({ key: "", detail: null, error: null });
  const [pending, setPending] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [evidenceSummary, setEvidenceSummary] = useState("");
  const [operation, setOperation] = useState("REJECT");
  const [branch, setBranch] = useState("CLIENT");
  const [faultType, setFaultType] = useState("NONE");
  const [lateCycles, setLateCycles] = useState(1);
  const [supersedesDecisionId, setSupersedesDecisionId] = useState("");
  const [seriousEvidenceError, setSeriousEvidenceError] = useState(false);
  const [extensionParty, setExtensionParty] = useState("CLIENT");
  const [extensionUntil, setExtensionUntil] = useState("");
  const [cashEnabled, setCashEnabled] = useState(false);
  const [workAccepted, setWorkAccepted] = useState(false);
  const [paymentReceived, setPaymentReceived] = useState(false);
  const [actualReceivedAmount, setActualReceivedAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [quickJob, setQuickJob] = useState<Entry | null>(null);
  const [quickReason, setQuickReason] = useState("");
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const history = useAdminList<History>(
    (page) =>
      selectedId
        ? section === "jobs"
          ? adminApi.getModerationJobHistory(selectedId, page)
          : adminApi.listAuditLogs("trust", { targetId: selectedId, page })
        : Promise.resolve({ result: { data: [], totalElements: 0, totalPages: 0 } }),
    `${section}:${selectedId}:${userId}`,
  );

  useEffect(() => {
    if (!selectedId) return;
    let alive = true;
    (async () => {
      const response = await detailApi[section](selectedId);
      const entry = response.result as Entry;
      let decision: Decision | null = null;
      let evidence: Evidence[] = [];
      if (section === "disputes") {
        if (entry.decisionId) decision = (await adminApi.getDisputeDecision(selectedId)).result as Decision;
        if (canMutate && userId && entry.assignedAdminId === userId) evidence = (await adminApi.listDisputeEvidence(selectedId)).result as Evidence[];
      }
      if (alive) setLoaded({ key: requestKey, detail: { id: selectedId, userId, entry, decision, evidence }, error: null });
    })().catch((err) => {
      if (alive) setLoaded({ key: requestKey, detail: null, error: errorMessage(err, t) });
    });
    return () => {
      alive = false;
    };
  }, [section, selectedId, requestKey, userId, canMutate, t]);

  const select = (id: string) => {
    setPending(null);
    setNotice(null);
    const next = new URLSearchParams(searchParams.toString());
    next.set("id", id);
    router.replace(`${pathname}?${next.toString()}`);
  };

  const filterErrorText = (code: string) => {
    switch (code) {
      case "invalidCategoryId":
        return tOps("modErrInvalidCategoryId");
      case "invalidOrderId":
        return tOps("modErrInvalidOrderId");
      case "invalidDate":
        return tOps("modErrInvalidDate");
      case "invalidDateRange":
        return tOps("modErrInvalidDateRange");
      default:
        return tOps("failedRequest");
    }
  };

  const applyJobFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const built = buildJobModerationParams(jobDraft);
    if (built.error) {
      setFilterError(filterErrorText(built.error));
      return;
    }
    setFilterError(null);
    setJobParams(built.params);
  };

  const resetJobFilters = () => {
    setJobDraft(EMPTY_JOB_FILTERS);
    setJobParams({});
    setFilterError(null);
  };

  const applyReviewFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const built = buildReviewModerationParams(reviewDraft);
    if (built.error) {
      setFilterError(filterErrorText(built.error));
      return;
    }
    setFilterError(null);
    setReviewParams(built.params);
  };

  const resetReviewFilters = () => {
    setReviewDraft(EMPTY_REVIEW_FILTERS);
    setReviewParams({});
    setFilterError(null);
  };

  const loadingDetail = Boolean(selectedId && loaded.key !== requestKey);
  const detailError = loaded.key === requestKey ? loaded.error : null;
  const current = moderationDetailVisible(loaded.detail, selectedId, userId) && loaded.key === requestKey ? loaded.detail : null;
  const entry = current?.entry;
  const actions = canMutate
    ? moderationActions(section, entry ? { ...entry, decision: current?.decision } : null, roles, userId)
    : [];
  const extensionOptions = entry
    ? (["CLIENT", "PROVIDER"] as const).filter((party) =>
        party === "CLIENT" ? entry.clientEvidenceDeadline && !entry.clientExtensionUsed : entry.providerEvidenceDeadline && !entry.providerExtensionUsed,
      )
    : [];
  const extensionBase = extensionParty === "CLIENT" ? entry?.clientEvidenceDeadline : entry?.providerEvidenceDeadline;
  const extensionDate = extensionUntil ? new Date(extensionUntil) : null;
  const extensionValid =
    extensionOptions.includes(extensionParty as "CLIENT" | "PROVIDER") &&
    extensionBase &&
    extensionDate &&
    !Number.isNaN(extensionDate.getTime()) &&
    extensionDate.getTime() > new Date(extensionBase).getTime() &&
    extensionDate.getTime() <= new Date(extensionBase).getTime() + 72 * 60 * 60 * 1000;
  const cashPayload = cashEnabled
    ? {
        workAccepted,
        paymentReceived,
        actualReceivedAmount: actualReceivedAmount.trim() === "" ? NaN : Number(actualReceivedAmount),
      }
    : undefined;
  const decisionBody =
    entry?.version == null
      ? null
      : disputeDecisionBody({
          reason,
          evidenceSummary,
          expectedVersion: entry.version,
          operation,
          branch,
          faultType,
          lateCycles,
          supersedesDecisionId,
          seriousEvidenceError,
          caseType: entry.caseType,
          cash: cashPayload,
        });

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      !canMutate ||
      !entry ||
      !selectedId ||
      !pending ||
      !reason.trim() ||
      busy ||
      entry.version == null ||
      (pending === "resolve" && !decisionBody) ||
      (pending === "extendEvidence" && !extensionValid)
    ) {
      return;
    }
    setBusy(true);
    setNotice(null);
    const body = { reason: reason.trim(), expectedVersion: entry.version };
    try {
      if (section === "jobs") await adminApi.moderateJob(selectedId, { ...body, hidden: pending === "hide" });
      if (section === "reviews") await adminApi.moderateReview(selectedId, { ...body, status: pending });
      if (section === "reports") await adminApi.updateReport(selectedId, { ...body, status: pending });
      if (section === "disputes") {
        if (pending === "takeOver") await adminApi.takeOverDispute(selectedId, body);
        if (pending === "requestEvidence") await adminApi.requestDisputeEvidence(selectedId, body);
        if (pending === "extendEvidence" && extensionDate) {
          await adminApi.extendDisputeEvidence(selectedId, {
            ...body,
            party: extensionParty,
            requestedUntil: extensionDate.toISOString(),
          });
        }
        if (pending === "resolve") await adminApi.resolveDispute(selectedId, decisionBody);
        if (pending === "retry" && current?.decision) {
          await adminApi.retryDecision(current.decision.decisionId, {
            reason: body.reason,
            expectedVersion: current.decision.version,
          });
        }
      }
      setPending(null);
      setReason("");
      setEvidenceSummary("");
      setNotice({ tone: "success", message: t("saved") });
      setReload((value) => value + 1);
      list.reload();
      history.reload();
    } catch (err) {
      setNotice({ tone: "error", message: errorMessage(err, t) });
      setReload((value) => value + 1);
      list.reload();
      history.reload();
    } finally {
      setBusy(false);
    }
  };

  const submitQuickJob = async () => {
    if (!canMutate || !quickJob || !quickReason.trim() || quickBusy) return;
    const jobId = entryId("jobs", quickJob);
    if (!jobId) return;
    setQuickBusy(true);
    setQuickError(null);
    try {
      let version = quickJob.version;
      if (version == null) {
        const res = await adminApi.getModerationJob(jobId);
        version = (res?.result as Entry | undefined)?.version;
      }
      if (version == null) throw new Error(t("failedRequest"));
      await adminApi.moderateJob(jobId, {
        hidden: !quickJob.moderationHidden,
        reason: quickReason.trim(),
        expectedVersion: version,
      });
      setQuickJob(null);
      setQuickReason("");
      setNotice({ tone: "success", message: t("saved") });
      list.reload();
      if (selectedId === jobId) {
        setReload((value) => value + 1);
        history.reload();
      }
    } catch (err) {
      setQuickError(errorMessage(err, t));
      list.reload();
    } finally {
      setQuickBusy(false);
    }
  };

  const download = async (file: Evidence) => {
    setDownloading(file.id);
    setNotice(null);
    try {
      const blob = await adminApi.downloadDisputeEvidence(file.id);
      downloadAdminFile(blob, `dispute-evidence-${file.id}`);
    } catch (err) {
      setNotice({ tone: "error", message: errorMessage(err, t) });
    } finally {
      setDownloading(null);
    }
  };

  const directionLabel = (dir?: string) => {
    if (dir === "CLIENT_TO_PROVIDER") return tOps("modReviewDirection_CLIENT_TO_PROVIDER");
    if (dir === "PROVIDER_TO_CLIENT") return tOps("modReviewDirection_PROVIDER_TO_CLIENT");
    return dir || "—";
  };

  const headers =
    section === "jobs"
      ? [t("item"), t("client"), t("status"), t("createdAt"), t("actions")]
      : section === "reviews"
        ? [t("item"), tOps("modColParticipants"), t("status"), t("createdAt"), t("actions")]
        : [t("item"), t("status"), t("createdAt"), t("actions")];

  return (
    <section className={styles.stack}>
      <PageHeader title={t(section)} />
      {readOnly && <ReadOnlyBanner />}
      {!selectedId && notice && <Notice tone={notice.tone}>{notice.message}</Notice>}

      {section === "jobs" && (
        <FilterBar onSubmit={applyJobFilters} onReset={resetJobFilters}>
          <label className={styles.field}>
            {tOps("modJobStatusFilter")}
            <select
              value={jobDraft.status}
              onChange={(e) => setJobDraft((f) => ({ ...f, status: e.target.value }))}
            >
              <option value="">{tOps("modJobStatusAll")}</option>
              {JOB_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {tOps(`modJobStatus_${st}`)}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            {tOps("modJobCategoryFilter")}
            <select
              value={jobDraft.categoryId}
              onChange={(e) => setJobDraft((f) => ({ ...f, categoryId: e.target.value }))}
            >
              <option value="">{tOps("modJobCategoryAll")}</option>
              {categoryOptions.map((opt) => (
                <option key={opt.categoryId} value={opt.categoryId}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            {tOps("modJobExecTypeFilter")}
            <select
              value={jobDraft.executionType}
              onChange={(e) => setJobDraft((f) => ({ ...f, executionType: e.target.value }))}
            >
              <option value="">{tOps("modJobExecTypeAll")}</option>
              {JOB_EXECUTION_TYPE_OPTIONS.map((execType) => (
                <option key={execType} value={execType}>
                  {tOps(`modJobExecType_${execType}`)}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            {tOps("modJobHiddenFilter")}
            <select
              value={jobDraft.hidden}
              onChange={(e) => setJobDraft((f) => ({ ...f, hidden: e.target.value }))}
            >
              <option value="">{tOps("modJobHiddenAll")}</option>
              <option value="true">{tOps("modJobHiddenOnly")}</option>
              <option value="false">{tOps("modJobVisibleOnly")}</option>
            </select>
          </label>
          <label className={styles.field}>
            {tOps("modDateFrom")}
            <input
              type="datetime-local"
              value={jobDraft.from}
              onChange={(e) => setJobDraft((f) => ({ ...f, from: e.target.value }))}
            />
          </label>
          <label className={styles.field}>
            {tOps("modDateTo")}
            <input
              type="datetime-local"
              value={jobDraft.to}
              onChange={(e) => setJobDraft((f) => ({ ...f, to: e.target.value }))}
            />
          </label>
          <button type="submit" className={cx(styles.btn, styles.btnPrimary)}>
            {tOps("modApplyFilters")}
          </button>
        </FilterBar>
      )}

      {section === "reviews" && (
        <FilterBar onSubmit={applyReviewFilters} onReset={resetReviewFilters}>
          <label className={styles.field}>
            {tOps("modReviewStatusFilter")}
            <select
              value={reviewDraft.status}
              onChange={(e) => setReviewDraft((f) => ({ ...f, status: e.target.value }))}
            >
              <option value="">{tOps("modReviewStatusAll")}</option>
              {REVIEW_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {tOps(`modReviewStatus_${st}`)}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            {tOps("modReviewDirectionFilter")}
            <select
              value={reviewDraft.direction}
              onChange={(e) => setReviewDraft((f) => ({ ...f, direction: e.target.value }))}
            >
              <option value="">{tOps("modReviewDirectionAll")}</option>
              {REVIEW_DIRECTION_OPTIONS.map((dir) => (
                <option key={dir} value={dir}>
                  {tOps(`modReviewDirection_${dir}`)}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            {tOps("modReviewOrderIdFilter")}
            <input
              value={reviewDraft.orderId}
              placeholder={tOps("modReviewOrderIdPlaceholder")}
              onChange={(e) => setReviewDraft((f) => ({ ...f, orderId: e.target.value }))}
            />
          </label>
          <label className={styles.field}>
            {tOps("modReviewSortFilter")}
            <select
              value={reviewDraft.sort}
              onChange={(e) => setReviewDraft((f) => ({ ...f, sort: e.target.value }))}
            >
              {REVIEW_SORT_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {tOps(REVIEW_SORT_KEY_MAP[opt] ?? "modReviewSort_createdAtDesc")}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            {tOps("modDateFrom")}
            <input
              type="datetime-local"
              value={reviewDraft.from}
              onChange={(e) => setReviewDraft((f) => ({ ...f, from: e.target.value }))}
            />
          </label>
          <label className={styles.field}>
            {tOps("modDateTo")}
            <input
              type="datetime-local"
              value={reviewDraft.to}
              onChange={(e) => setReviewDraft((f) => ({ ...f, to: e.target.value }))}
            />
          </label>
          <button type="submit" className={cx(styles.btn, styles.btnPrimary)}>
            {tOps("modApplyFilters")}
          </button>
        </FilterBar>
      )}

      {(section === "reports" || section === "disputes") && <FilterBar onSubmit={event => {
        event.preventDefault();
        const built = buildCaseFilters(section, caseDraft, userId);
        setFilterError(built.error ? filterErrorText(built.error) : null);
        if (!built.error) setAppliedCase(caseDraft);
      }} onReset={() => {
        setCaseDraft(EMPTY_CASE_FILTERS);
        setAppliedCase(EMPTY_CASE_FILTERS);
        setFilterError(null);
      }}>
        <label className={styles.field}>{tOps("statusFilter")}
          <select value={caseDraft.status} onChange={e => setCaseDraft({ ...caseDraft, status: e.target.value })}>
            <option value="">{tOps("all")}</option>
            {CASE_STATUSES[section].map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
        {section === "reports" ? <label className={styles.field}>{tOps("targetType")}
          <select value={caseDraft.targetType} onChange={e => setCaseDraft({ ...caseDraft, targetType: e.target.value })}>
            <option value="">{tOps("all")}</option>
            {REPORT_TARGETS.map(value => <option key={value}>{value}</option>)}
          </select>
        </label> : <>
          <label className={styles.field}>{tOps("orderId")}
            <input value={caseDraft.orderId} onChange={e => setCaseDraft({ ...caseDraft, orderId: e.target.value })} />
          </label>
          {(["from", "to"] as const).map(key => <label className={styles.field} key={key}>{tOps(key)}
            <input type="datetime-local" value={caseDraft[key]} onChange={e => setCaseDraft({ ...caseDraft, [key]: e.target.value })} />
          </label>)}
          <label><input type="checkbox" checked={caseDraft.mine} disabled={!userId}
            onChange={e => setCaseDraft({ ...caseDraft, mine: e.target.checked })} /> {tOps("casesAssignedToMe")}</label>
        </>}
        <button type="submit" className={cx(styles.btn, styles.btnPrimary)}>{tOps("modApplyFilters")}</button>
      </FilterBar>}
      {filterError && <Notice tone="error">{filterError}</Notice>}

      <AdminTable list={list} headers={headers}>
        {list.items.map((item) => {
          const id = entryId(section, item);
          if (!id) return null;
          const status =
            section === "jobs"
              ? item.moderationHidden
                ? "HIDDEN"
                : item.job?.status
              : section === "reviews"
                ? item.moderationStatus
                : item.status;
          return (
            <tr key={id}>
              <td>
                <strong>
                  {section === "jobs"
                    ? item.job?.title
                    : section === "reviews"
                      ? `${item.rating ?? "—"}/5`
                      : item.reason ?? id}
                </strong>
                {section === "jobs" && item.job?.categoryId && (
                  <div className={styles.cellSub}>
                    {categoryNameById.get(item.job.categoryId) ?? shortId(item.job.categoryId)}
                    {item.job.executionType ? ` · ${tOps(`modJobExecType_${item.job.executionType}`)}` : ""}
                  </div>
                )}
                {section === "reviews" && (
                  <>
                    <div className={styles.cellSub}>{directionLabel(item.direction)}</div>
                    {item.comment && <div className={styles.commentPreview}>{item.comment}</div>}
                  </>
                )}
                <div className={styles.cellSub}>{shortId(id)}</div>
              </td>
              {section === "jobs" && (
                <td>
                  <ActorBadge id={item.job?.clientId} />
                </td>
              )}
              {section === "reviews" && (
                <td>
                  <div className={styles.participantStack}>
                    <div>
                      <span className={styles.participantLabel}>{tOps("modReviewer")}:</span>{" "}
                      <ActorBadge id={item.reviewerId} />
                    </div>
                    <div>
                      <span className={styles.participantLabel}>{tOps("modReviewee")}:</span>{" "}
                      <ActorBadge id={item.revieweeId} />
                    </div>
                  </div>
                </td>
              )}
              <td>
                <StatusBadge status={status} />
              </td>
              <td>{formatDate(item.createdAt ?? item.job?.createdAt, locale)}</td>
              <td>
                <div className={styles.actions}>
                  <button type="button" className={styles.btn} onClick={() => select(id)}>
                    {t("open")}
                  </button>
                  {section === "jobs" && canMutate && (
                    <button
                      type="button"
                      className={cx(styles.btn, item.moderationHidden ? styles.btnSuccess : styles.btnDanger)}
                      disabled={quickBusy}
                      onClick={() => {
                        setQuickJob(item);
                        setQuickReason("");
                        setQuickError(null);
                      }}
                    >
                      {t(item.moderationHidden ? "quickRestore" : "quickHide")}
                    </button>
                  )}
                </div>
              </td>
            </tr>
          );
        })}
      </AdminTable>

      {selectedId && (
        <div className={cx(styles.card, styles.cardPad, styles.stack)}>
          {section === "reports" && canMutate && (
            <PrivateAttachments key={selectedId} kind="report" id={selectedId} canUpload={false} />
          )}
          <h2>{t("detail")}</h2>
          {loadingDetail && <p role="status">{t("loading")}</p>}
          {detailError && (
            <Notice tone="error">
              {detailError}{" "}
              <button type="button" className={styles.btn} onClick={() => setReload((value) => value + 1)}>
                {t("retryLoad")}
              </button>
            </Notice>
          )}
          {entry && (
            <>
              <p>
                <strong>{section === "jobs" ? entry.job?.title : entry.reason ?? selectedId}</strong> ·{" "}
                <StatusBadge
                  status={section === "reviews" ? entry.moderationStatus : entry.status ?? entry.job?.status}
                />
              </p>
              <p>
                {t("id")}: {selectedId} · {t("version")}: {entry.version ?? "—"}
              </p>
              {section === "jobs" && (
                <div className={styles.detailGrid}>
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>{t("client")}</span>
                    <ActorBadge id={entry.job?.clientId} />
                  </div>
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>{t("budget")}</span>
                    <span className={styles.detailValue}>
                      {formatMoney(locale, entry.job?.budgetMin, entry.job?.currency)}–
                      {formatMoney(locale, entry.job?.budgetMax, entry.job?.currency)}
                    </span>
                  </div>
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>{tOps("modCategory")}</span>
                    <span className={styles.detailValue}>
                      {entry.job?.categoryId
                        ? categoryNameById.get(entry.job.categoryId) ?? shortId(entry.job.categoryId)
                        : "—"}
                    </span>
                  </div>
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>{tOps("modExecType")}</span>
                    <span className={styles.detailValue}>
                      {entry.job?.executionType ? tOps(`modJobExecType_${entry.job.executionType}`) : "—"}
                    </span>
                  </div>
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>{tOps("modDeadline")}</span>
                    <span className={styles.detailValue}>{formatDate(entry.job?.deadlineAt, locale)}</span>
                  </div>
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>{tOps("modApplications")}</span>
                    <span className={styles.detailValue}>{entry.job?.applicationCount ?? 0}</span>
                  </div>
                </div>
              )}
              {section === "reviews" && (
                <div className={styles.stack}>
                  <div className={styles.detailGrid}>
                    <div className={styles.detailItem}>
                      <span className={styles.detailLabel}>{tOps("modReviewer")}</span>
                      <ActorBadge id={entry.reviewerId} />
                    </div>
                    <div className={styles.detailItem}>
                      <span className={styles.detailLabel}>{tOps("modReviewee")}</span>
                      <ActorBadge id={entry.revieweeId} />
                    </div>
                    <div className={styles.detailItem}>
                      <span className={styles.detailLabel}>{tOps("modDirection")}</span>
                      <span className={styles.detailValue}>{directionLabel(entry.direction)}</span>
                    </div>
                    <div className={styles.detailItem}>
                      <span className={styles.detailLabel}>{t("comment")}</span>
                      <span className={styles.detailValue}>{entry.comment || "—"}</span>
                    </div>
                  </div>
                  <div className={styles.inlineLinks}>
                    {entry.orderId && (
                      <Link
                        href={`/${locale}/admin/monitoring?orderId=${encodeURIComponent(entry.orderId)}`}
                        className={styles.quickLink}
                      >
                        <ExternalLink size={14} aria-hidden="true" />
                        {tOps("modViewOrder")} ({shortId(entry.orderId)})
                      </Link>
                    )}
                    {entry.serviceId && (
                      <Link
                        href={`/${locale}?page=detail&serviceId=${encodeURIComponent(entry.serviceId)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.quickLink}
                      >
                        <ExternalLink size={14} aria-hidden="true" />
                        {tOps("modViewService")} ({shortId(entry.serviceId)})
                      </Link>
                    )}
                  </div>
                </div>
              )}
              {section === "reports" && (
                <p>
                  {t("target")}: {entry.targetType} / {entry.targetId} · {entry.description || "—"}
                </p>
              )}
              {section === "disputes" && (
                <>
                  <p>
                    {t("order")}: {entry.orderId} · {t("assigned")}: <ActorBadge id={entry.assignedAdminId} />
                  </p>
                  <p>{entry.description || "—"}</p>
                  {entry.evidenceRequest && (
                    <p>
                      {t("evidenceRequest")}: {entry.evidenceRequest}
                    </p>
                  )}
                  <h3>{t("evidence")}</h3>
                  {current?.evidence.length ? (
                    <ul>
                      {current.evidence.map((file) => (
                        <li key={file.id}>
                          {file.mimeType} · {file.sizeBytes} {t("bytes")} · {formatDate(file.createdAt, locale)} ·{" "}
                          {file.uploaderId}{" "}
                          <button
                            type="button"
                            className={styles.btn}
                            disabled={downloading !== null}
                            onClick={() => void download(file)}
                          >
                            {t("download")}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>{t(entry.assignedAdminId === userId ? "noEvidence" : "evidenceAssignedOnly")}</p>
                  )}
                  {current?.decision && (
                    <div className={styles.card}>
                      <h3>{t("decision")}</h3>
                      <p>
                        {current.decision.operation} · {current.decision.executionStatus}
                      </p>
                      <p>
                        {t("faultType")}: {current.decision.faultType}
                        {current.decision.lateCycles ? ` · ${t("lateCycles")}: ${current.decision.lateCycles}` : ""}
                      </p>
                      {current.decision.supersedesDecisionId && (
                        <p>
                          {t("supersedesDecisionId")}: {current.decision.supersedesDecisionId}
                        </p>
                      )}
                      <p>
                        {t("paymentStep")}: {current.decision.paymentStatus} · {t("orderStep")}:{" "}
                        {current.decision.orderStatus}
                      </p>
                      {current.decision.lastError && <p role="alert">{current.decision.lastError}</p>}
                    </div>
                  )}
                </>
              )}
              <h3>{t("history")}</h3>
              <p>{t(roles.includes("SUPER_ADMIN") ? "historyAll" : "historyOwn")}</p>
              <AdminTable list={history} headers={[t("createdAt"), t("action"), t("actor"), t("correlationId")]}>
                {history.items.map((row) => (
                  <tr key={row.adminActionLogId || row.id}>
                    <td>{formatDate(row.createdAt, locale)}</td>
                    <td>{row.action}</td>
                    <td>{row.actorId}</td>
                    <td>{row.correlationId || "—"}</td>
                  </tr>
                ))}
              </AdminTable>
              {section === "disputes" && entry.orderId && <OrderContextCard key={entry.orderId} orderId={entry.orderId} />}
              {actions.length > 0 && (
                <div className={styles.badgeRow}>
                  {actions.map((action) => (
                    <button
                      key={action}
                      type="button"
                      className={styles.btn}
                      onClick={() => {
                        setPending(action);
                        setReason("");
                        setEvidenceSummary("");
                        setOperation("REJECT");
                        setBranch("CLIENT");
                        setFaultType("NONE");
                        setLateCycles(1);
                        setSupersedesDecisionId("");
                        setSeriousEvidenceError(false);
                        setExtensionParty(extensionOptions[0] ?? "CLIENT");
                        setExtensionUntil("");
                        setCashEnabled(entry.caseType === "CASH_PAYMENT");
                        setWorkAccepted(false);
                        setPaymentReceived(false);
                        setActualReceivedAmount("");
                        setNotice(null);
                      }}
                    >
                      {t(action)}
                    </button>
                  ))}
                </div>
              )}
              {canMutate && pending && (
                <form className={styles.form} onSubmit={(event) => void submit(event)}>
                  <h3>{t(pending)}</h3>
                  <label className={styles.field}>
                    {t("reason")}
                    <textarea
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      maxLength={1000}
                      required
                    />
                  </label>
                  {pending === "extendEvidence" && (
                    <>
                      <label className={styles.field}>
                        {t("extensionParty")}
                        <select
                          value={extensionParty}
                          onChange={(event) => {
                            setExtensionParty(event.target.value);
                            setExtensionUntil("");
                          }}
                        >
                          {extensionOptions.map((party) => (
                            <option key={party} value={party}>
                              {t(party === "CLIENT" ? "clientParty" : "providerParty")}
                            </option>
                          ))}
                        </select>
                      </label>
                      <p>
                        {t("extensionBase")}: {formatDate(extensionBase, locale)}
                      </p>
                      <label className={styles.field}>
                        {t("extensionUntil")}
                        <input
                          type="datetime-local"
                          value={extensionUntil}
                          onChange={(event) => setExtensionUntil(event.target.value)}
                          required
                        />
                      </label>
                      <p>{t("extensionRule")}</p>
                    </>
                  )}
                  {pending === "resolve" && (
                    <>
                      <label className={styles.field}>
                        {t("operation")}
                        <select value={operation} onChange={(event) => {
                          const next = event.target.value;
                          setOperation(next);
                          if (next === "REFUND" && branch === "NONE") setBranch("CLIENT");
                        }}>
                          {(["POST_PAYMENT", "CASH_PAYMENT"].includes(entry.caseType ?? "")
                            ? ["REJECT", "SUPPORT"]
                            : ["REJECT", "RELEASE", "REFUND", "SUPPORT"]
                          ).map((op) => (
                            <option key={op} value={op}>
                              {op === "REJECT"
                                ? t("rejectCase")
                                : op === "RELEASE"
                                  ? t("release")
                                  : op === "REFUND"
                                    ? t("refund")
                                    : t("support")}
                            </option>
                          ))}
                        </select>
                      </label>
                      {(operation === "REFUND" || operation === "SUPPORT") && (
                        <label className={styles.field}>
                          {t("faultParty")}
                          <select value={branch} onChange={(event) => setBranch(event.target.value)}>
                            {operation === "SUPPORT" && (
                              <option value="NONE">{tOps("modFaultNoneOption")}</option>
                            )}
                            <option value="CLIENT">CLIENT</option>
                            <option value="PROVIDER">PROVIDER</option>
                          </select>
                        </label>
                      )}
                      {entry.caseType !== "POST_PAYMENT" && (
                        <label className={styles.field}>
                          <input
                            type="checkbox"
                            checked={cashEnabled}
                            disabled={entry.caseType === "CASH_PAYMENT"}
                            onChange={(event) => setCashEnabled(event.target.checked)}
                          />{" "}
                          {t("onsiteCash")}
                        </label>
                      )}
                      {cashEnabled && (
                        <>
                          <label className={styles.field}>
                            <input
                              type="checkbox"
                              checked={workAccepted}
                              onChange={(event) => setWorkAccepted(event.target.checked)}
                            />{" "}
                            {t("workAccepted")}
                          </label>
                          <label className={styles.field}>
                            <input
                              type="checkbox"
                              checked={paymentReceived}
                              onChange={(event) => setPaymentReceived(event.target.checked)}
                            />{" "}
                            {t("paymentReceived")}
                          </label>
                          <label className={styles.field}>
                            {t("actualReceivedAmount")}
                            <input
                              inputMode="numeric"
                              value={actualReceivedAmount}
                              onChange={(event) => setActualReceivedAmount(event.target.value)}
                            />
                          </label>
                        </>
                      )}
                      <label className={styles.field}>
                        {t("faultType")}
                        <select value={faultType} onChange={(event) => setFaultType(event.target.value)}>
                          {(["NONE", "LATE", "ABANDONMENT", "CAPABILITY", "CORRECTION"] as const).map((value) => (
                            <option key={value} value={value}>
                              {t(`fault${value}`)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <p>{t("faultRules")}</p>
                      {faultType === "LATE" && (
                        <label className={styles.field}>
                          {t("lateCycles")}
                          <input
                            type="number"
                            min={1}
                            max={6}
                            value={lateCycles}
                            onChange={(event) => setLateCycles(Number(event.target.value))}
                          />
                        </label>
                      )}
                      {faultType === "CORRECTION" && (
                        <>
                          <label className={styles.field}>
                            {t("supersedesDecisionId")}
                            <input
                              type="text"
                              value={supersedesDecisionId}
                              onChange={(event) => setSupersedesDecisionId(event.target.value)}
                            />
                          </label>
                          <label className={styles.field}>
                            <input
                              type="checkbox"
                              checked={seriousEvidenceError}
                              onChange={(event) => setSeriousEvidenceError(event.target.checked)}
                            />{" "}
                            {t("seriousEvidenceError")}
                          </label>
                          <p>{t("correctionRule")}</p>
                        </>
                      )}
                      <label className={styles.field}>
                        {t("evidenceSummary")}
                        <textarea
                          value={evidenceSummary}
                          onChange={(event) => setEvidenceSummary(event.target.value)}
                          maxLength={2000}
                          required
                        />
                      </label>
                    </>
                  )}
                  <div className={styles.badgeRow}>
                    <button
                      type="submit"
                      className={cx(styles.btn, styles.btnPrimary)}
                      disabled={
                        busy ||
                        !reason.trim() ||
                        (pending === "resolve" && !decisionBody) ||
                        (pending === "extendEvidence" && !extensionValid)
                      }
                    >
                      {t("confirm")}
                    </button>
                    <button type="button" className={styles.btn} disabled={busy} onClick={() => setPending(null)}>
                      {t("cancel")}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
          {notice && <Notice tone={notice.tone}>{notice.message}</Notice>}
        </div>
      )}

      {section === "jobs" && canMutate && quickJob && (
        <ConfirmDialog
          title={`${t(quickJob.moderationHidden ? "quickRestore" : "quickHide")}: ${quickJob.job?.title ?? entryId("jobs", quickJob) ?? ""}`}
          body={
            <div className={styles.form}>
              {quickError && <Notice tone="error">{quickError}</Notice>}
              <label className={styles.field}>
                {t("reason")}
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={quickReason}
                  disabled={quickBusy}
                  onChange={(e) => setQuickReason(e.target.value)}
                  required
                />
              </label>
            </div>
          }
          confirmLabel={t(quickJob.moderationHidden ? "quickRestore" : "quickHide")}
          danger={!quickJob.moderationHidden}
          busy={quickBusy}
          disabled={!quickReason.trim()}
          onConfirm={() => void submitQuickJob()}
          onCancel={() => {
            if (!quickBusy) {
              setQuickJob(null);
              setQuickReason("");
              setQuickError(null);
            }
          }}
        />
      )}
    </section>
  );
}
