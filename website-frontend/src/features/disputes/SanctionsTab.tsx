"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { CheckCircle2, Download, Paperclip, Scale, ShieldX, Upload } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { SkeletonText } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDateTime } from "@/lib/format";
import axiosClient, { getAccessToken } from "@/marketplace/api/axiosClient";
import { attachmentRoutes, privateDownloadUrl } from "@/marketplace/api/privateAttachments";
import { trustApi } from "@/marketplace/api/trustApi";
import { unwrap, useNow } from "@/features/orders/api";
import { APPEAL_WINDOW_MS, type Appeal, type Sanction, disputeKeys, useAppeals, useSanctions } from "./api";
import styles from "./Disputes.module.css";

const APPEAL_TONE: Record<string, BadgeTone> = { PENDING: "warning", ACCEPTED: "success", REJECTED: "neutral" };
const EXPLAIN_MIN = 20;
const EXPLAIN_MAX = 2000;
const FILE_MAX = 10 * 1024 * 1024;
const FILES_MAX = 10;

export default function SanctionsTab({ providerId }: { providerId: string }) {
  const t = useTranslations("disputes.sanctions");
  const sanctions = useSanctions(providerId);
  const appeals = useAppeals(true);
  const now = useNow();
  const [appealing, setAppealing] = useState<Sanction | null>(null);
  const list = sanctions.data ?? [];
  const isActive = (s: Sanction) => !s.revokedAt && (!s.expiresAt || !now || Date.parse(s.expiresAt) > now);
  const active = list.filter(isActive);
  const appealFor = (id: string) => appeals.data?.find((a) => a.sanctionId === id);

  return (
    <div className={styles.stack}>
      <Card padding="lg" as="section" className={clsx(styles.section, active.length > 0 ? styles.alert : styles.ok)} aria-labelledby="standing-title">
        {sanctions.isPending ? (
          <SkeletonText lines={2} />
        ) : sanctions.isError ? (
          <ApiErrorState error={sanctions.error} onRetry={() => sanctions.refetch()} retrying={sanctions.isFetching} size="inline" />
        ) : (
          <div className={styles.standing}>
            {active.length > 0 ? <ShieldX size={28} aria-hidden="true" className={styles.neg} /> : <CheckCircle2 size={28} aria-hidden="true" className={styles.pos} />}
            <div>
              <h2 id="standing-title" className={styles.sectionTitle}>{t(active.length > 0 ? "restricted" : "good")}</h2>
              <p className={styles.muted}>{t(active.length > 0 ? "restrictedHelp" : "goodHelp")}</p>
            </div>
          </div>
        )}
      </Card>

      {list.length > 0 && (
        <Card padding="lg" as="section" className={styles.section} aria-labelledby="sanction-list-title">
          <h2 id="sanction-list-title" className={styles.sectionTitle}><ShieldX size={20} aria-hidden="true" />{t("listTitle")}</h2>
          <ul className={styles.list}>
            {list.map((s) => (
              <SanctionRow
                key={s.id}
                sanction={s}
                active={isActive(s)}
                appeal={appealFor(s.id)}
                canAppeal={isActive(s) && !appealFor(s.id) && !!now && now - Date.parse(s.effectiveAt) <= APPEAL_WINDOW_MS}
                onAppeal={() => setAppealing(s)}
              />
            ))}
          </ul>
        </Card>
      )}

      <Card padding="lg" as="section" className={styles.section} aria-labelledby="appeals-title">
        <h2 id="appeals-title" className={styles.sectionTitle}><Scale size={20} aria-hidden="true" />{t("appealsTitle")}</h2>
        <p className={styles.muted}>{t("appealsHelp")}</p>
        {appeals.isPending ? (
          <SkeletonText lines={2} />
        ) : appeals.isError ? (
          <ApiErrorState error={appeals.error} onRetry={() => appeals.refetch()} retrying={appeals.isFetching} size="inline" />
        ) : appeals.data.length === 0 ? (
          <p className={styles.muted}>{t("appealsEmpty")}</p>
        ) : (
          <ul className={styles.list}>{appeals.data.map((a) => <AppealRow key={a.id} appeal={a} />)}</ul>
        )}
      </Card>

      {appealing && <AppealDialog sanction={appealing} onClose={() => setAppealing(null)} />}
    </div>
  );
}

