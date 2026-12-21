"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { ReadOnlyNotice } from "../components/ReadOnlyNotice";
import { SlideConfirm } from "../components/SlideConfirm";
import shared from "../components/AdminShared.module.css";

export type SupportCaseRow = {
  id: string;
  contact: string;
  description: string;
  status: string;
  assignedTeam?: string | null;
  resolutionNote?: string | null;
  escalatedAt?: string | null;
  version?: number;
  createdAt?: string | null;
};

type SupportEventRow = {
  id: string;
  action: string;
  visibility: "INTERNAL" | "OUTBOUND" | string;
  actorLabel?: string | null;
  message?: string | null;
  note?: string | null;
  createdAt?: string | null;
};

type ActionSpec = {
  action: "RECEIVE" | "REQUEST_INFO" | "RECORD_REPLY" | "ESCALATE" | "REJECT" | "RESOLVE";
  label: string;
  requiresNote: boolean;
  outbound: boolean;
  danger: boolean;
};

type Props = {
  item: SupportCaseRow | null;
  onClose: () => void;
};

export function SupportCaseModal({ item, onClose }: Props) {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { roles, sessionKey } = useAdmin();

  const hasOps = roles.includes("ADMIN");
  const hasSys = roles.includes("SUPER_ADMIN");

  const [pendingAction, setPendingAction] = useState<ActionSpec | null>(null);
  const [note, setNote] = useState("");
  const [sliderOpen, setSliderOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const eventsQuery = useQuery({
    queryKey: ["admin", sessionKey, "support-events", item?.id],
    enabled: Boolean(item),
    queryFn: async () => ((await adminApi.listSupportCaseEvents(item!.id))?.result ?? []) as SupportEventRow[],
  });

  const actionMutation = useMutation({
    mutationFn: ({ spec, target }: { spec: ActionSpec; target: SupportCaseRow }) => {
      if (spec.requiresNote && !note.trim()) {
        throw new Error(t("common.reasonRequired"));
      }
      return adminApi.actOnSupportCase(target.id, {
        action: spec.action,
        expectedVersion: target.version ?? 0,
        note: note.trim() || undefined,
      });
    },
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("common.saved") });
      setNote("");
      setActionError(null);
      setSliderOpen(false);
      setPendingAction(null);
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "support-cases"] });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "support-events", item?.id] });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "stats"] });
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "queue"] });
      onClose();
    },
    onError: (error) => setActionError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const events = eventsQuery.data ?? [];
  const status = (item?.status ?? "").toUpperCase();
  const escalated = Boolean(item?.escalatedAt || item?.assignedTeam === "SUPER_ADMIN");
  const closed = status === "RESOLVED" || status === "REJECTED";
  const canAct = Boolean(item && !closed && (escalated ? hasSys : hasOps));

  const availableActions: ActionSpec[] = [];
  if (canAct) {
    if (status === "OPEN") {
      availableActions.push({
        action: "RECEIVE",
        label: t("support.receive"),
        requiresNote: false,
        outbound: false,
        danger: false,
      });
    } else if (status === "AWAITING_USER") {
      availableActions.push({
        action: "RECORD_REPLY",
        label: t("support.recordReply"),
        requiresNote: true,
        outbound: false,
        danger: false,
      });
      if (!escalated && hasOps) {
        availableActions.push({
          action: "ESCALATE",
          label: t("support.escalate"),
          requiresNote: true,
          outbound: false,
          danger: true,
        });
      }
    } else if (status === "RECEIVED" || status === "ESCALATED") {
      availableActions.push({
        action: "REQUEST_INFO",
        label: t("support.requestInfo"),
        requiresNote: true,
        outbound: true,
        danger: false,
      });
      if (!escalated && hasOps) {
        availableActions.push({
          action: "ESCALATE",
          label: t("support.escalate"),
          requiresNote: true,
          outbound: false,
          danger: true,
        });
      }
      availableActions.push({
        action: "REJECT",
        label: t("support.reject"),
        requiresNote: true,
        outbound: true,
        danger: true,
      });
      availableActions.push({
        action: "RESOLVE",
        label: t("support.resolve"),
        requiresNote: true,
        outbound: true,
        danger: false,
      });
    }
  }

  const actionLabelForEvent = (raw: string): string => {
    const map: Record<string, string> = {
      RECEIVE: t("support.receive"),
      RECEIVED: t("support.receive"),
      REQUEST_INFO: t("support.requestInfo"),
      RECORD_REPLY: t("support.recordReply"),
      ESCALATE: t("support.escalate"),
      ESCALATED: t("support.escalate"),
      REJECT: t("support.reject"),
      REJECTED: t("support.reject"),
      RESOLVE: t("support.resolve"),
      RESOLVED: t("support.resolve"),
    };
    return map[raw.toUpperCase()] ?? raw;
  };

  const resetAll = () => {
    setPendingAction(null);
    setNote("");
    setActionError(null);
    setSliderOpen(false);
    onClose();
  };

  return (
    <>
      <AdminModal
        open={Boolean(item) && !pendingAction}
        onOpenChange={(open) => {
          if (!open) resetAll();
        }}
        wide
        title={
          item ? (
            <span className={shared.titleRow}>
              <span>{t("support.tabCases")} · {shortCode("SP", item.id)}</span>
              <CopyIdButton value={item.id} label={t("copyId")} copiedMessage={t("copiedId")} />
            </span>
          ) : ""
        }
        actions={
          item ? (
            !closed && !canAct ? (
              <div style={{ width: "100%" }}>
                <ReadOnlyNotice />
              </div>
            ) : availableActions.length > 0 ? (
              <>
                {availableActions.map((spec, index) => (
                  <Button
                    key={spec.action}
                    variant={index === availableActions.length - 1 ? "dark" : "secondary"}
                    onClick={() => {
                      setNote("");
                      setActionError(null);
                      setPendingAction(spec);
                    }}
                  >
                    {spec.label}
                  </Button>
                ))}
              </>
            ) : undefined
          ) : undefined
        }
      >
        {item && (
          <div className={shared.modalGrid}>
            <div className={shared.stack}>
              <div className={shared.summary}>
                <AdminStatusBadge status={item.status} />
                <h2>{shortCode("SP", item.id)}</h2>
                <div className={shared.pairs}>
                  <AdminDetailPair label={t("support.contact")} value={item.contact} />
                  <AdminDetailPair
                    label={t("support.assignedTeam")}
                    value={escalated ? "Super Admin" : "Admin"}
                  />
                  <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(item.createdAt, locale)} />
                  {item.resolutionNote && (
                    <AdminDetailPair label={t("common.note")} value={item.resolutionNote} />
                  )}
                </div>
              </div>

              <section className={shared.stack}>
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>{t("support.details")}</h3>
                <p className={shared.excerpt}>{item.description}</p>
              </section>
            </div>

            <div className={shared.stack}>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>{t("support.history")}</h3>
              <ol className={shared.timeline}>
                {events.map((event) => (
                  <li key={event.id}>
                    <strong>{actionLabelForEvent(event.action)}</strong>
                    <small>
                      {event.actorLabel || "—"} · {formatAdminTimestamp(event.createdAt, locale)}
                    </small>
                    {event.visibility === "OUTBOUND" && (
                      <small>{t("support.outbound")} · {item.contact}</small>
                    )}
                    {(event.message || event.note) && (
                      <p style={{ margin: "6px 0 0", fontSize: 13, whiteSpace: "pre-wrap" }}>
                        {event.message || event.note}
                      </p>
                    )}
                  </li>
                ))}
                <li>
                  <strong>{t("status.OPEN")}</strong>
                  <small>{item.contact} · {formatAdminTimestamp(item.createdAt, locale)}</small>
                </li>
              </ol>
            </div>
          </div>
        )}
      </AdminModal>

      <AdminModal
        open={Boolean(item && pendingAction)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingAction(null);
            setNote("");
            setActionError(null);
            setSliderOpen(false);
          }
        }}
        dismissible={!sliderOpen && !actionMutation.isPending}
        title={pendingAction?.label ?? ""}
        actions={
          item && pendingAction ? (
            <>
              <Button
                variant="secondary"
                disabled={actionMutation.isPending}
                onClick={() => {
                  setPendingAction(null);
                  setNote("");
                  setActionError(null);
                }}
              >
                {t("common.cancel")}
              </Button>
              <SlideConfirm
                tone={pendingAction.danger ? "danger" : "positive"}
                buttonVariant="dark"
                triggerLabel={t("common.confirm")}
                sliderLabel={pendingAction.danger ? t("common.slideDanger") : t("common.slideConfirm")}
                disabled={pendingAction.requiresNote && !note.trim()}
                loading={actionMutation.isPending}
                onOpenChange={setSliderOpen}
                onConfirm={() => actionMutation.mutateAsync({ spec: pendingAction, target: item })}
              />
            </>
          ) : undefined
        }
      >
        {item && pendingAction && (
          <div className={shared.stack}>
            <div className={shared.summary}>
              <AdminStatusBadge status={item.status} />
              <h2>{shortCode("SP", item.id)}</h2>
              <div className={shared.pairs}>
                <AdminDetailPair label={t("support.contact")} value={item.contact} />
                <AdminDetailPair label={t("users.time")} value={formatAdminTimestamp(item.createdAt, locale)} />
                {pendingAction.outbound && (
                  <AdminDetailPair label={t("support.audience")} value={item.contact} />
                )}
              </div>
            </div>

            {pendingAction.requiresNote && (
              <Textarea
                label={t("common.note")}
                required
                rows={3}
                maxLength={1000}
                value={note}
                placeholder={t("common.otherReasonPlaceholder")}
                onChange={(event) => {
                  setNote(event.target.value);
                  setActionError(null);
                }}
              />
            )}

            {actionError && <p className={shared.inlineError} role="alert">{actionError}</p>}
          </div>
        )}
      </AdminModal>
    </>
  );
}
