"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ContactRound, FileText } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Field";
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
import shared from "../components/AdminShared.module.css";

export type AdminProviderRow = {
  providerProfileId: string;
  userId?: string | null;
  businessName?: string | null;
  providerType?: string | null;
  bio?: string | null;
  headline?: string | null;
  serviceArea?: string | null;
  yearsOfExperience?: number | null;
  verificationStatus: string;
  joinedAt?: string | null;
};

type VerificationRow = {
  providerVerificationId: string;
  verificationType?: string | null;
  documentType?: string | null;
  verificationStatus: string;
  submittedAt?: string | null;
};

type DocumentRow = {
  verificationDocumentId?: string;
  id?: string;
  originalName?: string;
  mimeType?: string;
  mime?: string;
};

type Props = {
  provider: AdminProviderRow | null;
  onClose: () => void;
};

function unwrapBlob(response: unknown): Blob | null {
  if (response instanceof Blob) return response;
  if (response && typeof response === "object" && "data" in response) {
    const data = (response as { data: unknown }).data;
    if (data instanceof Blob) return data;
  }
  return null;
}

export function ProviderDetailModal({ provider, onClose }: Props) {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { sessionKey } = useAdmin();

  const [docIndex, setDocIndex] = useState(0);
  const [confirmDecision, setConfirmDecision] = useState<"APPROVE" | "REJECT" | null>(null);
  const [sliderOpen, setSliderOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [docState, setDocState] = useState<{ key: string; url: string | null; error: boolean }>({
    key: "",
    url: null,
    error: false,
  });

  const verificationsQuery = useQuery({
    queryKey: ["admin", sessionKey, "provider-verifications", provider?.providerProfileId],
    enabled: Boolean(provider),
    queryFn: async () => {
      const res = await adminApi.listProviderVerifications(provider!.providerProfileId, { page: 0, size: 10 });
      const data = res?.result?.data ?? res?.result?.content ?? res?.result ?? [];
      return (Array.isArray(data) ? data : []) as VerificationRow[];
    },
  });

  const pendingVerification =
    verificationsQuery.data?.find((item) => item.verificationStatus === "PENDING") ?? null;

  const latestVerification =
    pendingVerification ??
    verificationsQuery.data?.[0] ??
    null;

  const docsQuery = useQuery({
    queryKey: ["admin", sessionKey, "provider-docs", latestVerification?.providerVerificationId],
    enabled: Boolean(latestVerification?.providerVerificationId),
    queryFn: async () => {
      const res = await adminApi.listVerificationDocuments(latestVerification!.providerVerificationId);
      const data = res?.result ?? [];
      return (Array.isArray(data) ? data : []) as DocumentRow[];
    },
  });

  const docs = docsQuery.data ?? [];
  const safeIndex = docIndex < docs.length ? docIndex : 0;
  const activeDoc = docs[safeIndex] ?? null;
  const activeDocId = activeDoc?.id ?? activeDoc?.verificationDocumentId ?? "";
  const activeMime = activeDoc?.mime ?? activeDoc?.mimeType ?? "";

  const verificationId = latestVerification?.providerVerificationId ?? "";
  const activeKey = verificationId && activeDocId ? `${verificationId}:${activeDocId}` : "";

  useEffect(() => {
    if (!activeKey) return;
    let cancelled = false;
    let createdUrl: string | null = null;
    adminApi
      .downloadVerificationDocument(verificationId, activeDocId)
      .then((res) => {
        if (cancelled) return;
        const blob = unwrapBlob(res);
        if (!blob) {
          setDocState({ key: activeKey, url: null, error: true });
          return;
        }
        createdUrl = URL.createObjectURL(blob);
        setDocState({ key: activeKey, url: createdUrl, error: false });
      })
      .catch(() => {
        if (!cancelled) setDocState({ key: activeKey, url: null, error: true });
      });
    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [activeKey, verificationId, activeDocId]);

  const blobUrl = activeKey && docState.key === activeKey ? docState.url : null;
  const docLoading = Boolean(activeKey) && docState.key !== activeKey;
  const docError = activeKey && docState.key === activeKey && docState.error ? t("providers.docError") : null;

  const decideMutation = useMutation({
    mutationFn: ({ target, decision }: { target: AdminProviderRow; decision: "APPROVE" | "REJECT" }) =>
      adminApi.decideProviderApplication(target.providerProfileId, {
        decision,
        verificationId: pendingVerification?.providerVerificationId,
        reason: reason.trim() || undefined,
      }),
    onSuccess: async (_res, vars) => {
      toast.show({
        tone: "success",
        message: vars.decision === "APPROVE" ? t("providers.approveSuccess") : t("providers.rejectSuccess"),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "providers"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "provider-verifications"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "stats"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "queue"] }),
      ]);
      setConfirmDecision(null);
      setReason("");
      setActionError(null);
      setSliderOpen(false);
      onClose();
    },
    onError: (error) => setActionError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const handleClose = () => {
    setDocIndex(0);
    setConfirmDecision(null);
    setReason("");
    setActionError(null);
    setSliderOpen(false);
    onClose();
  };

  const canApprove = Boolean(
    provider && !verificationsQuery.isPending && pendingVerification,
  );
  const canReject = Boolean(
    provider && !verificationsQuery.isPending && (pendingVerification || provider.verificationStatus === "PENDING"),
  );
  const missingKycForPendingProfile = Boolean(
    provider && !verificationsQuery.isPending && provider.verificationStatus === "PENDING" && !pendingVerification,
  );

  const isPdf = activeMime.toLowerCase().includes("pdf");
  const titleName = provider?.businessName || (provider ? shortCode("PR", provider.providerProfileId) : "");

  return (
    <>
      <AdminModal
        open={Boolean(provider) && !confirmDecision}
        onOpenChange={(open) => {
          if (!open) handleClose();
        }}
        wide
        title={
          provider ? (
            <span className={shared.titleRow}>
              <span>
                {t("sections.providers")} · {shortCode("PR", provider.providerProfileId)}
              </span>
              <CopyIdButton
                value={provider.providerProfileId}
                label={t("copyId")}
                copiedMessage={t("copiedId")}
              />
            </span>
          ) : ""
        }
        actions={
          provider && (canApprove || canReject) ? (
            <>
              {canReject && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setActionError(null);
                    setReason("");
                    setConfirmDecision("REJECT");
                  }}
                >
                  {pendingVerification ? t("providers.rejectBoth") : t("common.reject")}
                </Button>
              )}
              {canApprove && (
                <Button
                  variant="dark"
                  onClick={() => {
                    setActionError(null);
                    setReason("");
                    setConfirmDecision("APPROVE");
                  }}
                >
                  {t("providers.approveBoth")}
                </Button>
              )}
            </>
          ) : undefined
        }
      >
        {provider && (
          <div className={shared.modalGrid}>
            <div className={shared.stack}>
              <div className={shared.summary}>
                <AdminStatusBadge status={provider.verificationStatus} />
                <h2>{titleName}</h2>
                <div className={shared.pairs}>
                  <AdminDetailPair
                    label={t("providers.user")}
                    value={provider.userId ? shortCode("US", provider.userId) : t("common.missing")}
                  />
                  <AdminDetailPair
                    label={t("providers.providerType")}
                    value={
                      provider.providerType === "COMPANY"
                        ? t("providers.typeCompany")
                        : provider.providerType === "INDIVIDUAL"
                          ? t("providers.typeIndividual")
                          : t("common.missing")
                    }
                  />
                  <AdminDetailPair
                    label={t("users.time")}
                    value={formatAdminTimestamp(provider.joinedAt, locale)}
                  />
                  <AdminDetailPair
                    label={t("providers.profileStatus")}
                    value={<AdminStatusBadge status={provider.verificationStatus} />}
                  />
                  <AdminDetailPair
                    label={t("providers.kycStatus")}
                    value={
                      latestVerification?.verificationStatus ? (
                        <AdminStatusBadge status={latestVerification.verificationStatus} />
                      ) : (
                        t("common.missing")
                      )
                    }
                  />
                  <AdminDetailPair
                    label={t("providers.documentNumber")}
                    value={latestVerification?.documentType || t("common.missing")}
                  />
                  <AdminDetailPair
                    label={t("providers.serviceArea")}
                    value={provider.serviceArea || t("common.missing")}
                  />
                  <AdminDetailPair
                    label={t("providers.expertise")}
                    value={
                      [provider.headline, provider.bio].filter(Boolean).join(" — ") || t("common.missing")
                    }
                  />
                </div>
              </div>
              {missingKycForPendingProfile && (
                <p className={shared.notice}>{t("providers.missingKycNotice")}</p>
              )}
            </div>

            <div className={shared.stack}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{t("providers.documents")}</h3>
              <div className={shared.docBox}>
                {docLoading || docsQuery.isPending || verificationsQuery.isPending ? (
                  <span>{t("providers.loadingDoc")}</span>
                ) : docError ? (
                  <span className={shared.inlineError}>{docError}</span>
                ) : !activeDoc || !blobUrl ? (
                  <>
                    <ContactRound size={48} aria-hidden="true" />
                    <span>{t("providers.noDocuments")}</span>
                  </>
                ) : isPdf ? (
                  <a className={shared.inlineLink} href={blobUrl} target="_blank" rel="noreferrer">
                    <FileText size={18} aria-hidden="true" /> {activeDoc.originalName || "PDF"}
                  </a>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    className={shared.docImg}
                    src={blobUrl}
                    alt={activeDoc.originalName || t("providers.documents")}
                  />
                )}
              </div>

              {docs.length > 0 && (
                <div className={shared.choiceRow}>
                  {docs.map((doc, idx) => (
                    <Button
                      key={doc.id ?? doc.verificationDocumentId ?? idx}
                      variant={idx === safeIndex ? "dark" : "secondary"}
                      size="sm"
                      onClick={() => setDocIndex(idx)}
                    >
                      {idx === 0 ? t("providers.front") : idx === 1 ? t("providers.back") : doc.originalName || `#${idx + 1}`}
                    </Button>
                  ))}
                </div>
              )}
              {activeDoc?.originalName && (
                <small style={{ color: "var(--ink-soft)" }}>{activeDoc.originalName}</small>
              )}
            </div>
          </div>
        )}
      </AdminModal>

      <AdminModal
        open={Boolean(provider && confirmDecision)}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmDecision(null);
            setReason("");
            setActionError(null);
            setSliderOpen(false);
          }
        }}
        dismissible={!sliderOpen && !decideMutation.isPending}
        title={confirmDecision === "REJECT" ? t("common.reject") : t("common.approve")}
        actions={
          provider && confirmDecision ? (
            <>
              <Button
                variant="secondary"
                disabled={decideMutation.isPending}
                onClick={() => setConfirmDecision(null)}
              >
                {t("common.cancel")}
              </Button>
              <SlideConfirm
                tone={confirmDecision === "REJECT" ? "danger" : "positive"}
                buttonVariant="dark"
                triggerLabel={t("common.confirm")}
                sliderLabel={confirmDecision === "REJECT" ? t("common.slideDanger") : t("common.slideConfirm")}
                loading={decideMutation.isPending}
                onOpenChange={setSliderOpen}
                onConfirm={() => decideMutation.mutateAsync({ target: provider, decision: confirmDecision })}
              />
            </>
          ) : undefined
        }
      >
        {provider && confirmDecision && (
          <div className={shared.stack}>
            <div className={shared.summary}>
              <AdminStatusBadge status={provider.verificationStatus} />
              <h2>{titleName}</h2>
              <div className={shared.pairs}>
                <AdminDetailPair
                  label={t("providers.user")}
                  value={provider.userId ? shortCode("US", provider.userId) : t("common.missing")}
                />
                <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(provider.joinedAt, locale)} />
              </div>
            </div>

            <p style={{ margin: 0, fontSize: 13 }}>{t("providers.decisionNotice")}</p>

            <Textarea
              label={t("common.note")}
              rows={3}
              maxLength={500}
              value={reason}
              placeholder={t("common.otherReasonPlaceholder")}
              onChange={(event) => setReason(event.target.value)}
            />

            {actionError && <p className={shared.inlineError} role="alert">{actionError}</p>}
          </div>
        )}
      </AdminModal>
    </>
  );
}