function SanctionRow({ sanction: s, active, appeal, canAppeal, onAppeal }: { sanction: Sanction; active: boolean; appeal?: Appeal; canAppeal: boolean; onAppeal: () => void }) {
  const t = useTranslations("disputes.sanctions");
  const locale = useLocale();
  return (
    <li className={clsx(styles.item, styles.reportItem)}>
      <div className={styles.rowMain}>
        <strong className={styles.rowTitle}>{t.has(`scopes.${s.scope}`) ? t(`scopes.${s.scope}`) : s.scope}</strong>
        <span className={styles.muted}>
          {t("from", { p0: formatDateTime(s.effectiveAt, locale) })}
          {" · "}
          {s.revokedAt ? t("revokedOn", { p0: formatDateTime(s.revokedAt, locale) }) : s.expiresAt ? t("until", { p0: formatDateTime(s.expiresAt, locale) }) : t("noEnd")}
        </span>
        <p className={styles.text}>{s.reason}</p>
        {s.reference && <span className={styles.muted}>{t("reference", { p0: s.reference })}</span>}
        {s.revocationReason && <p className={styles.note}>{t("revokeReason", { p0: s.revocationReason })}</p>}
        {appeal && <span className={styles.muted}>{t("appealed", { p0: t(`appealStatus.${appeal.status}`) })}</span>}
        {active && !appeal && !canAppeal && <span className={styles.muted}>{t("windowClosed")}</span>}
      </div>
      <div className={styles.rowSide}>
        <Badge tone={active ? "danger" : "neutral"} size="sm">{t(active ? "active" : "ended")}</Badge>
        {canAppeal && <Button size="sm" variant="secondary" leftIcon={<Scale size={14} />} onClick={onAppeal}>{t("appeal")}</Button>}
      </div>
    </li>
  );
}

function AppealRow({ appeal: a }: { appeal: Appeal }) {
  const t = useTranslations("disputes.sanctions");
  const locale = useLocale();
  return (
    <li className={clsx(styles.item, styles.reportItem)}>
      <div className={styles.rowMain}>
        <span className={styles.muted}>{t("submittedOn", { p0: formatDateTime(a.submittedAt, locale) })}</span>
        <p className={styles.text}>{a.explanation}</p>
        {a.decisionReason && <p className={styles.note}>{t("decision", { p0: a.decisionReason })}</p>}
      </div>
      <Badge tone={APPEAL_TONE[a.status] ?? "neutral"} size="sm">{t(`appealStatus.${a.status}`)}</Badge>
    </li>
  );
}

type AppealFile = { id: string; originalName?: string; sizeBytes?: number };

