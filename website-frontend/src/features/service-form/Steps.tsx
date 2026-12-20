"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import clsx from "clsx";
import { Laptop, MapPin, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { flattenCategories, useRootCategories } from "@/features/catalog/queries";
import { DESC_MIN, TITLE_MAX } from "@/marketplace/pages/ServiceForm/formValidation";
import { type Errors, type ServiceForm, DAY_OPTIONS, MAX_FAQS, MINUTE_OPTIONS, newKey } from "./form";
import styles from "./ServiceForm.module.css";

export type StepProps = {
  form: ServiceForm;
  errors: Errors;
  onChange: <K extends keyof ServiceForm>(key: K, value: ServiceForm[K]) => void;
};

const toNumber = (v: string): number | "" => (v === "" ? "" : Number(v));

// A stored duration can be outside the current presets.
const withCurrent = (values: number[], current: number | "") =>
  current && !values.includes(current) ? [...values, current].sort((a, b) => a - b) : values;

export function OverviewStep({ form, errors, onChange }: StepProps) {
  const t = useTranslations("serviceForm.overview");
  const roots = useRootCategories();
  const options = useMemo(
    () => flattenCategories(roots.data ?? []).list
      .filter((c) => c.parent)
      .map((c) => ({ value: c.categoryId, label: c.displayName }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    [roots.data],
  );

  return (
    <Card className={styles.card}>
      <h2 className={styles.cardTitle}>{t("title")}</h2>
      <Input
        label={t("serviceTitle")}
        required
        size="lg"
        value={form.title}
        maxLength={TITLE_MAX}
        placeholder={t("titlePlaceholder")}
        error={errors.title}
        hint={t("titleHint", { p0: form.title.length, p1: TITLE_MAX })}
        onChange={(e) => onChange("title", e.target.value)}
      />
      <Select
        label={t("category")}
        required
        value={form.categoryId}
        placeholder={roots.isPending ? t("loadingCategories") : t("pickCategory")}
        options={options}
        error={errors.categoryId}
        onChange={(e) => onChange("categoryId", e.target.value)}
      />
      <fieldset className={styles.typeSet}>
        <legend className={styles.legend}>{t("type")}</legend>
        <div className={styles.typeGrid}>
          {(["DIGITAL", "ONSITE"] as const).map((type) => (
            <label key={type} className={clsx(styles.typeCard, form.executionType === type && styles.typeOn)}>
              <input type="radio" name="executionType" checked={form.executionType === type} onChange={() => onChange("executionType", type)} />
              <span className={styles.typeIcon}>{type === "DIGITAL" ? <Laptop size={18} /> : <MapPin size={18} />}</span>
              <span className={styles.typeName}>{t(type === "DIGITAL" ? "digital" : "onsite")}</span>
              <span className={styles.typeText}>{t(type === "DIGITAL" ? "digitalText" : "onsiteText")}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </Card>
  );
}

export function PricingStep({ form, errors, onChange }: StepProps) {
  const t = useTranslations("serviceForm.pricing");
  const onsite = form.executionType === "ONSITE";
  const setAddon = (key: string, patch: Partial<ServiceForm["addons"][number]>) =>
    onChange("addons", form.addons.map((a) => (a.key === key ? { ...a, ...patch } : a)));

  return (
    <>
      <Card className={styles.card}>
        <h2 className={styles.cardTitle}>{t("title")}</h2>
        <p className={styles.cardText}>{t("text")}</p>
        <div className={styles.grid3}>
          <Input
            label={t("price")}
            required
            type="number"
            inputMode="numeric"
            min={50000}
            step={10000}
            value={form.price}
            rightSlot="₫"
            error={errors.price}
            onChange={(e) => onChange("price", toNumber(e.target.value))}
          />
          {onsite ? (
            <Select
              label={t("duration")}
              placeholder={t("noDuration")}
              value={String(form.minutes)}
              options={withCurrent(MINUTE_OPTIONS, form.minutes).map((m) => ({ value: String(m), label: t("minutes", { p0: m }) }))}
              onChange={(e) => onChange("minutes", toNumber(e.target.value))}
            />
          ) : (
            <Select
              label={t("delivery")}
              placeholder={t("noDuration")}
              value={String(form.days)}
              options={withCurrent(DAY_OPTIONS, form.days).map((d) => ({ value: String(d), label: t("days", { p0: d }) }))}
              onChange={(e) => onChange("days", toNumber(e.target.value))}
            />
          )}
          <Input
            label={t("revisions")}
            type="number"
            inputMode="numeric"
            min={0}
            value={form.revisions}
            error={errors.revisions}
            hint={t("revisionsHint")}
            onChange={(e) => onChange("revisions", e.target.value)}
          />
        </div>
      </Card>

      <Card className={styles.card}>
        <h2 className={styles.cardTitle}>{t("addonsTitle")}</h2>
        <p className={styles.cardText}>{t("addonsText")}</p>
        {form.addons.length > 0 && (
          <ul className={styles.rows}>
            {form.addons.map((a, i) => (
              <li key={a.key} className={styles.addonRow}>
                <Input label={t("addonName")} value={a.name} maxLength={100} placeholder={t("addonNamePlaceholder")} onChange={(e) => setAddon(a.key, { name: e.target.value })} />
                <Input label={t("addonPrice")} type="number" min={0} step={10000} value={a.price} rightSlot="₫" onChange={(e) => setAddon(a.key, { price: toNumber(e.target.value) })} />
                <Button
                  variant="ghost"
                  size="sm"
                  className={styles.removeBtn}
                  aria-label={t("removeAddon", { p0: i + 1 })}
                  onClick={() => onChange("addons", form.addons.filter((x) => x.key !== a.key))}
                >
                  <Trash2 size={16} />
                </Button>
                <Textarea className={styles.addonDesc} label={t("addonDesc")} rows={2} value={a.desc} maxLength={500} onChange={(e) => setAddon(a.key, { desc: e.target.value })} />
              </li>
            ))}
          </ul>
        )}
        {errors.addons && <p className={styles.fieldError} role="alert">{errors.addons}</p>}
        <Button variant="secondary" size="sm" leftIcon={<Plus size={16} />} onClick={() => onChange("addons", [...form.addons, { key: newKey(), name: "", desc: "", price: 100000 }])}>
          {t("addAddon")}
        </Button>
      </Card>
    </>
  );
}

export function DescriptionStep({ form, errors, onChange }: StepProps) {
  const t = useTranslations("serviceForm.description");
  const setFaq = (key: string, patch: Partial<ServiceForm["faqs"][number]>) =>
    onChange("faqs", form.faqs.map((q) => (q.key === key ? { ...q, ...patch } : q)));

  return (
    <>
      <Card className={styles.card}>
        <h2 className={styles.cardTitle}>{t("title")}</h2>
        <Textarea
          label={t("label")}
          required
          rows={10}
          value={form.description}
          maxLength={5000}
          placeholder={t("placeholder")}
          error={errors.description}
          hint={t("hint", { p0: form.description.trim().length, p1: DESC_MIN })}
          onChange={(e) => onChange("description", e.target.value)}
        />
      </Card>

      <Card className={styles.card}>
        <h2 className={styles.cardTitle}>{t("faqTitle")}</h2>
        <p className={styles.cardText}>{t("faqText")}</p>
        {form.faqs.length > 0 && (
          <ul className={styles.rows}>
            {form.faqs.map((q, i) => (
              <li key={q.key} className={styles.faqRow}>
                <Input label={t("question", { p0: i + 1 })} value={q.question} maxLength={255} placeholder={t("questionPlaceholder")} onChange={(e) => setFaq(q.key, { question: e.target.value })} />
                <Textarea label={t("answer")} rows={3} value={q.answer} maxLength={5000} onChange={(e) => setFaq(q.key, { answer: e.target.value })} />
                <Button variant="ghost" size="sm" leftIcon={<Trash2 size={15} />} onClick={() => onChange("faqs", form.faqs.filter((x) => x.key !== q.key))}>
                  {t("removeFaq")}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {errors.faqs && <p className={styles.fieldError} role="alert">{errors.faqs}</p>}
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<Plus size={16} />}
          disabled={form.faqs.length >= MAX_FAQS}
          onClick={() => onChange("faqs", [...form.faqs, { key: newKey(), question: "", answer: "" }])}
        >
          {t("addFaq")}
        </Button>
      </Card>
    </>
  );
}
