"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { providerApi } from "../../shell/backend";
import { certificationNames } from "@/marketplace/api/providerShowcase";
import styles from "./ProviderProfilePage.module.css";

export default function ProviderCertificationsSection({ certificationsJson, owner, onSaved, onShowToast }: {
  certificationsJson: string | null; owner: boolean;
  onSaved: (profile: unknown) => void; onShowToast: (message: string) => void;
}) {
  const t = useTranslations('providerProfile');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => certificationNames(certificationsJson).join('\n'));
  const [saving, setSaving] = useState(false);
  const names = certificationNames(certificationsJson);
  const save = async () => {
    const next = draft.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
    const json = JSON.stringify(next);
    if (next.length > 20 || json.length > 10000) { onShowToast(t('certificationsInvalid')); return; }
    setSaving(true);
    try {
      const response = await providerApi.updateMyProfile({ certificationsJson: json });
      if (response?.code !== 1000 || !response?.result?.providerProfileId) throw new Error(t('certificationsSaveFailed'));
      onSaved(response.result); setEditing(false); onShowToast(t('certificationsSaved'));
    } catch (err) { onShowToast((err as Error).message); }
    finally { setSaving(false); }
  };
  return <section className={styles.panel} aria-label={t('certifications')}>
    <div className={styles.panelHead}><h2>{t('certifications')}</h2>{owner && !editing ? <button type="button" className={styles.secondary} onClick={() => { setDraft(names.join('\n')); setEditing(true); }}>{t('edit')}</button> : null}</div>
    {!editing ? names.length ? <ul>{names.map((name, index) => <li key={`${name}-${index}`}>{name}</li>)}</ul> : <p>{t('noCertifications')}</p> : <div className={styles.editCard}>
      <label className={styles.editField}><span>{t('certificationsHint')}</span><textarea value={draft} onChange={event => setDraft(event.target.value)} rows={5} /></label>
      <div className={styles.actions}><button type="button" className={styles.primary} disabled={saving} onClick={() => void save()}>{t('save')}</button><button type="button" className={styles.secondary} disabled={saving} onClick={() => setEditing(false)}>{t('cancel')}</button></div>
    </div>}
  </section>;
}