/** File dinh kem cho khang nghi (identity-service, toi da 10 file, 10 MB, anh/PDF). */
function AppealFiles({ sanctionId }: { sanctionId: string }) {
  const t = useTranslations("disputes.sanctions");
  const toast = useToast();
  const routes = attachmentRoutes("sanction", sanctionId);
  const input = useRef<HTMLInputElement>(null);
  const files = useQuery({
    queryKey: ["identity", "appeal-files", sanctionId],
    queryFn: async () => unwrap<AppealFile[]>(await axiosClient.get(routes.list)) ?? [],
    meta: { silent: true },
  });
  const upload = useMutation({
    meta: { silent: true },
    mutationFn: async (picked: File[]) => {
      for (const f of picked) {
        const body = new FormData();
        body.append("file", f);
        await axiosClient.post(routes.upload, body);
      }
    },
    onSettled: () => files.refetch(),
    onError: () => toast.show({ tone: "danger", message: t("fileFailed") }),
  });
  const download = useMutation({
    meta: { silent: true },
    mutationFn: async (f: AppealFile) => {
      const r = await axiosClient.get(routes.download(f.id));
      const path = privateDownloadUrl(unwrap<{ url: string }>(r)?.url, routes.content(f.id), window.location.origin);
      const res = await fetch(path, { headers: { Authorization: `Bearer ${getAccessToken()}` }, redirect: "error" });
      if (!res.ok) throw new Error(String(res.status));
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = (f.originalName || "attachment").replace(/[\\/]/g, "_");
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    onError: () => toast.show({ tone: "danger", message: t("fileFailed") }),
  });
  const count = files.data?.length ?? 0;

  return (
    <div className={styles.fieldset}>
      <span className={styles.label}>{t("files")}</span>
      <span className={styles.muted}>{t("filesHint", { p0: FILES_MAX })}</span>
      {files.data && files.data.length > 0 && (
        <ul className={styles.files}>
          {files.data.map((f) => (
            <li key={f.id} className={styles.file}>
              <Paperclip size={14} aria-hidden="true" />
              <span className={styles.fileName}>{f.originalName}</span>
              <Button size="sm" variant="ghost" leftIcon={<Download size={14} />} disabled={download.isPending} onClick={() => download.mutate(f)} aria-label={t("download", { p0: f.originalName ?? "" })}>
                {t("downloadShort")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div>
        <Button size="sm" variant="secondary" leftIcon={<Upload size={14} />} loading={upload.isPending} disabled={!files.isSuccess || count >= FILES_MAX} onClick={() => input.current?.click()}>
          {t("addFiles")}
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className={styles.hiddenInput}
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (picked.some((f) => f.size > FILE_MAX)) { toast.show({ tone: "danger", message: t("fileTooBig") }); return; }
            if (picked.length + count > FILES_MAX) { toast.show({ tone: "danger", message: t("tooMany", { p0: FILES_MAX }) }); return; }
            if (picked.length) upload.mutate(picked);
          }}
        />
      </div>
      {files.isError && <p className={styles.error} role="alert">{t("fileFailed")}</p>}
    </div>
  );
}

function AppealDialog({ sanction, onClose }: { sanction: Sanction; onClose: () => void }) {
  const t = useTranslations("disputes.sanctions");
  const toast = useToast();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [touched, setTouched] = useState(false);
  const ok = text.trim().length >= EXPLAIN_MIN;
  const send = useMutation({
    meta: { silent: true },
    mutationFn: () => trustApi.submitAppeal({ sanctionId: sanction.id, reason: "", explanation: text.trim() }),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("appealSent") });
      await qc.invalidateQueries({ queryKey: disputeKeys.appeals });
      onClose();
    },
  });
  return (
    <Modal
      open
      size="lg"
      onOpenChange={(v) => !v && !send.isPending && onClose()}
      dismissible={!send.isPending}
      title={t("appealTitle")}
      description={t("appealHelp")}
      footer={
        <>
          <Button variant="secondary" disabled={send.isPending} onClick={onClose}>{t("cancel")}</Button>
          <Button loading={send.isPending} onClick={() => { setTouched(true); if (ok) send.mutate(); }}>{t("submitAppeal")}</Button>
        </>
      }
    >
      <div className={styles.form}>
        <div className={styles.quote}>{sanction.reason}</div>
        <Textarea
          label={t("explain")}
          rows={6}
          maxLength={EXPLAIN_MAX}
          value={text}
          placeholder={t("explainPlaceholder")}
          onChange={(e) => setText(e.target.value)}
          hint={t("explainCount", { p0: text.trim().length, p1: EXPLAIN_MAX })}
          error={touched && !ok ? t("explainShort", { p0: EXPLAIN_MIN }) : undefined}
        />
        <AppealFiles sanctionId={sanction.id} />
        {send.isError && <p className={styles.error} role="alert">{t("appealFailed")}</p>}
      </div>
    </Modal>
  );
}
