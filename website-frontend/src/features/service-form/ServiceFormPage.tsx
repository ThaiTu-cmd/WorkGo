"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { ArrowLeft, Check } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { LoadingState } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import RequireAuth from "@/components/layout/RequireAuth";
import PostingRequirements from "@/components/common/PostingRequirements";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { catalogErrorMessage, isNotProvider } from "@/marketplace/api/catalogApi";
import { NOT_PROVIDER_MESSAGE } from "@/marketplace/api/axiosClient";
import { invalidateServiceListCache } from "@/marketplace/hooks/useServiceList";
import { usePostingEligibility } from "@/marketplace/hooks/usePostingEligibility";
import { mayCreatePost, mayPublishService } from "@/marketplace/utils/postingEligibility";
import { decodeToken } from "@/marketplace/utils/jwt";
import { providerServiceKeys } from "@/features/provider-services/api";
import { type Errors, type ServerState, type ServiceForm, type Step, STEPS, emptyForm, emptyServer, firstInvalidStep, loadService, saveService, validateStep } from "./form";
import { DescriptionStep, OverviewStep, PricingStep } from "./Steps";
import { GalleryStep } from "./GalleryStep";
import { PublishStep } from "./PublishStep";
import styles from "./ServiceForm.module.css";

type Posting = ReturnType<typeof usePostingEligibility>;

/** /provider/services/new va /provider/services/[id]/edit: wizard 5 buoc kieu Fiverr. */
export default function ServiceFormPage({ serviceId }: { serviceId?: string }) {
  return (
    <RequireAuth>
      <Keyed serviceId={serviceId} />
    </RequireAuth>
  );
}

// Doi tai khoan thi dung lai form tu dau.
function Keyed({ serviceId }: { serviceId?: string }) {
  const { token } = useSession();
  const userId = (decodeToken(token) as { userId?: string } | null)?.userId ?? "guest";
  return serviceId ? <EditLoader key={`${userId}:${serviceId}`} serviceId={serviceId} /> : <CreateGate key={userId} />;
}

function EditLoader({ serviceId }: { serviceId: string }) {
  const q = useQuery({ queryKey: ["provider", "service-form", serviceId], queryFn: () => loadService(serviceId), staleTime: Infinity, gcTime: 0, meta: { silent: true } });
  const posting = usePostingEligibility(true);
  if (q.isPending) return <LoadingState />;
  if (q.isError) return <div className="wg-container"><ApiErrorState error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} /></div>;
  return <Wizard initialForm={q.data.form} initialServer={q.data.server} posting={posting} />;
}

function CreateGate() {
  const t = useTranslations("serviceForm");
  const locale = useLocale();
  const posting = usePostingEligibility(true);
  if (posting.status === "loading") return <LoadingState />;
  if (!posting.canCreate) {
    return (
      <div className={clsx("wg-container", styles.gate)}>
        <BackLink />
        <h1 className={styles.title}>{t("createTitle")}</h1>
        <p className={styles.lead}>{t("gateIntro")}</p>
        <Card className={styles.gateCard}>
          <PostingRequirements key={posting.data?.personal?.userId ?? "loading"} posting={posting} asProvider serviceSetup />
        </Card>
        <Button variant="secondary" asChild><Link href={localizedPagePath(locale, "my-services")}>{t("backToServices")}</Link></Button>
      </div>
    );
  }
  return <Wizard initialForm={emptyForm()} initialServer={emptyServer()} posting={posting} />;
}

function BackLink() {
  const t = useTranslations("serviceForm");
  const locale = useLocale();
  return (
    <Link href={localizedPagePath(locale, "my-services")} className={styles.back}>
      <ArrowLeft size={16} aria-hidden="true" />{t("backToServices")}
    </Link>
  );
}

