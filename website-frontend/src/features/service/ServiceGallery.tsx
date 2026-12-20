"use client";

import { useState } from "react";
import clsx from "clsx";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { MediaView } from "@/features/catalog/types";
import styles from "./ServiceGallery.module.css";

/** Anh lon + day anh nho; anh dau la anh bia. */
export function ServiceGallery({ media, title }: { media: MediaView[]; title: string }) {
  const t = useTranslations("serviceDetail");
  const [index, setIndex] = useState(0);
  const current = media[Math.min(index, media.length - 1)];
  if (!current) return null;
  const many = media.length > 1;
  const go = (delta: number) => setIndex((i) => (i + delta + media.length) % media.length);

  return (
    <div className={styles.gallery}>
      <div className={styles.stage}>
        {current.mediaType === "VIDEO" ? (
          <video src={current.url} controls className={styles.main} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- anh tu catalog-service hoac data URI
          <img src={current.url} alt={current.alt || title} className={styles.main} />
        )}
        {many && (
          <>
            <button type="button" className={clsx(styles.nav, styles.prev)} onClick={() => go(-1)} aria-label={t("prevImage")}>
              <ChevronLeft size={20} />
            </button>
            <button type="button" className={clsx(styles.nav, styles.next)} onClick={() => go(1)} aria-label={t("nextImage")}>
              <ChevronRight size={20} />
            </button>
            <span className={styles.counter}>{index + 1} / {media.length}</span>
          </>
        )}
      </div>
      {many && (
        <div className={styles.thumbs} role="tablist" aria-label={t("gallery")}>
          {media.map((m, i) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={t("imageN", { p0: i + 1 })}
              className={clsx(styles.thumb, i === index && styles.thumbActive)}
              onClick={() => setIndex(i)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {m.mediaType === "VIDEO" ? <video src={m.url} muted className={styles.thumbImg} /> : <img src={m.url} alt="" className={styles.thumbImg} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
