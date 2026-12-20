"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { BadgeCheck, Building2, CheckCircle2, Circle, Clock, ImagePlus, User, X } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import RequireAuth from "@/components/layout/RequireAuth";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDateTime } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import {
  ID_NUMBER,
  IMAGE_MAX_BYTES,
  useCreateProfile,
  useMyProfile,
  useMyVerifications,
  useSubmitVerification,
  useWithdrawVerification,
  type DocumentType,
  type MyProfile,
  type ProfileStatus,
  type ProviderType,
  type Verification,
} from "./api";
import styles from "./OnboardingPage.module.css";

const NAME_MIN = 5;
const NAME_MAX = 100;
const BIO_MIN = 20;
const BIO_MAX = 1000;

const clean = (s: string) => s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

const STATUS_TONE: Record<ProfileStatus, BadgeTone> = { PENDING: "warning", VERIFIED: "success", REJECTED: "danger", SUSPENDED: "danger" };

type KycDraft = { documentType: DocumentType; idNumber: string; front: File | null; back: File | null };
const emptyKyc = (): KycDraft => ({ documentType: "CCCD", idNumber: "", front: null, back: null });

/** /provider/onboarding: dang ky tro thanh nguoi ban + theo doi trang thai duyet. */
export default function OnboardingPage() {
  return (
    <RequireAuth>
      <OnboardingView />
    </RequireAuth>
  );
}

function OnboardingView() {
  const t = useTranslations("onboarding");
  const session = useSession();
  const profile = useMyProfile(session.ready);

  return (
    <div className={clsx("wg-container", styles.page)}>
      <header className={styles.head}>
        <h1 className={styles.title}>{t("title")}</h1>
        <p className={styles.subtitle}>{profile.data ? t("subtitleHas") : t("subtitleNew")}</p>
      </header>
      {profile.isPending ? (
        <Skeleton height={360} />
      ) : profile.isError ? (
        <ApiErrorState error={profile.error} onRetry={() => profile.refetch()} retrying={profile.isFetching} />
      ) : profile.data ? (
        <StatusView profile={profile.data} />
      ) : (
        <CreateForm />
      )}
    </div>
  );
}

// ===== Chua co ho so: form dang ky =====

function CreateForm() {
  const t = useTranslations("onboarding");
  const toast = useToast();
  const create = useCreateProfile();
  const [type, setType] = useState<ProviderType>("INDIVIDUAL");
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [kyc, setKyc] = useState<KycDraft>(emptyKyc);
  const [agreed, setAgreed] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; bio?: string; id?: string; agreed?: string }>({});

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = clean(name);
    const b = clean(bio);
    const id = clean(kyc.idNumber);
    const next: typeof errors = {};
    if (n.length < NAME_MIN || n.length > NAME_MAX) next.name = t("errName", { p0: NAME_MIN, p1: NAME_MAX });
    if (b.length < BIO_MIN) next.bio = t("errBio", { p0: BIO_MIN });
    if (id && !ID_NUMBER.test(id)) next.id = t("errId");
    if (!agreed) next.agreed = t("errAgree");
    setErrors(next);
    if (Object.keys(next).length) return;

    const files = [kyc.front, kyc.back].filter((f): f is File => !!f);
    const wantsKyc = !!id || files.length > 0;
    create.mutate(
      { profile: { providerType: type, businessName: n, bio: b }, kyc: wantsKyc ? { documentType: kyc.documentType, idNumber: id, files } : null },
      { onSuccess: ({ kycFailed }) => toast.show({ tone: kycFailed ? "warning" : "success", message: t(kycFailed ? "createdKycFailed" : "created") }) },
    );
  };

  return (
    <form onSubmit={submit} noValidate className={styles.layout}>
      <div className={styles.main}>
        <Card as="section">
          <CardHeader title={t("aboutYou")} description={t("aboutYouText")} />
          <div className={styles.fields}>
            <fieldset className={styles.types}>
              <legend className={styles.legend}>{t("accountType")}</legend>
              <TypeCard checked={type === "INDIVIDUAL"} onSelect={() => setType("INDIVIDUAL")} icon={<User size={20} />} title={t("individual")} text={t("individualText")} />
              <TypeCard checked={type === "COMPANY"} onSelect={() => setType("COMPANY")} icon={<Building2 size={20} />} title={t("company")} text={t("companyText")} />
            </fieldset>
            <Input
              label={t("businessName")}
              hint={t("businessNameHint")}
              placeholder={t("businessNamePlaceholder")}
              value={name}
              maxLength={NAME_MAX}
              onChange={(e) => setName(e.target.value)}
              error={errors.name}
              required
            />
            <Textarea
              label={t("bio")}
              hint={t("bioHint", { p0: BIO_MIN, p1: clean(bio).length })}
              placeholder={t("bioPlaceholder")}
              rows={5}
              maxLength={BIO_MAX}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              error={errors.bio}
              required
            />
          </div>
        </Card>

        <Card as="section">
          <CardHeader title={t("kycTitle")} description={t("kycOptional")} />
          <KycFields value={kyc} onChange={setKyc} idError={errors.id} />
        </Card>

        <div className={styles.agree}>
          <label className={styles.check}>
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>{t("agree")}</span>
          </label>
          {errors.agreed && <p className={styles.error} role="alert">{errors.agreed}</p>}
          {create.isError && <p className={styles.error} role="alert">{t("createFailed", { p0: (create.error as Error)?.message || t("unknownError") })}</p>}
          <Button type="submit" size="lg" loading={create.isPending}>{t("submit")}</Button>
        </div>
      </div>

      <aside className={styles.aside}>
        <Card as="section">
          <h2 className={styles.asideTitle}>{t("howTitle")}</h2>
          <ol className={styles.how}>
            {(["how1", "how2", "how3"] as const).map((k, i) => (
              <li key={k}><span className={styles.num}>{i + 1}</span><span>{t(k)}</span></li>
            ))}
          </ol>
        </Card>
      </aside>
    </form>
  );
}