function Wizard({ initialForm, initialServer, posting }: { initialForm: ServiceForm; initialServer: ServerState; posting: Posting }) {
  const t = useTranslations("serviceForm");
  const tv = useTranslations("serviceValidation");
  const te = useTranslations("serviceForm.errors");
  const locale = useLocale();
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const isEdit = !!initialServer.serviceId;
  const [form, setForm] = useState(initialForm);
  const [step, setStep] = useState<Step>("overview");
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState<"draft" | "publish" | null>(null);
  const [saveError, setSaveError] = useState("");
  const server = useRef<ServerState>(initialServer);
  const [status, setStatus] = useState(initialServer.status);
  const index = STEPS.indexOf(step);

  const change = <K extends keyof ServiceForm>(key: K, value: ServiceForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => (e[key as keyof Errors] ? { ...e, [key]: undefined } : e));
  };

  const check = (s: Step) => {
    const e = validateStep(s, form, tv, te);
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const goTo = (next: Step) => {
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Sua: nhay tu do. Tao moi: quay lai thoai mai, di toi chi khi cac buoc truoc hop le.
  const select = (next: Step) => {
    const target = STEPS.indexOf(next);
    if (target <= index || isEdit) return goTo(next);
    for (const s of STEPS.slice(0, target)) {
      if (!check(s)) return goTo(s);
    }
    goTo(next);
  };

  const save = async (publish: boolean) => {
    if (saving) return;
    const bad = publish ? firstInvalidStep(form, tv, te) : (check("overview") ? null : "overview");
    if (bad) {
      setErrors(validateStep(bad, form, tv, te));
      goTo(bad);
      toast.show({ tone: "danger", message: t("fixErrors") });
      return;
    }
    setSaving(publish ? "publish" : "draft");
    setSaveError("");
    try {
      const eligibility = await posting.reload();
      const allowed = isEdit ? eligibility?.personal?.profileComplete && eligibility?.provider : mayCreatePost(eligibility, true);
      if (!allowed || (publish && !mayPublishService(eligibility))) {
        setSaveError(t("notEligible"));
        goTo("publish");
        return;
      }
      const res = await saveService(form, server, { publish, packageName: t("packageName"), patchForm: setForm });
      setStatus(res.status);
      invalidateServiceListCache();
      qc.invalidateQueries({ queryKey: providerServiceKeys.mine });
      qc.invalidateQueries({ queryKey: ["catalog"] });
      if (isEdit && !publish) {
        toast.show({ tone: "success", message: t("saved") });
        return;
      }
      toast.show({ tone: "success", message: t(publish ? (form.executionType === "ONSITE" ? "publishedOnsite" : "published") : "draftSaved", { p0: form.title.trim() }) });
      router.push(localizedPagePath(locale, "my-services"));
    } catch (err) {
      const code = Number((err as { code?: number })?.code);
      if ([2901, 2902, 2903, 1058].includes(code)) posting.reload().catch(() => {});
      const reason = isNotProvider(err) ? NOT_PROVIDER_MESSAGE() : code === 1058 ? t("feeRestricted") : catalogErrorMessage(err);
      const message = server.current.serviceId && !isEdit ? t("partialSaved", { p0: reason }) : t("saveFailed", { p0: reason });
      setSaveError(message);
      toast.show({ tone: "danger", message });
    } finally {
      setSaving(null);
    }
  };

  const valid = STEPS.map((s) => s === "publish" || Object.keys(validateStep(s, form, tv, te)).length === 0);
  const canPublish = posting.canPublish;
  const isDraft = status !== "PUBLISHED" && status !== "PAUSED";

  return (
    <div className={styles.page}>
      <div className={styles.topBar}>
        <div className={clsx("wg-container", styles.topInner)}>
          <BackLink />
          <div className={styles.heading}>
            <h1 className={styles.title}>{isEdit ? t("editTitle") : t("createTitle")}</h1>
            {isEdit && <Badge tone={status === "PUBLISHED" ? "success" : status === "PAUSED" ? "warning" : "neutral"} size="sm" dot>{t(`status.${status}`)}</Badge>}
          </div>
        </div>
        <nav className={clsx("wg-container", styles.stepper)} aria-label={t("stepsLabel")}>
          <ol>
            {STEPS.map((s, i) => (
              <li key={s}>
                <button
                  type="button"
                  className={clsx(styles.stepBtn, i === index && styles.stepOn, i < index && valid[i] && styles.stepDone)}
                  aria-current={i === index ? "step" : undefined}
                  onClick={() => select(s)}
                >
                  <span className={styles.stepNum}>{i < index && valid[i] ? <Check size={13} strokeWidth={3} /> : i + 1}</span>
                  <span className={styles.stepName}>{t(`steps.${s}`)}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </div>

      <div className={clsx("wg-container", styles.body)}>
        <main className={styles.main}>
          {saveError && <p className={styles.saveError} role="alert">{saveError}</p>}
          {step === "overview" && <OverviewStep form={form} errors={errors} onChange={change} />}
          {step === "pricing" && <PricingStep form={form} errors={errors} onChange={change} />}
          {step === "description" && <DescriptionStep form={form} errors={errors} onChange={change} />}
          {step === "gallery" && <GalleryStep form={form} errors={errors} onChange={change} />}
          {step === "publish" && <PublishStep form={form} posting={posting} isEdit={isEdit} status={status} onEdit={(s) => goTo(s)} />}
        </main>
        <aside className={styles.tips} aria-label={t("tipsLabel")}>
          <h2>{t(`tips.${step}.title`)}</h2>
          <p>{t(`tips.${step}.text`)}</p>
        </aside>
      </div>

      <footer className={styles.footer}>
        <div className={clsx("wg-container", styles.footerInner)}>
          <Button variant="ghost" disabled={index === 0 || !!saving} onClick={() => goTo(STEPS[index - 1])}>{t("back")}</Button>
          <div className={styles.footerRight}>
            {(isDraft || isEdit) && (
              <Button variant="secondary" loading={saving === "draft"} disabled={!!saving} onClick={() => save(false)}>
                {isEdit ? t("saveChanges") : t("saveDraft")}
              </Button>
            )}
            {index < STEPS.length - 1 ? (
              <Button variant="dark" disabled={!!saving} onClick={() => select(STEPS[index + 1])}>{t("continue")}</Button>
            ) : isDraft ? (
              <Button loading={saving === "publish"} disabled={!!saving || !canPublish} onClick={() => save(true)}>{t("publishNow")}</Button>
            ) : null}
          </div>
        </div>
      </footer>
    </div>
  );
}
