"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui";
import { apiErrorMessage } from "@/lib/api/errors";
import styles from "./Settings.module.css";

export function Avatar({ name, url }: { name: string; url?: string | null }) {
  if (url && /^(?:https?:\/\/|blob:|\/(?!\/))/i.test(url)) {
    return <Image src={url} unoptimized alt="" width={72} height={72} className={styles.avatar} />;
  }
  return <span className={styles.avatar} aria-hidden>{name.slice(0, 1).toUpperCase()}</span>;
}

export function Pagination({ page, total, onChange }: { page: number; total: number; onChange: (page: number) => void }) {
  const t = useTranslations("accountSettings");
  if (total <= 1 && page === 0) return null;
  return (
    <div className={styles.actions}>
      <Button variant="secondary" size="sm" disabled={!page} onClick={() => onChange(page - 1)}>{t("previous")}</Button>
      <span>{page + 1} / {total}</span>
      <Button variant="secondary" size="sm" disabled={page + 1 >= total} onClick={() => onChange(page + 1)}>{t("next")}</Button>
    </div>
  );
}

export function SubmitError({ error }: { error: unknown }) {
  const t = useTranslations("apiErrors");
  return error ? <p role="alert" className={styles.error}>{apiErrorMessage(error, (key) => t(key))}</p> : null;
}
