"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button, Card, Textarea } from "@/components/ui";
import { providerApi } from "@/components/shell/backend";
import { certificationNames } from "@/marketplace/api/providerShowcase";
import styles from "./ProviderSections.module.css";

export default function ProviderCertificationsSection({
  certificationsJson,
  owner,
  onSaved,
  onShowToast,
}: {
  certificationsJson: string | null;
  owner: boolean;
  onSaved: (profile: unknown) => void;
  onShowToast: (message: string) => void;
}) {
  const t = useTranslations("providerProfile");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => certificationNames(certificationsJson).join("\n"));
  const [saving, setSaving] = useState(false);
  const names = certificationNames(certificationsJson);

  const save = async () => {
    const next = draft
      .split(/\r?\n/)
      .map((value) => value.trim())
      .filter(Boolean);
    const json = JSON.stringify(next);
    if (next.length > 20 || json.length > 10000) {
      onShowToast(t("certificationsInvalid"));
      return;
    }
    setSaving(true);
    try {
      const response = await providerApi.updateMyProfile({ certificationsJson: json });
      if (response?.code !== 1000 || !response?.result?.providerProfileId) {
        throw new Error(t("certificationsSaveFailed"));
      }
      onSaved(response.result);
      setEditing(false);
      onShowToast(t("certificationsSaved"));
    } catch (err) {
      onShowToast((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card padding="md" as="section" className={styles.panel} aria-label={t("certifications")}>
      <div className={styles.panelHead}>
        <h2 className={styles.sectionTitle}>{t("certifications")}</h2>
        {owner && !editing ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setDraft(names.join("\n"));
              setEditing(true);
            }}
          >
            {t("edit")}
          </Button>
        ) : null}
      </div>

      {!editing ? (
        names.length ? (
          <ul className={styles.list}>
            {names.map((name, index) => (
              <li key={`${name}-${index}`}>{name}</li>
            ))}
          </ul>
        ) : (
          <p className={styles.muted}>{t("noCertifications")}</p>
        )
      ) : (
        <div className={styles.editCard}>
          <Textarea
            label={t("certificationsHint")}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={5}
          />
          <div className={styles.actions}>
            <Button type="button" size="sm" loading={saving} onClick={() => void save()}>
              {t("save")}
            </Button>
            <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={() => setEditing(false)}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
