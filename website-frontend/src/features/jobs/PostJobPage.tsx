"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { CheckCircle2, Circle, FileText, Paperclip, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import RequireAuth from "@/components/layout/RequireAuth";
import { classifyApiError } from "@/lib/api/errors";
import { formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { jobApi } from "@/marketplace/api/jobApi";
import { decodeToken } from "@/marketplace/utils/jwt";
import { useRootCategories } from "@/features/catalog/queries";
import { useQueryClient } from "@tanstack/react-query";
import { BUDGET_MAX, BUDGET_MIN, cleanText, DESC_MIN, jobKeys, parseMoney, TITLE_MAX, TITLE_MIN } from "./api";
import styles from "./PostJobPage.module.css";

const MAX_FILES = 10;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_TOTAL_BYTES = 100 * 1024 * 1024;
const ALLOWED_EXT = [".png", ".jpg", ".jpeg", ".webp", ".pdf", ".zip"];
const allowedFile = (f: File) => ALLOWED_EXT.some((ext) => f.name.toLowerCase().endsWith(ext));

type JobBody = { title: string; description: string; categoryId: string; budgetMin: number; budgetMax: number; currency: "VND"; executionType: "DIGITAL"; deadlineAt?: string };
// Lenh tao viec dang cho thu lai: cung khoa (Idempotency-Key) thi server khong tao trung viec.
type Command = { key: string; body: string; draftId?: string; uploaded: string[] };
type Result = { jobId?: string; clientId?: string; status?: string };

const fileSig = (f: File) => `${f.name}:${f.size}:${f.lastModified}`;
const receiptOf = (res: unknown) => (res as { result?: Result } | undefined)?.result;

/** /jobs/new: dang viec moi (hoac luu nhap). Thu lai khi loi mang khong tao trung viec. */
export default function PostJobPage() {
  return (
    <RequireAuth>
      <PostJobForm />
    </RequireAuth>
  );
}

function PostJobForm() {
  const t = useTranslations("jobs");
  const locale = useLocale();
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const session = useSession();
  const userId = decodeToken(session.token)?.userId as string | undefined;
  const categories = useRootCategories();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [minRaw, setMinRaw] = useState("");
  const [maxRaw, setMaxRaw] = useState("");
  const [deadline, setDeadline] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Partial<Record<"title" | "description" | "category" | "budget" | "deadline" | "files" | "form", string>>>({});
  const [busy, setBusy] = useState<"publish" | "draft" | null>(null);
  const command = useRef<Command | null>(null);
  const flight = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const [tomorrow] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toLocaleDateString("en-CA"); // yyyy-mm-dd theo gio may
  });
  const cleanTitle = cleanText(title);
  const cleanDesc = cleanText(description);
  const min = parseMoney(minRaw);
  const max = maxRaw ? parseMoney(maxRaw) : min;

  const check = {
    title: cleanTitle.length >= TITLE_MIN && cleanTitle.length <= TITLE_MAX,
    description: cleanDesc.length >= DESC_MIN,
    category: !!categoryId,
    budget: min >= BUDGET_MIN && min <= BUDGET_MAX && max >= min && max <= BUDGET_MAX,
    deadline: !deadline || deadline >= tomorrow,
  };

  const validate = () => {
    const next: typeof errors = {};
    if (!check.title) next.title = t("errTitle", { p0: TITLE_MIN, p1: TITLE_MAX });
    if (!check.description) next.description = t("errDescription", { p0: DESC_MIN });
    if (!check.category) next.category = t("errCategory");
    if (!check.budget) next.budget = t("errBudget", { p0: formatVnd(BUDGET_MIN, locale), p1: formatVnd(BUDGET_MAX, locale) });
    if (!check.deadline) next.deadline = t("errDeadline");
    if (files.length > MAX_FILES || files.some((f) => f.size > MAX_FILE_BYTES) || files.reduce((n, f) => n + f.size, 0) > MAX_TOTAL_BYTES) next.files = t("errFiles", { p0: MAX_FILES, p1: 20, p2: 100 });
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    // Copy ra mang truoc khi xoa input: FileList la danh sach "song", xoa value la mat het.
    const picked = Array.from(list);
    const known = new Set(files.map(fileSig));
    const ok = picked.filter(allowedFile);
    setFiles((prev) => [...prev, ...ok.filter((f) => !known.has(fileSig(f)))]);
    setErrors((e) => ({ ...e, files: ok.length < picked.length ? t("errFileType") : undefined }));
    if (fileInput.current) fileInput.current.value = "";
  };

  const submit = async (mode: "publish" | "draft") => {
    if (flight.current || !validate()) return;
    const body: JobBody = {
      title: cleanTitle,
      description: cleanDesc,
      categoryId,
      budgetMin: min,
      budgetMax: max,
      currency: "VND",
      executionType: "DIGITAL",
      deadlineAt: deadline ? new Date(`${deadline}T23:59:00`).toISOString() : undefined,
    };
    const identity = JSON.stringify(body);

    // Da co ban nhap tren server cho lan thu truoc: khong cho doi noi dung de tranh tao viec thu hai.
    if (command.current?.draftId && command.current.body !== identity) {
      setErrors({ form: t("errChangedAfterDraft") });
      return;
    }
    if (!command.current || command.current.body !== identity) command.current = { key: crypto.randomUUID(), body: identity, uploaded: [] };
    const cmd = command.current;

    flight.current = true;
    setBusy(mode);
    setErrors({});
    try {
      let receipt: Result | undefined;
      try {
        receipt = receiptOf(await jobApi.getCreationReceipt(cmd.key));
      } catch (err) {
        if (classifyApiError(err).status !== 404) throw err;
      }

      let job: Result | undefined = receipt;
      if (mode === "draft" || files.length > 0) {
        job = receipt ?? receiptOf(await jobApi.createDraft(body, cmd.key));
        if (!job?.jobId || job.clientId !== userId || !["PAUSED", "OPEN"].includes(job.status ?? "")) throw new Error(t("errReceipt"));
        cmd.draftId = job.jobId;
        if (job.status !== "OPEN") {
          for (const file of files) {
            if (cmd.uploaded.includes(fileSig(file))) continue;
            await jobApi.uploadAttachment(job.jobId, file);
            cmd.uploaded.push(fileSig(file));
          }
          if (mode === "publish") {
            job = receiptOf(await jobApi.updateJob(job.jobId, { status: "OPEN" }));
            if (job?.status !== "OPEN") throw new Error(t("errReceipt"));
          }
        }
      } else {
        job = receipt?.status === "PAUSED" && receipt.jobId
          ? receiptOf(await jobApi.updateJob(receipt.jobId, { status: "OPEN" }))
          : receipt ?? receiptOf(await jobApi.createJob(body, cmd.key));
        if (!job?.jobId || job.status !== "OPEN" || job.clientId !== userId) throw new Error(t("errReceipt"));
      }

      command.current = null;
      qc.invalidateQueries({ queryKey: jobKeys.all });
      toast.show({ tone: "success", message: t(mode === "draft" ? "draftSavedToast" : "postedToast") });
      router.push(mode === "draft" ? `${localizedPagePath(locale, "job-list")}?view=mine` : localizedPagePath(locale, "job-detail", { jobId: job.jobId! }));
    } catch (err) {
      const info = classifyApiError(err);
      const base = info.kind === "network" || info.kind === "server" ? t("errNetwork") : info.serverMessage || (err as Error)?.message || t("errGeneric");
      setErrors({ form: cmd.draftId ? `${base} ${t("draftKept")}` : base });
      flight.current = false;
      setBusy(null);
      return;
    }
    flight.current = false;
    setBusy(null);
  };

  const checklist: { ok: boolean; label: string }[] = [
    { ok: check.title, label: t("checkTitle", { p0: cleanTitle.length, p1: TITLE_MAX }) },
    { ok: check.description, label: t("checkDescription", { p0: cleanDesc.length, p1: DESC_MIN }) },
    { ok: check.category, label: t("checkCategory") },
    { ok: check.budget, label: t("checkBudget") },
  ];

  return (
    <div className={clsx("wg-container", styles.page)}>
      <header className={styles.head}>
        <h1 className={styles.title}>{t("postTitle")}</h1>
        <p className={styles.subtitle}>{t("postSubtitle")}</p>
      </header>

      <form className={styles.layout} noValidate onSubmit={(e) => { e.preventDefault(); void submit("publish"); }}>
        <div className={styles.main}>
          <Card as="section">
            <CardHeader title={t("sectionWhat")} description={t("sectionWhatText")} />
            <div className={styles.fields}>
              <Input
                label={t("fieldTitle")}
                placeholder={t("titlePlaceholder")}
                size="lg"
                required
                autoFocus
                value={title}
                onChange={(e) => { setTitle(e.target.value); setErrors((x) => ({ ...x, title: undefined })); }}
                hint={`${cleanTitle.length}/${TITLE_MAX}`}
                error={errors.title}
                disabled={!!busy}
              />
              <Textarea
                label={t("fieldDescription")}
                placeholder={t("descriptionPlaceholder")}
                rows={7}
                required
                value={description}
                onChange={(e) => { setDescription(e.target.value); setErrors((x) => ({ ...x, description: undefined })); }}
                error={errors.description}
                disabled={!!busy}
              />
              <Select
                label={t("fieldCategory")}
                placeholder={categories.isPending ? t("loadingCategories") : t("chooseCategory")}
                required
                options={(categories.data ?? []).map((c) => ({ value: c.categoryId, label: c.name }))}
                value={categoryId}
                onChange={(e) => { setCategoryId(e.target.value); setErrors((x) => ({ ...x, category: undefined })); }}
                error={errors.category}
                disabled={!!busy}
              />
              <p className={styles.note}>{t("digitalOnly")}</p>
            </div>
          </Card>

          <Card as="section">
            <CardHeader title={t("sectionBudget")} description={t("sectionBudgetText")} />
            <div className={styles.fields}>
              <div className={styles.row}>
                <Input label={t("budgetFrom")} inputMode="numeric" placeholder="2000000" rightSlot="₫" required value={minRaw} onChange={(e) => { setMinRaw(e.target.value); setErrors((x) => ({ ...x, budget: undefined })); }} disabled={!!busy} />
                <Input label={t("budgetTo")} inputMode="numeric" placeholder={t("optional")} rightSlot="₫" value={maxRaw} onChange={(e) => { setMaxRaw(e.target.value); setErrors((x) => ({ ...x, budget: undefined })); }} disabled={!!busy} />
              </div>
              {errors.budget && <p className={styles.error} role="alert">{errors.budget}</p>}
              <Input label={t("fieldDeadline")} hint={t("deadlineHint")} type="date" min={tomorrow} value={deadline} onChange={(e) => { setDeadline(e.target.value); setErrors((x) => ({ ...x, deadline: undefined })); }} error={errors.deadline} disabled={!!busy} />
            </div>
          </Card>

          <Card as="section">
            <CardHeader title={t("sectionFiles")} description={t("sectionFilesText", { p0: MAX_FILES, p1: "PNG, JPG, WebP, PDF, ZIP" })} />
            <div className={styles.fields}>
              <input ref={fileInput} id="job-files" type="file" multiple hidden accept={ALLOWED_EXT.join(",")} onChange={(e) => addFiles(e.target.files)} />
              <Button type="button" variant="secondary" leftIcon={<Paperclip size={16} />} disabled={!!busy || files.length >= MAX_FILES} onClick={() => fileInput.current?.click()} className={styles.pick}>
                {t("addFiles")}
              </Button>
              {files.length > 0 && (
                <ul className={styles.files}>
                  {files.map((f) => (
                    <li key={fileSig(f)} className={styles.file}>
                      <span className={styles.fileName}><FileText size={16} aria-hidden="true" />{f.name}</span>
                      <span className={styles.fileSize}>{(f.size / 1024 / 1024).toFixed(1)} MB</span>
                      <button type="button" className={styles.remove} aria-label={t("removeFile", { p0: f.name })} disabled={!!busy} onClick={() => setFiles((prev) => prev.filter((x) => x !== f))}>
                        <X size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {errors.files && <p className={styles.error} role="alert">{errors.files}</p>}
            </div>
          </Card>

          {errors.form && <p className={styles.formError} role="alert">{errors.form}</p>}

          <div className={styles.actions}>
            <Button type="button" variant="secondary" size="lg" disabled={!!busy} loading={busy === "draft"} onClick={() => submit("draft")}>{t("saveDraft")}</Button>
            <Button type="submit" size="lg" disabled={!!busy} loading={busy === "publish"}>{t("publish")}</Button>
          </div>
        </div>

        <aside className={styles.aside} aria-label={t("checklist")}>
          <Card>
            <h2 className={styles.asideTitle}>{t("checklist")}</h2>
            <ul className={styles.checks}>
              {checklist.map((c) => (
                <li key={c.label} className={clsx(styles.check, c.ok && styles.checkOk)}>
                  {c.ok ? <CheckCircle2 size={18} aria-hidden="true" /> : <Circle size={18} aria-hidden="true" />}
                  <span>{c.label}</span>
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </form>
    </div>
  );
}
