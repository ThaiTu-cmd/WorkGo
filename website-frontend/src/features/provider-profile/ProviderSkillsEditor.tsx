"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, Card, Select } from "@/components/ui";
import { providerApi } from "@/components/shell/backend";
import { skillSelectionBody } from "@/marketplace/api/providerShowcase";
import styles from "./ProviderSections.module.css";

type Skill = { skillId: string; name: string; slug?: string; level?: string };
type Selection = { skillId: string; level: string };
const LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT"];

export default function ProviderSkillsEditor({
  providerId,
  owner,
  onShowToast,
}: {
  providerId: string;
  owner: boolean;
  onShowToast: (message: string) => void;
}) {
  const t = useTranslations("providerProfile");
  const [result, setResult] = useState<{ key: string; rows: Skill[]; catalog: Skill[]; error: boolean } | null>(null);
  const [selected, setSelected] = useState<Selection[]>([]);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);

  const key = `${providerId}|${owner}|${revision}`;
  const rows = result?.key === key ? result.rows : null;
  const catalog = result?.key === key ? result.catalog : [];
  const error = result?.key === key && result.error;

  useEffect(() => {
    let active = true;
    Promise.all([
      providerApi.getProviderSkills(providerId),
      owner ? providerApi.getSkills() : Promise.resolve({ result: [] }),
    ])
      .then(([skills, all]: [{ result?: Skill[] }, { result?: Skill[] }]) => {
        if (!active) return;
        const current = Array.isArray(skills.result) ? skills.result : [];
        const options = Array.isArray(all.result) ? all.result : [];
        setResult({ key, rows: current, catalog: options, error: false });
        setSelected(current.map((skill) => ({ skillId: skill.skillId, level: skill.level || "INTERMEDIATE" })));
      })
      .catch(() => {
        if (active) setResult({ key, rows: [], catalog: [], error: true });
      });
    return () => {
      active = false;
    };
  }, [key, owner, providerId]);

  const toggle = (skillId: string) =>
    setSelected((previous) =>
      previous.some((item) => item.skillId === skillId)
        ? previous.filter((item) => item.skillId !== skillId)
        : previous.length < 15
          ? [...previous, { skillId, level: "INTERMEDIATE" }]
          : previous,
    );

  const save = async () => {
    const body = skillSelectionBody(selected, catalog);
    if (!body) {
      onShowToast(t("skillsInvalid"));
      return;
    }
    setSaving(true);
    try {
      const response = await providerApi.saveMySkills(body);
      if (response?.code !== 1000 || !Array.isArray(response?.result)) {
        throw new Error(t("skillsSaveFailed"));
      }
      setEditing(false);
      setRevision((value) => value + 1);
      onShowToast(t("skillsSaved"));
    } catch (err) {
      onShowToast((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card padding="md" as="section" className={styles.panel} aria-label={t("skills")}>
      <div className={styles.panelHead}>
        <h2 className={styles.sectionTitle}>{t("skills")}</h2>
        {owner && rows && !editing ? (
          <Button type="button" variant="secondary" size="sm" onClick={() => setEditing(true)}>
            {t("edit")}
          </Button>
        ) : null}
      </div>

      {error ? (
        <div className={styles.actions} role="alert">
          <p className={styles.error}>{t("skillsLoadFailed")}</p>
          <Button type="button" variant="secondary" size="sm" onClick={() => setRevision((value) => value + 1)}>
            {t("retry")}
          </Button>
        </div>
      ) : null}

      {!rows && !error ? <p className={styles.muted}>{t("loading")}</p> : null}

      {rows && !editing ? (
        rows.length ? (
          <ul className={styles.chips}>
            {rows.map((skill) => (
              <li key={skill.skillId}>
                <Badge tone="neutral">
                  {skill.name} · {t(`level_${skill.level || "INTERMEDIATE"}`)}
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.muted}>{t("noSkills")}</p>
        )
      ) : null}

      {rows && editing ? (
        <div className={styles.editCard}>
          <p className={styles.muted}>{t("skillsLimit")}</p>
          <div className={styles.skillList}>
            {catalog.map((skill) => {
              const chosen = selected.find((item) => item.skillId === skill.skillId);
              return (
                <div className={styles.skillRow} key={skill.skillId}>
                  <label className={styles.skillCheck}>
                    <input
                      type="checkbox"
                      checked={Boolean(chosen)}
                      disabled={!chosen && selected.length >= 15}
                      onChange={() => toggle(skill.skillId)}
                    />
                    <span>{skill.name}</span>
                  </label>
                  {chosen ? (
                    <div className={styles.skillSelect}>
                      <Select
                        value={chosen.level}
                        aria-label={`${skill.name} ${t("level")}`}
                        options={LEVELS.map((level) => ({ value: level, label: t(`level_${level}`) }))}
                        onChange={(event) =>
                          setSelected((previous) =>
                            previous.map((item) =>
                              item.skillId === skill.skillId ? { ...item, level: event.target.value } : item,
                            ),
                          )
                        }
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className={styles.actions}>
            <Button type="button" size="sm" loading={saving} onClick={() => void save()}>
              {t("save")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={saving}
              onClick={() => {
                setSelected(rows.map((skill) => ({ skillId: skill.skillId, level: skill.level || "INTERMEDIATE" })));
                setEditing(false);
              }}
            >
              {t("cancel")}
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