function TypeCard({ checked, onSelect, icon, title, text }: { checked: boolean; onSelect: () => void; icon: React.ReactNode; title: string; text: string }) {
  return (
    <label className={clsx(styles.typeCard, checked && styles.typeOn)}>
      <input type="radio" name="providerType" checked={checked} onChange={onSelect} className={styles.typeInput} />
      <span className={styles.typeIcon}>{icon}</span>
      <span className={styles.typeText}><strong>{title}</strong><small>{text}</small></span>
    </label>
  );
}

// ===== Giay to dinh danh (dung ca luc dang ky va luc gui bo sung) =====

function KycFields({ value, onChange, idError }: { value: KycDraft; onChange: (v: KycDraft) => void; idError?: string }) {
  const t = useTranslations("onboarding");
  const toast = useToast();
  const pick = (side: "front" | "back") => (file: File | null) => {
    if (file && file.size > IMAGE_MAX_BYTES) {
      toast.show({ tone: "danger", message: t("fileTooLarge") });
      return;
    }
    onChange({ ...value, [side]: file });
  };
  return (
    <div className={styles.fields}>
      <div className={styles.row}>
        <Select
          label={t("documentType")}
          value={value.documentType}
          onChange={(e) => onChange({ ...value, documentType: e.target.value as DocumentType })}
          options={[{ value: "CCCD", label: t("docCccd") }, { value: "PASSPORT", label: t("docPassport") }]}
        />
        <Input
          label={t("idNumber")}
          hint={t("idHint")}
          inputMode="numeric"
          value={value.idNumber}
          onChange={(e) => onChange({ ...value, idNumber: e.target.value })}
          error={idError}
        />
      </div>
      <div className={styles.row}>
        <ImageSlot label={t("front")} file={value.front} onPick={pick("front")} />
        <ImageSlot label={t("back")} file={value.back} onPick={pick("back")} />
      </div>
    </div>
  );
}

function ImageSlot({ label, file, onPick }: { label: string; file: File | null; onPick: (f: File | null) => void }) {
  const t = useTranslations("onboarding");
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return (
    <div className={styles.slot}>
      <span className={styles.slotLabel}>{label}</span>
      {url ? (
        <div className={styles.preview}>
          {/* eslint-disable-next-line @next/next/no-img-element -- xem truoc anh vua chon (blob URL) */}
          <img src={url} alt={label} />
          <button type="button" className={styles.remove} onClick={() => onPick(null)} aria-label={t("removeImage", { p0: label })}><X size={14} /></button>
        </div>
      ) : (
        <label className={styles.drop}>
          <ImagePlus size={20} aria-hidden="true" />
          <span>{t("chooseImage")}</span>
          <small>{t("imageHint")}</small>
          <input
            type="file"
            accept="image/*"
            className={styles.fileInput}
            aria-label={`${t("chooseImage")}: ${label}`}
            onChange={(e) => { onPick(e.target.files?.[0] ?? null); e.target.value = ""; }}
          />
        </label>
      )}
    </div>
  );
}

// ===== Da co ho so: trang thai duyet =====

