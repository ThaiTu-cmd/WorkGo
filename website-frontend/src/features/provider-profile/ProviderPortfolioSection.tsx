"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, Card, Input, Select, Textarea } from "@/components/ui";
import { authApi, identityMediaUrl, providerApi } from "@/components/shell/backend";
import { portfolioDraftBody, portfolioMediaUrls } from "@/marketplace/api/providerShowcase";
import styles from "./ProviderSections.module.css";

type Item = {
  portfolioItemId: string;
  title: string;
  description?: string | null;
  coverUrl?: string | null;
  mediaUrlsJson?: string | null;
  projectUrl?: string | null;
  completedDate?: string | null;
  status: string;
};

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function ProviderPortfolioSection({
  providerId,
  owner,
  onShowToast,
}: {
  providerId: string;
  owner: boolean;
  onShowToast: (message: string) => void;
}) {
  const t = useTranslations("providerProfile");
  const [result, setResult] = useState<{ key: string; items: Item[]; error: boolean } | null>(null);
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectUrl, setProjectUrl] = useState("");
  const [completedDate, setCompletedDate] = useState("");
  const [status, setStatus] = useState<"DRAFT" | "PUBLISHED">("PUBLISHED");
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [retainedUrls, setRetainedUrls] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const key = `${providerId}|${owner}|${revision}`;
  const items = result?.key === key ? result.items : null;
  const error = result?.key === key && result.error;

  useEffect(() => {
    let active = true;
    const request = owner ? providerApi.getMyPortfolio() : providerApi.getPortfolio(providerId);
    request
      .then((response: { result?: Item[] }) => {
        if (active) setResult({ key, items: Array.isArray(response.result) ? response.result : [], error: false });
      })
      .catch(() => {
        if (active) setResult({ key, items: [], error: true });
      });
    return () => {
      active = false;
    };
  }, [key, owner, providerId]);

  const begin = (item: Item | "new") => {
    setEditing(item);
    setTitle(item === "new" ? "" : item.title);
    setDescription(item === "new" ? "" : item.description || "");
    setProjectUrl(item === "new" ? "" : item.projectUrl || "");
    setCompletedDate(item === "new" ? "" : item.completedDate || "");
    setStatus(item === "new" ? "PUBLISHED" : item.status === "DRAFT" ? "DRAFT" : "PUBLISHED");
    setCoverUrl(item === "new" ? null : item.coverUrl || null);
    setRetainedUrls(item === "new" ? [] : portfolioMediaUrls(item.mediaUrlsJson));
    setFiles([]);
  };

  const save = async () => {
    if (!editing || busy) return;
    if (
      files.length + retainedUrls.length > 8 ||
      files.some((file) => file.size > 5 * 1024 * 1024 || !IMAGE_TYPES.includes(file.type))
    ) {
      onShowToast(t("portfolioFilesInvalid"));
      return;
    }
    if (!portfolioDraftBody({ title, description, projectUrl, completedDate, status, coverUrl, mediaUrls: retainedUrls })) {
      onShowToast(t("portfolioInvalid"));
      return;
    }
    setBusy(true);
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        const response = await authApi.uploadProfileMedia(file, "PORTFOLIO_MEDIA");
        const url = identityMediaUrl(response?.result?.url);
        if (!url) throw new Error(t("portfolioUploadFailed"));
        uploaded.push(url);
      }
      const body = portfolioDraftBody({
        title,
        description,
        projectUrl,
        completedDate,
        status,
        coverUrl: coverUrl || uploaded[0] || null,
        mediaUrls: [...retainedUrls, ...uploaded],
      });
      if (!body) throw new Error(t("portfolioInvalid"));
      const response =
        editing === "new"
          ? await providerApi.createPortfolio(body)
          : await providerApi.updatePortfolio(editing.portfolioItemId, body);
      if (response?.code !== 1000 || !response?.result?.portfolioItemId) {
        throw new Error(t("portfolioSaveFailed"));
      }
      setEditing(null);
      setRevision((value) => value + 1);
      onShowToast(t("portfolioSaved"));
    } catch (err) {
      onShowToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (itemId: string) => {
    if (busy || deleteTarget !== itemId) {
      setDeleteTarget(itemId);
      return;
    }
    setBusy(true);
    try {
      const response = await providerApi.deletePortfolio(itemId);
      if (response?.code !== 1000) throw new Error(t("portfolioDeleteFailed"));
      setDeleteTarget(null);
      setRevision((value) => value + 1);
      onShowToast(t("portfolioDeleted"));
    } catch (err) {
      onShowToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card padding="md" as="section" className={styles.panel} aria-label={t("portfolio")}>
      <div className={styles.panelHead}>
        <h2 className={styles.sectionTitle}>{t("portfolio")}</h2>
        {owner && items && items.length < 12 && !editing ? (
          <Button type="button" variant="secondary" size="sm" onClick={() => begin("new")}>
            {t("addPortfolio")}
          </Button>
        ) : null}
      </div>

      {error ? (
        <div className={styles.actions} role="alert">
          <p className={styles.error}>{t("portfolioLoadFailed")}</p>
          <Button type="button" variant="secondary" size="sm" onClick={() => setRevision((value) => value + 1)}>
            {t("retry")}
          </Button>
        </div>
      ) : null}

      {!items && !error ? <p className={styles.muted}>{t("loading")}</p> : null}

      {items && !editing ? (
        items.length ? (
          <ul className={styles.portfolioGrid}>
            {items.map((item) => (
              <li key={item.portfolioItemId} className={styles.portfolioCard}>
                {item.coverUrl ? (
                  <Image
                    src={item.coverUrl}
                    alt=""
                    width={320}
                    height={180}
                    unoptimized
                    className={styles.portfolioThumb}
                  />
                ) : null}
                <h3 className={styles.portfolioTitle}>{item.title}</h3>
                {item.description ? <p className={styles.muted}>{item.description}</p> : null}
                {item.completedDate ? <p className={styles.muted}>{item.completedDate}</p> : null}
                {item.projectUrl && /^https?:\/\//i.test(item.projectUrl) ? (
                  <a href={item.projectUrl} target="_blank" rel="noopener noreferrer" className={styles.portfolioLink}>
                    {t("viewProject")}
                  </a>
                ) : null}
                {owner ? (
                  <div>
                    <Badge tone={item.status === "PUBLISHED" ? "success" : "neutral"}>{item.status}</Badge>
                  </div>
                ) : null}
                {owner ? (
                  <div className={styles.actions}>
                    <Button type="button" variant="secondary" size="sm" onClick={() => begin(item)}>
                      {t("edit")}
                    </Button>
                    <Button
                      type="button"
                      variant={deleteTarget === item.portfolioItemId ? "danger" : "secondary"}
                      size="sm"
                      disabled={busy}
                      onClick={() => void remove(item.portfolioItemId)}
                    >
                      {deleteTarget === item.portfolioItemId ? t("confirmDelete") : t("delete")}
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.muted}>{t("noPortfolio")}</p>
        )
      ) : null}

      {owner && editing ? (
        <div className={styles.editCard}>
          <Input
            label={t("portfolioTitle")}
            value={title}
            maxLength={160}
            onChange={(event) => setTitle(event.target.value)}
          />
          <Textarea
            label={t("portfolioDescription")}
            value={description}
            maxLength={10000}
            onChange={(event) => setDescription(event.target.value)}
          />
          <Input
            label={t("projectUrl")}
            type="url"
            value={projectUrl}
            maxLength={500}
            onChange={(event) => setProjectUrl(event.target.value)}
          />
          <Input
            label={t("completedDate")}
            type="date"
            value={completedDate}
            onChange={(event) => setCompletedDate(event.target.value)}
          />
          <Select
            label={t("portfolioStatus")}
            value={status}
            onChange={(event) => setStatus(event.target.value as "DRAFT" | "PUBLISHED")}
            options={[
              { value: "PUBLISHED", label: t("published") },
              { value: "DRAFT", label: t("draft") },
            ]}
          />
          {coverUrl ? (
            <div>
              <Button type="button" variant="secondary" size="sm" onClick={() => setCoverUrl(null)}>
                {t("removeCover")}
              </Button>
            </div>
          ) : null}
          {retainedUrls.length ? (
            <ul className={styles.chips}>
              {retainedUrls.map((url) => (
                <li key={url}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setRetainedUrls((previous) => previous.filter((value) => value !== url))}
                  >
                    {t("removeMedia")}
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          <label className={styles.fileLabel}>
            <span>{t("portfolioImages")}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className={styles.fileInput}
              onChange={(event) => setFiles(Array.from(event.target.files || []))}
            />
          </label>
          <p className={styles.muted}>{t("portfolioImageLimit")}</p>
          <div className={styles.actions}>
            <Button type="button" size="sm" loading={busy} onClick={() => void save()}>
              {t("save")}
            </Button>
            <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => setEditing(null)}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
