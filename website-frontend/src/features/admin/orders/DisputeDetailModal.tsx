"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { apiErrorMessage } from "@/lib/api/errors";
import adminApi from "@/marketplace/api/adminApi";
import { useAdmin } from "../AdminShell";
import { shortCode } from "../adminFilter";
import { formatAdminTimestamp } from "../components/AdminDateCell";
import { AdminDetailPair } from "../components/AdminDetailPair";
import { AdminModal } from "../components/AdminModal";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { CopyIdButton } from "../components/CopyIdButton";
import { SlideConfirm } from "../components/SlideConfirm";
import { OrderDetailModal } from "./OrderDetailModal";
import shared from "../components/AdminShared.module.css";

export type DisputeRow = {
  disputeId: string;
  orderId: string;
  clientId?: string;
  providerId?: string;
  caseType?: string;
  reason?: string;
  description?: string | null;
  status: string;
  assignedAdminId?: string | null;
  evidenceRequest?: string | null;
  evidenceDeadline?: string | null;
  version: number;
  createdAt?: string | null;
};

type DisputeDecision = {
  decisionId: string;
  operation: string;
  faultType?: string;
  reason: string;
  executionStatus: string;
  lastError?: string | null;
  version?: number;
};

type SubDialog = "takeover" | "evidence" | "extend" | null;

type Props = {
  dispute: DisputeRow | null;
  onClose: () => void;
};