function StatusView({ profile }: { profile: MyProfile }) {
  const t = useTranslations("onboarding");
  const locale = useLocale();
  const toast = useToast();
  const verifications = useMyVerifications();
  const submitKyc = useSubmitVerification();
  const withdraw = useWithdrawVerification();
  const [kyc, setKyc] = useState<KycDraft>(emptyKyc);
  const [idError, setIdError] = useState<string>();

  const list = verifications.data ?? [];
  const hasPending = list.some((v) => v.status === "PENDING");
  const idVerified = profile.status === "VERIFIED" || list.some((v) => v.status === "VERIFIED");
  const canSubmitKyc = !hasPending && !idVerified;

  const steps: { key: string; done: boolean }[] = [
    { key: "stepProfile", done: true },
    { key: "stepId", done: idVerified || hasPending },
    { key: "stepApproval", done: profile.status === "VERIFIED" },
  ];

  const sendKyc = (e: React.FormEvent) => {
    e.preventDefault();
    const id = clean(kyc.idNumber);
    if (!ID_NUMBER.test(id)) return setIdError(t("errIdRequired"));
    setIdError(undefined);
    submitKyc.mutate(
      { documentType: kyc.documentType, idNumber: id, files: [kyc.front, kyc.back].filter((f): f is File => !!f) },
      {
        onSuccess: (ok) => {
          setKyc(emptyKyc());
          toast.show({ tone: ok ? "success" : "warning", message: t(ok ? "kycSent" : "kycUploadFailed") });
        },
        onError: (err) => toast.show({ tone: "danger", message: (err as Error)?.message || t("unknownError") }),
      },
    );
  };

  const doWithdraw = (v: Verification) =>
    withdraw.mutate(v.id, {
      onSuccess: () => toast.show({ tone: "success", message: t("withdrawn") }),
      onError: (err) => toast.show({ tone: "danger", message: (err as Error)?.message || t("unknownError") }),
    });

  return (
    <div className={styles.layout}>
      <div className={styles.main}>
        <Card as="section">
          <div className={styles.statusHead}>
            <span className={styles.statusIcon}>{profile.status === "VERIFIED" ? <BadgeCheck size={24} /> : <Clock size={24} />}</span>
            <div className={styles.statusText}>
              <h2 className={styles.statusName}>{profile.name}</h2>
              <p className={styles.statusSub}>{t(`statusText.${profile.status}`)}</p>
            </div>
            <Badge tone={STATUS_TONE[profile.status]} dot>{t(`status.${profile.status}`)}</Badge>
          </div>
          <div className={styles.actions}>
            <Button variant="secondary" asChild><Link href={localizedPagePath(locale, "provider-profile")}>{t("viewProfile")}</Link></Button>
            {profile.status === "VERIFIED" && <Button asChild><Link href={localizedPagePath(locale, "my-services")}>{t("goServices")}</Link></Button>}
            <Button variant="ghost" asChild><Link href={localizedPagePath(locale, "verification-center")}>{t("openCenter")}</Link></Button>
          </div>
        </Card>

        <Card as="section">
          <CardHeader title={t("kycTitle")} description={idVerified ? t("kycDone") : hasPending ? t("kycPending") : t("kycNeeded")} />
          {verifications.isPending ? (
            <Skeleton height={80} />
          ) : verifications.isError ? (
            <ApiErrorState size="inline" error={verifications.error} onRetry={() => verifications.refetch()} retrying={verifications.isFetching} />
          ) : (
            list.length > 0 && (
              <ul className={styles.verifs}>
                {list.map((v) => (
                  <li key={v.id} className={styles.verif}>
                    <div className={styles.verifText}>
                      <strong>{v.documentType || t("document")}</strong>
                      {v.submittedAt && <small>{t("submittedAt", { p0: formatDateTime(v.submittedAt, locale) })}</small>}
                    </div>
                    <Badge size="sm" tone={v.status === "VERIFIED" ? "success" : v.status === "REJECTED" ? "danger" : "warning"} dot>{t(`verifStatus.${v.status}`)}</Badge>
                    {v.status === "PENDING" && (
                      <Button variant="ghost" size="sm" loading={withdraw.isPending && withdraw.variables === v.id} onClick={() => doWithdraw(v)}>{t("withdraw")}</Button>
                    )}
                  </li>
                ))}
              </ul>
            )
          )}
          {canSubmitKyc && verifications.isSuccess && (
            <form onSubmit={sendKyc} noValidate className={styles.kycForm}>
              <KycFields value={kyc} onChange={setKyc} idError={idError} />
              <div><Button type="submit" loading={submitKyc.isPending}>{t("sendKyc")}</Button></div>
            </form>
          )}
        </Card>
      </div>

      <aside className={styles.aside}>
        <Card as="section">
          <h2 className={styles.asideTitle}>{t("progress")}</h2>
          <ol className={styles.steps}>
            {steps.map((s) => (
              <li key={s.key} className={clsx(styles.step, s.done && styles.stepDone)}>
                {s.done ? <CheckCircle2 size={18} aria-hidden="true" /> : <Circle size={18} aria-hidden="true" />}
                <span>{t(s.key)}</span>
              </li>
            ))}
          </ol>
          {profile.status === "PENDING" && <p className={styles.note}>{t("approvalNote")}</p>}
          {profile.status === "VERIFIED" && <p className={styles.note}>{t("relogNote")}</p>}
        </Card>
      </aside>
    </div>
  );
}
