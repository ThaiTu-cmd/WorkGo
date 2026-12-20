"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { CheckCircle2, ClipboardList, Clock } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Field";
import { SkeletonText } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { formatDateTime } from "@/lib/format";
import { orderApi, orderErrorMessage } from "@/marketplace/api/orderApi";
import { type InputChecklist, type Order, type OrderRole, parseJson, useAgreement, useInputs, useRefreshOrder } from "./api";
import styles from "./OrderFlow.module.css";

// Buoc "yeu cau dau vao" truoc khi bat dau lam (ca DIGITAL lan ONSITE):
// nguoi ban liet ke can gi -> khach xac nhan -> khach gui noi dung -> nguoi ban duyet -> don bat dau.

const EDITABLE = ["PENDING_PAYMENT", "CONFIRMED"];

export default function RequirementsCard({ order, role }: { order: Order; role: OrderRole }) {
  const t = useTranslations("orders.inputs");
  const agreement = useAgreement(order.orderId);
  const inputs = useInputs(order.orderId);

  if (inputs.isPending || agreement.isPending) {
    return <Card padding="lg" className={styles.card}><SkeletonText lines={3} /></Card>;
  }
  if (inputs.isError) {
    return (
      <Card padding="lg" className={styles.card}>
        <p className={styles.error} role="alert">{orderErrorMessage(inputs.error)}</p>
        <Button variant="secondary" size="sm" onClick={() => inputs.refetch()}>{t("retry")}</Button>
      </Card>
    );
  }
  return <RequirementsBody order={order} role={role} row={inputs.data ?? null} agreementVersion={agreement.data?.versionNo} />;
}

