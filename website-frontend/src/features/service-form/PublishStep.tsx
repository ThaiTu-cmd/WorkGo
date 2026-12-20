"use client";

import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CheckCircle2, CircleAlert, ImageOff } from "lucide-react";
import { Card } from "@/components/ui/Card";
import PostingRequirements from "@/components/common/PostingRequirements";
import { formatVnd } from "@/lib/format";
import { flattenCategories, useRootCategories } from "@/features/catalog/queries";
import { usePostingEligibility } from "@/marketplace/hooks/usePostingEligibility";
import { type ServiceForm, type Step, STEPS, validateStep } from "./form";
import { usePreview } from "./GalleryStep";
import styles from "./ServiceForm.module.css";

export function PublishStep({ form, posting, isEdit, status, onEdit }: {
  form: ServiceForm;
  posting: ReturnType<typeof usePostingEligibility>;
  isEdit: boolean;
  status: string;
  onEdit: (s: Step) => void;
}) {
  const t = useTranslations("serviceForm.publish");
  const ts = useTranslations("serviceForm.steps");
  const tv = useTranslations("serviceValidation");
  const te = useTranslations("serviceForm.errors");
  const locale = useLocale();
  const roots = useRootCategories();
  const category = useMemo(() => flattenCategories(roots.data ?? []).byId[form.categoryId]?.displayName ?? "", [roots.data, form.categoryId]);
  const cover = usePreview(form.cover);
  const checks = STEPS.filter((s) => s !== "publish").map((s) => ({ step: s, ok: Object.keys(validateStep(s, form, tv, te)).length === 0 }));
  const live = status === "PUBLISHED" || status === "PAUSED";

  return (
    <>
      <Card className={styles.card}>
        <h2 className={styles.cardTitle}>{live ? t("titleLive") : t("title")}</h2>
        <p className={styles.cardText}>{live ? t("textLive") : t("text")}</p>
        <div className={styles.preview}>
          <div className={styles.previewCover}>
            {/* eslint-disable-next-line @next/next/no-img-element -- anh tu catalog-service hoac object URL */}
            {cover ? <img src={cover} alt="" /> : <ImageOff size={24} aria-hidden="true" />}
          </div>
          <div className={styles.previewBody}>
            <span className={styles.previewCat}>{category}</span>
            <strong className={styles.previewTitle}>{form.title || t("noTitle")}</strong>
            <span className={styles.previewPrice}>{t("from", { p0: formatVnd(Number(form.price) || 0, locale) })}</span>
          </div>
        </div>
        <ul className={styles.checklist}>
          {checks.map(({ step, ok }) => (
            <li key={step} className={ok ? styles.checkOk : styles.checkBad}>
              {ok ? <CheckCircle2 size={18} aria-hidden="true" /> : <CircleAlert size={18} aria-hidden="true" />}
              <span>{ts(step)}</span>
              <span className={styles.checkState}>{ok ? t("ok") : t("missing")}</span>
              <button type="button" className={styles.linkBtn} onClick={() => onEdit(step)}>{t("edit")}</button>
            </li>
          ))}
        </ul>
        {form.executionType === "ONSITE" && <p className={styles.note}>{t("onsiteNote")}</p>}
      </Card>

      {!live && !posting.canPublish && (
        <Card className={styles.card}>
          <h2 className={styles.cardTitle}>{t("eligibilityTitle")}</h2>
          <p className={styles.cardText}>{isEdit ? t("eligibilityEdit") : t("eligibilityText")}</p>
          <PostingRequirements key={posting.data?.personal?.userId ?? "loading"} posting={posting} asProvider />
        </Card>
      )}
    </>
  );
}