export function DisputeDetailModal({ dispute, onClose }: Props) {
  const t = useTranslations("admin");
  const tMod = useTranslations("adminModeration");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { sessionKey } = useAdmin();

  const [subDialog, setSubDialog] = useState<SubDialog>(null);
  const [sliderOpen, setSliderOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [orderPreviewId, setOrderPreviewId] = useState<string | null>(null);

  // Evidence request & extension state
  const [note, setNote] = useState("");
  const [extParty, setExtParty] = useState<"CLIENT" | "PROVIDER">("CLIENT");
  const [extUntil, setExtUntil] = useState("");

  // Inline 2-step resolution wizard inside right .decisionCard (matches dispute.png!)
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [operation, setOperation] = useState("RELEASE");
  const [branch, setBranch] = useState("NONE");
  const [faultType, setFaultType] = useState("NONE");
  const [lateCycles, setLateCycles] = useState("1");
  const [decisionReason, setDecisionReason] = useState("");
  const [evidenceSummary, setEvidenceSummary] = useState("");
  const [cashPaymentReceived, setCashPaymentReceived] = useState(false);
  const [cashActualReceived, setCashActualReceived] = useState("0");

  const isSupportCase = Boolean(
    dispute && ["POST_PAYMENT", "CASH_PAYMENT"].includes(dispute.caseType ?? ""),
  );

  const orderContextQuery = useQuery({
    queryKey: ["admin", sessionKey, "dispute-order-context", dispute?.orderId],
    enabled: Boolean(dispute?.orderId),
    retry: false,
    queryFn: async () => {
      try {
        const res = await adminApi.getOrder(dispute!.orderId);
        return (res?.result?.order ?? res?.result ?? null) as {
          executionType?: string;
          paymentMethod?: string;
          totalAmount?: number;
          orderStatus?: string;
          paymentStatus?: string;
          startedAt?: string | null;
        } | null;
      } catch {
        return null;
      }
    },
  });

  const incidentsQuery = useQuery({
    queryKey: ["admin", sessionKey, "dispute-onsite-incidents", dispute?.orderId],
    enabled: Boolean(dispute?.orderId),
    retry: false,
    queryFn: async () => {
      try {
        const res = await adminApi.listOnsiteIncidents({ orderId: dispute!.orderId, size: 10 });
        const list = res?.result?.data ?? res?.result?.content ?? [];
        return (Array.isArray(list) ? list : []) as {
          incidentType?: string;
          forceMajeure?: boolean;
        }[];
      } catch {
        return [];
      }
    },
  });

  const orderContext = orderContextQuery.data ?? null;
  const onsiteIncidents = incidentsQuery.data ?? [];
  const isOnsite = orderContext?.executionType === "ONSITE";
  const isCashEscrow = !isSupportCase && orderContext?.paymentMethod === "CASH";
  const requiresCashEvidence = isCashEscrow && (operation === "RELEASE" || operation === "REFUND");
  const isEarlyCancelNoFault =
    isOnsite && onsiteIncidents.some((inc) => inc.incidentType === "CANCELLATION_BEFORE_24H");
  const orderTotalAmount = Number(orderContext?.totalAmount ?? 0);

  const decisionQuery = useQuery({
    queryKey: ["admin", sessionKey, "dispute-decision", dispute?.disputeId],
    enabled: Boolean(dispute),
    retry: false,
    queryFn: async () => {
      try {
        return (await adminApi.getDisputeDecision(dispute!.disputeId))?.result as DisputeDecision | null;
      } catch {
        return null;
      }
    },
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "disputes"] });
    await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "dispute-decision", dispute?.disputeId] });
    await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "stats"] });
  };

  const takeOverMutation = useMutation({
    mutationFn: (target: DisputeRow) =>
      adminApi.takeOverDispute(target.disputeId, {
        reason: note.trim() || "DISPUTE_TAKEN_OVER",
        expectedVersion: target.version,
      }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("common.saved") });
      setNote("");
      setSubDialog(null);
      setSliderOpen(false);
      await invalidate();
      onClose();
    },
    onError: (error) => setActionError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const evidenceMutation = useMutation({
    mutationFn: (target: DisputeRow) =>
      adminApi.requestDisputeEvidence(target.disputeId, {
        reason: note.trim(),
        expectedVersion: target.version,
      }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("common.saved") });
      setNote("");
      setSubDialog(null);
      setSliderOpen(false);
      await invalidate();
    },
    onError: (error) => setActionError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const extendMutation = useMutation({
    mutationFn: (target: DisputeRow) =>
      adminApi.extendDisputeEvidence(target.disputeId, {
        party: extParty,
        requestedUntil: new Date(extUntil).toISOString(),
        reason: note.trim() || "EVIDENCE_EXTENSION",
        expectedVersion: target.version,
      }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("common.saved") });
      setExtUntil("");
      setNote("");
      setSubDialog(null);
      setSliderOpen(false);
      await invalidate();
    },
    onError: (error) => setActionError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const allowsPartyFault = operation === "REFUND" || (isSupportCase && operation === "SUPPORT");

  const resolveMutation = useMutation({
    mutationFn: (target: DisputeRow) => {
      const effectiveBranch = allowsPartyFault ? branch : "NONE";
      const effectiveFault = allowsPartyFault ? faultType : "NONE";
      const parsedCash = Number(cashActualReceived);
      const body: Record<string, unknown> = {
        operation,
        branch: effectiveBranch,
        faultType: effectiveFault,
        lateCycles: effectiveFault === "LATE" ? Number(lateCycles) || 1 : 0,
        reason: decisionReason.trim(),
        evidenceSummary: evidenceSummary.trim(),
        expectedVersion: target.version,
        seriousEvidenceError: false,
      };
      if (requiresCashEvidence) {
        body.cash = {
          workAccepted: operation === "RELEASE",
          paymentReceived: cashPaymentReceived,
          actualReceivedAmount: cashPaymentReceived
            ? orderTotalAmount
            : Number.isFinite(parsedCash)
              ? Math.trunc(parsedCash)
              : 0,
        };
      }
      return adminApi.resolveDispute(target.disputeId, body);
    },
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("common.saved") });
      setStep(0);
      setSliderOpen(false);
      await invalidate();
      onClose();
    },
    onError: (error) => setActionError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const retryMutation = useMutation({
    mutationFn: (dec: DisputeDecision) =>
      adminApi.retryDecision(dec.decisionId, {
        reason: "RETRY_DECISION_EXECUTION",
        expectedVersion: dec.version ?? 0,
      }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("common.saved") });
      await invalidate();
    },
    onError: (error) => setActionError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const busy =
    takeOverMutation.isPending ||
    evidenceMutation.isPending ||
    extendMutation.isPending ||
    resolveMutation.isPending ||
    retryMutation.isPending;

  const active = Boolean(dispute && ["OPEN", "UNDER_REVIEW"].includes(dispute.status));
  const decision = decisionQuery.data ?? null;

  const closeAll = () => {
    setStep(0);
    setSubDialog(null);
    setSliderOpen(false);
    setActionError(null);
    onClose();
  };

  const operationOptions = isSupportCase
    ? [
        { value: "SUPPORT", label: tMod("support") },
        { value: "REJECT", label: tMod("rejectCase") },
      ]
    : [
        { value: "RELEASE", label: tMod("release") },
        { value: "REFUND", label: tMod("refund") },
        { value: "REJECT", label: tMod("rejectCase") },
      ];

  const branchOptions = isEarlyCancelNoFault && operation === "REFUND"
    ? [{ value: "NONE", label: tMod("faultNONE") }]
    : [
        { value: "NONE", label: tMod("faultNONE") },
        { value: "PROVIDER", label: t("orders.provider") },
        { value: "CLIENT", label: t("orders.client") },
      ];

  const faultOptions = [
    { value: "NONE", label: tMod("faultNONE") },
    ...(!isOnsite && branch !== "CLIENT"
      ? [{ value: "LATE", label: tMod("faultLATE") }]
      : []),
    ...(allowsPartyFault && branch === "PROVIDER"
      ? [
          { value: "ABANDONMENT", label: tMod("faultABANDONMENT") },
          { value: "CAPABILITY", label: tMod("faultCAPABILITY") },
        ]
      : []),
  ];

  const labelForOperation = (op: string) =>
    operationOptions.find((item) => item.value === op)?.label ?? op;
  const labelForBranch = (b: string) =>
    b === "CLIENT" ? t("orders.client") : b === "PROVIDER" ? t("orders.provider") : tMod("faultNONE");
  const labelForFault = (f: string) =>
    ({
      NONE: tMod("faultNONE"),
      LATE: tMod("faultLATE"),
      ABANDONMENT: tMod("faultABANDONMENT"),
      CAPABILITY: tMod("faultCAPABILITY"),
    }[f] ?? f);

  const cashAmountNumber = Number(cashActualReceived);
  const cashEvidenceValid =
    !requiresCashEvidence ||
    cashPaymentReceived ||
    (cashActualReceived.trim() !== "" &&
      Number.isInteger(cashAmountNumber) &&
      cashAmountNumber >= 0 &&
      (orderTotalAmount <= 0 || cashAmountNumber <= orderTotalAmount));

  const wizardValid =
    decisionReason.trim().length > 0 &&
    evidenceSummary.trim().length > 0 &&
    cashEvidenceValid;

  return (
    <>
      <AdminModal
        open={Boolean(dispute) && !subDialog}
        onOpenChange={(open) => {
          if (!open) closeAll();
        }}
        dismissible={!sliderOpen && !busy}
        wide
        title={
          dispute ? (
            <span className={shared.titleRow}>
              <span>
                {t("sections.order-support")} · {shortCode("DP", dispute.disputeId)}
              </span>
              <CopyIdButton value={dispute.disputeId} label={t("copyId")} copiedMessage={t("copiedId")} />
            </span>
          ) : ""
        }
      >
        {dispute && (
          <div className={shared.modalGrid}>
            <div className={shared.stack}>
              <div className={shared.summary}>
                <AdminStatusBadge status={dispute.status} />
                <h2>{dispute.reason || shortCode("DP", dispute.disputeId)}</h2>
                <div className={shared.pairs}>
                  <AdminDetailPair
                    label={t("orders.client")}
                    value={dispute.clientId ? shortCode("US", dispute.clientId) : t("common.missing")}
                  />
                  <AdminDetailPair
                    label={t("orders.provider")}
                    value={dispute.providerId ? shortCode("PR", dispute.providerId) : t("common.missing")}
                  />
                  <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(dispute.createdAt, locale)} />
                  <AdminDetailPair label={t("orders.order")} value={shortCode("OD", dispute.orderId)} />
                  {dispute.evidenceDeadline && (
                    <AdminDetailPair
                      label={t("orders.deadline")}
                      value={formatAdminTimestamp(dispute.evidenceDeadline, locale)}
                    />
                  )}
                </div>
              </div>

              {dispute.description && <p className={shared.excerpt}>{dispute.description}</p>}

              <section className={shared.stack}>
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>{t("orders.deliveryHistory")}</h3>
                <button
                  type="button"
                  className={shared.inlineLink}
                  onClick={() => setOrderPreviewId(dispute.orderId)}
                >
                  {t("orders.deliveryHistory")} · {shortCode("OD", dispute.orderId)}
                </button>
              </section>
            </div>

            <div className={shared.decisionCard}>
              {step === 0 && (
                <>
                  <h3>{t("sections.order-support")}</h3>
                  {decision ? (
                    <div className={shared.pairs}>
                      <AdminDetailPair label={t("orders.decisionOutcome")} value={labelForOperation(decision.operation)} />
                      <AdminDetailPair
                        label={t("orders.decisionStatus")}
                        value={<AdminStatusBadge status={decision.executionStatus} />}
                      />
                      <AdminDetailPair label={t("common.reason")} value={decision.reason} />
                      {decision.lastError && <AdminDetailPair label="Error" value={decision.lastError} />}
                    </div>
                  ) : (
                    <p style={{ margin: 0, fontSize: 13, color: "var(--ink-soft)" }}>
                      {dispute.assignedAdminId
                        ? `${tMod("assigned")} · ${shortCode("US", dispute.assignedAdminId)}`
                        : t("orders.bothPartiesNotice")}
                    </p>
                  )}

                  {decision && decision.executionStatus !== "COMPLETED" && (
                    <div className={shared.footerRow}>
                      <Button
                        variant="dark"
                        loading={retryMutation.isPending}
                        onClick={() => retryMutation.mutate(decision)}
                      >
                        {t("orders.retryExecution")}
                      </Button>
                    </div>
                  )}

                  {active && (
                    <div className={shared.footerRow} style={{ borderTop: "1px solid var(--border-default)", paddingTop: 16 }}>
                      {dispute.status === "OPEN" && (
                        <Button
                          variant="dark"
                          onClick={() => {
                            setNote("");
                            setActionError(null);
                            setSubDialog("takeover");
                          }}
                        >
                          {t("orders.takeOver")}
                        </Button>
                      )}
                      {dispute.status === "UNDER_REVIEW" && (
                        <>
                          <Button
                            variant="secondary"
                            onClick={() => {
                              setNote("");
                              setExtUntil("");
                              setActionError(null);
                              setSubDialog(dispute.evidenceRequest ? "extend" : "evidence");
                            }}
                          >
                            {dispute.evidenceRequest ? t("orders.extendEvidence") : t("orders.requestEvidence")}
                          </Button>
                          <Button
                            variant="dark"
                            onClick={() => {
                              setActionError(null);
                              const defaultOp = isSupportCase ? "SUPPORT" : "RELEASE";
                              setOperation(defaultOp);
                              setBranch("NONE");
                              setFaultType("NONE");
                              setLateCycles("1");
                              setCashPaymentReceived(defaultOp === "RELEASE");
                              setCashActualReceived(
                                defaultOp === "RELEASE" && orderTotalAmount > 0
                                  ? String(orderTotalAmount)
                                  : "0",
                              );
                              setStep(1);
                            }}
                          >
                            {t("orders.decide")}
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </>
              )}

              {step === 1 && (
                <>
                  <div>
                    <small style={{ color: "var(--ink-soft)", fontSize: 12 }}>{t("orders.step1")}</small>
                    <h3 style={{ marginTop: 4 }}>{t("orders.decide")}</h3>
                  </div>

                  <Select
                    label={t("orders.decisionOutcome")}
                    value={operation}
                    options={operationOptions}
                    onChange={(event) => {
                      const next = event.target.value;
                      setOperation(next);
                      const nextAllowsParty = next === "REFUND" || (isSupportCase && next === "SUPPORT");
                      if (!nextAllowsParty) {
                        setBranch("NONE");
                        setFaultType("NONE");
                      } else if (next === "REFUND" && isEarlyCancelNoFault) {
                        setBranch("NONE");
                        setFaultType("NONE");
                      }
                      if (isCashEscrow) {
                        const releaseOp = next === "RELEASE";
                        setCashPaymentReceived(releaseOp);
                        setCashActualReceived(
                          releaseOp && orderTotalAmount > 0 ? String(orderTotalAmount) : "0",
                        );
                      }
                    }}
                  />

                  {allowsPartyFault && (
                    <>
                      <Select
                        label={t("orders.responsibleParty")}
                        value={branch}
                        options={branchOptions}
                        onChange={(event) => {
                          const next = event.target.value;
                          setBranch(next);
                          if (
                            (next !== "PROVIDER" && (faultType === "ABANDONMENT" || faultType === "CAPABILITY")) ||
                            (next === "CLIENT" && faultType === "LATE")
                          ) {
                            setFaultType("NONE");
                          }
                        }}
                      />
                      <Select
                        label={t("orders.faultType")}
                        value={faultType}
                        options={faultOptions}
                        onChange={(event) => setFaultType(event.target.value)}
                      />
                      {faultType === "LATE" && !isOnsite && (
                        <Input
                          label={t("orders.lateCycles")}
                          type="number"
                          min={1}
                          max={6}
                          value={lateCycles}
                          onChange={(event) => setLateCycles(event.target.value)}
                        />
                      )}
                    </>
                  )}

                  {requiresCashEvidence && (
                    <div className={shared.stack}>
                      <h4 style={{ margin: 0, fontSize: 13, fontWeight: 700 }}>{tMod("onsiteCash")}</h4>
                      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                        <input
                          type="checkbox"
                          checked={cashPaymentReceived}
                          onChange={(event) => {
                            const checked = event.target.checked;
                            setCashPaymentReceived(checked);
                            if (checked && orderTotalAmount > 0) {
                              setCashActualReceived(String(orderTotalAmount));
                            }
                          }}
                        />
                        <span>{tMod("paymentReceived")}</span>
                      </label>
                      <Input
                        label={tMod("actualReceivedAmount")}
                        type="number"
                        min={0}
                        max={orderTotalAmount > 0 ? orderTotalAmount : undefined}
                        step={1}
                        required
                        readOnly={cashPaymentReceived}
                        value={cashPaymentReceived && orderTotalAmount > 0 ? String(orderTotalAmount) : cashActualReceived}
                        onChange={(event) => setCashActualReceived(event.target.value)}
                      />
                    </div>
                  )}

                  <Textarea
                    label={t("common.reason")}
                    required
                    rows={2}
                    maxLength={1000}
                    value={decisionReason}
                    onChange={(event) => setDecisionReason(event.target.value)}
                  />
                  <Textarea
                    label={t("orders.evidenceSummary")}
                    required
                    rows={3}
                    maxLength={2000}
                    value={evidenceSummary}
                    onChange={(event) => setEvidenceSummary(event.target.value)}
                  />

                  {actionError && <p className={shared.inlineError} role="alert">{actionError}</p>}

                  <div className={shared.footerRow} style={{ borderTop: "1px solid var(--border-default)", paddingTop: 16 }}>
                    <Button variant="secondary" onClick={() => setStep(0)}>
                      {t("common.cancel")}
                    </Button>
                    <Button variant="dark" disabled={!wizardValid} onClick={() => setStep(2)}>
                      {t("orders.reviewBtn")}
                    </Button>
                  </div>
                </>
              )}

              {step === 2 && (
                <>
                  <div>
                    <small style={{ color: "var(--ink-soft)", fontSize: 12 }}>{t("orders.step2")}</small>
                    <h3 style={{ marginTop: 4 }}>{t("orders.reviewBtn")}</h3>
                  </div>

                  <div className={shared.pairs}>
                    <AdminDetailPair label={t("orders.decisionOutcome")} value={labelForOperation(operation)} />
                    <AdminDetailPair
                      label={t("orders.responsibleParty")}
                      value={labelForBranch(allowsPartyFault ? branch : "NONE")}
                    />
                    <AdminDetailPair
                      label={t("orders.faultType")}
                      value={
                        labelForFault(allowsPartyFault ? faultType : "NONE") +
                        (allowsPartyFault && faultType === "LATE" ? ` × ${lateCycles}` : "")
                      }
                    />
                    {requiresCashEvidence && (
                      <AdminDetailPair
                        label={tMod("actualReceivedAmount")}
                        value={cashPaymentReceived && orderTotalAmount > 0 ? String(orderTotalAmount) : cashActualReceived}
                      />
                    )}
                    <AdminDetailPair label={t("common.reason")} value={decisionReason} />
                    <AdminDetailPair label={t("orders.evidenceSummary")} value={evidenceSummary} />
                  </div>

                  {actionError && <p className={shared.inlineError} role="alert">{actionError}</p>}

                  <div className={shared.footerRow} style={{ borderTop: "1px solid var(--border-default)", paddingTop: 16 }}>
                    <Button variant="secondary" disabled={busy} onClick={() => setStep(1)}>
                      {t("orders.editBtn")}
                    </Button>
                    <SlideConfirm
                      tone={operation === "REJECT" ? "danger" : "positive"}
                      buttonVariant="dark"
                      triggerLabel={t("orders.confirmDecision")}
                      sliderLabel={operation === "REJECT" ? t("common.slideDanger") : t("common.slideConfirm")}
                      loading={resolveMutation.isPending}
                      onOpenChange={setSliderOpen}
                      onConfirm={() => resolveMutation.mutateAsync(dispute)}
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </AdminModal>

      <AdminModal
        open={Boolean(dispute && subDialog)}
        onOpenChange={(open) => {
          if (!open) {
            setSubDialog(null);
            setSliderOpen(false);
            setActionError(null);
          }
        }}
        dismissible={!sliderOpen && !busy}
        title={
          subDialog === "takeover"
            ? t("orders.takeOver")
            : subDialog === "evidence"
              ? t("orders.requestEvidence")
              : subDialog === "extend"
                ? t("orders.extendEvidence")
                : ""
        }
        actions={
          dispute && subDialog ? (
            <>
              <Button variant="secondary" disabled={busy} onClick={() => setSubDialog(null)}>
                {t("common.cancel")}
              </Button>
              <SlideConfirm
                tone="positive"
                buttonVariant="dark"
                triggerLabel={t("common.confirm")}
                sliderLabel={t("common.slideConfirm")}
                disabled={
                  (subDialog === "evidence" && !note.trim()) ||
                  (subDialog === "extend" && !extUntil)
                }
                loading={busy}
                onOpenChange={setSliderOpen}
                onConfirm={() => {
                  if (subDialog === "takeover") return takeOverMutation.mutateAsync(dispute);
                  if (subDialog === "evidence") return evidenceMutation.mutateAsync(dispute);
                  return extendMutation.mutateAsync(dispute);
                }}
              />
            </>
          ) : undefined
        }
      >
        {dispute && subDialog && (
          <div className={shared.stack}>
            <div className={shared.summary}>
              <AdminStatusBadge status={dispute.status} />
              <h2>{shortCode("DP", dispute.disputeId)}</h2>
              <div className={shared.pairs}>
                <AdminDetailPair label={t("orders.order")} value={shortCode("OD", dispute.orderId)} />
                <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(dispute.createdAt, locale)} />
              </div>
            </div>

            {subDialog === "evidence" && <p className={shared.notice}>{t("orders.bothPartiesNotice")}</p>}

            {subDialog === "extend" && (
              <div className={shared.twoCol}>
                <Select
                  label={t("orders.party")}
                  value={extParty}
                  onChange={(event) => setExtParty(event.target.value as "CLIENT" | "PROVIDER")}
                  options={[
                    { value: "CLIENT", label: t("orders.client") },
                    { value: "PROVIDER", label: t("orders.provider") },
                  ]}
                />
                <Input
                  label={t("orders.deadline")}
                  type="datetime-local"
                  required
                  value={extUntil}
                  onChange={(event) => setExtUntil(event.target.value)}
                />
              </div>
            )}

            {subDialog !== "takeover" && (
              <Textarea
                label={t("common.reason")}
                required={subDialog === "evidence"}
                rows={3}
                maxLength={1000}
                value={note}
                placeholder={t("common.otherReasonPlaceholder")}
                onChange={(event) => setNote(event.target.value)}
              />
            )}

            {actionError && <p className={shared.inlineError} role="alert">{actionError}</p>}
          </div>
        )}
      </AdminModal>

      <OrderDetailModal orderId={orderPreviewId} onClose={() => setOrderPreviewId(null)} />
    </>
  );
}