function RequirementsBody({ order, role, row, agreementVersion }: { order: Order; role: OrderRole; row: InputChecklist | null; agreementVersion?: number }) {
  const t = useTranslations("orders.inputs");
  const locale = useLocale();
  const toast = useToast();
  const refresh = useRefreshOrder(order.orderId);
  const editable = EDITABLE.includes(order.orderStatus);
  const list = parseJson<string[]>(row?.requirements, []);
  const answers = parseJson<Record<string, string>>(row?.submittedValues, {});
  const version = row ? { checklistVersion: row.checklistVersion, expectedVersion: row.version } : null;

  const [draft, setDraft] = useState("");
  const [none, setNone] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [missing, setMissing] = useState("");
  const [asking, setAsking] = useState(false);

  const run = useMutation({
    meta: { silent: true },
    mutationFn: ({ call }: { call: () => Promise<unknown>; done: string }) => call(),
    onSuccess: async (_r, v) => {
      toast.show({ tone: "success", message: t(v.done) });
      setAsking(false);
      await refresh();
    },
    onError: async () => { await refresh(); },
  });
  const busy = run.isPending;

  // Trang thai hien tai -> tieu de + nhan
  const state = !row ? "none" : row.acceptedAt ? "accepted" : !row.clientConfirmedAt ? "proposed" : row.responseDueAt ? "submitted" : "answering";

  const header = (
    <div className={styles.cardHead}>
      <h2 className={styles.cardTitle}><ClipboardList size={18} aria-hidden="true" />{t("title")}</h2>
      {state === "accepted" ? <Badge tone="success" size="sm" icon={<CheckCircle2 size={12} />}>{t("stateAccepted")}</Badge>
        : <Badge tone={state === "none" ? "neutral" : "warning"} size="sm" icon={<Clock size={12} />}>{t(`state_${state}`)}</Badge>}
    </div>
  );

  const requirementList = list.length > 0 ? (
    <ol className={styles.reqList}>
      {list.map((q) => (
        <li key={q}>
          <span className={styles.reqQ}>{q}</span>
          {answers[q] && <span className={styles.reqA}>{answers[q]}</span>}
        </li>
      ))}
    </ol>
  ) : row ? <p className={styles.muted}>{t("noneNeeded")}</p> : null;

  return (
    <Card padding="lg" as="section" className={styles.card} aria-label={t("title")}>
      {header}
      {run.isError && <p className={styles.error} role="alert">{orderErrorMessage(run.error)}</p>}

      {state === "none" && (role === "PROVIDER" && editable && agreementVersion ? (
        <div className={styles.form}>
          <p className={styles.muted}>{t("proposeHelp")}</p>
          <Textarea
            label={t("proposeLabel")}
            rows={4}
            value={draft}
            disabled={none || busy}
            placeholder={[1, 2, 3].map((n) => t(`proposeExample${n}`)).join("\n")}
            onChange={(e) => setDraft(e.target.value)}
          />
          <label className={styles.check}>
            <input type="checkbox" checked={none} disabled={busy} onChange={(e) => setNone(e.target.checked)} />
            {t("nothingNeeded")}
          </label>
          <div className={styles.formActions}>
            <Button
              loading={busy}
              disabled={!none && !draft.trim()}
              onClick={() => run.mutate({
                done: "proposed",
                call: () => orderApi.proposeInputs(order.orderId, {
                  agreementVersion,
                  requirements: none ? [] : draft.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 50),
                }),
              })}
            >
              {t("propose")}
            </Button>
          </div>
        </div>
      ) : (
        <p className={styles.muted}>{t(role === "CLIENT" ? "waitSeller" : "notEditable")}</p>
      ))}

      {state === "proposed" && (
        <>
          {requirementList}
          {role === "CLIENT" && editable ? (
            <div className={styles.formActions}>
              <p className={styles.muted}>{t("confirmHelp")}</p>
              <Button loading={busy} onClick={() => run.mutate({ done: "confirmed", call: () => orderApi.confirmInputs(order.orderId, version) })}>
                {t("confirm")}
              </Button>
            </div>
          ) : <p className={styles.muted}>{t("waitBuyerConfirm")}</p>}
        </>
      )}

      {state === "answering" && (
        role === "CLIENT" && editable ? (
          <div className={styles.form}>
            {row?.missingReason && <p className={styles.warn} role="status">{t("missingFromSeller", { p0: row.missingReason })}</p>}
            {list.map((q) => (
              <Textarea
                key={q}
                label={q}
                rows={3}
                maxLength={4000}
                value={values[q] ?? answers[q] ?? ""}
                disabled={busy}
                onChange={(e) => setValues((v) => ({ ...v, [q]: e.target.value }))}
              />
            ))}
            <div className={styles.formActions}>
              <Button
                loading={busy}
                disabled={list.some((q) => !(values[q] ?? answers[q] ?? "").trim())}
                onClick={() => run.mutate({
                  done: "submitted",
                  call: () => orderApi.submitInputs(order.orderId, {
                    ...version,
                    values: Object.fromEntries(list.map((q) => [q, (values[q] ?? answers[q] ?? "").trim()])),
                  }),
                })}
              >
                {t("submit")}
              </Button>
            </div>
          </div>
        ) : (
          <>
            {requirementList}
            <p className={styles.muted}>{row?.missingReason ? t("waitBuyerMore") : t("waitBuyerAnswers")}</p>
          </>
        )
      )}

      {state === "submitted" && (
        <>
          {requirementList}
          {role === "PROVIDER" && editable ? (
            asking ? (
              <div className={styles.form}>
                <Textarea label={t("missingLabel")} rows={3} value={missing} disabled={busy} onChange={(e) => setMissing(e.target.value)} />
                <div className={styles.formActions}>
                  <Button variant="secondary" disabled={busy} onClick={() => setAsking(false)}>{t("back")}</Button>
                  <Button
                    loading={busy}
                    disabled={!missing.trim()}
                    onClick={() => run.mutate({ done: "askedMore", call: () => orderApi.reviewInputs(order.orderId, { ...version, sufficient: false, missingReason: missing.trim() }) })}
                  >
                    {t("sendMissing")}
                  </Button>
                </div>
              </div>
            ) : (
              <div className={styles.formActions}>
                <p className={styles.muted}>{t("reviewHelp", { p0: formatDateTime(row?.responseDueAt, locale) })}</p>
                <Button variant="secondary" disabled={busy} onClick={() => setAsking(true)}>{t("askMore")}</Button>
                <Button loading={busy} onClick={() => run.mutate({ done: "accepted", call: () => orderApi.reviewInputs(order.orderId, { ...version, sufficient: true }) })}>
                  {t("accept")}
                </Button>
              </div>
            )
          ) : <p className={styles.muted}>{t("waitSellerReview", { p0: formatDateTime(row?.responseDueAt, locale) })}</p>}
        </>
      )}

      {state === "accepted" && requirementList}
    </Card>
  );
}
