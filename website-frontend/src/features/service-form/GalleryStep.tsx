"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Film, ImagePlus, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { catalogMediaUrl } from "@/marketplace/api/catalogApi";
import { type MediaItem, MAX_GALLERY } from "./form";
import type { StepProps } from "./Steps";
import styles from "./ServiceForm.module.css";

const IMAGE_TYPES = "image/jpeg,image/png,image/webp";
const IMAGE_MB = 5;
const VIDEO_MB = 50;

/** URL xem truoc: file vua chon (object URL) hoac anh da luu tren catalog. */
export function usePreview(item: MediaItem | null) {
  const file = item?.file;
  const objectUrl = useMemo(() => (file ? URL.createObjectURL(file) : ""), [file]);
  useEffect(() => () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }, [objectUrl]);
  return file ? objectUrl : item?.url ? (catalogMediaUrl(item.url) as string) : "";
}

function Picker({ accept, multiple, label, icon, onFiles }: { accept: string; multiple?: boolean; label: string; icon: React.ReactNode; onFiles: (files: File[]) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept={accept}
        multiple={multiple}
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
      <Button variant="secondary" size="sm" leftIcon={icon} onClick={() => ref.current?.click()}>{label}</Button>
    </>
  );
}

function Thumb({ item, label, onRemove, large }: { item: MediaItem; label: string; onRemove: () => void; large?: boolean }) {
  const src = usePreview(item);
  return (
    <div className={large ? styles.coverBox : styles.thumbBox}>
      {/* eslint-disable-next-line @next/next/no-img-element -- anh tu catalog-service hoac object URL */}
      {src ? <img src={src} alt="" /> : <span className={styles.thumbName}>{item.file?.name}</span>}
      <button type="button" className={styles.thumbRemove} aria-label={label} onClick={onRemove}><X size={14} /></button>
    </div>
  );
}

export function GalleryStep({ form, errors, onChange }: StepProps) {
  const t = useTranslations("serviceForm.gallery");
  const [fileError, setFileError] = useState("");
  const videoSrc = usePreview(form.video);

  const take = (files: File[], maxMb: number) => {
    const bad = files.find((f) => !f.size || f.size > maxMb * 1024 * 1024);
    if (bad) {
      setFileError(t("tooBig", { p0: bad.name, p1: maxMb }));
      return null;
    }
    setFileError("");
    return files;
  };

  const room = MAX_GALLERY - form.gallery.length;

  return (
    <Card className={styles.card}>
      <h2 className={styles.cardTitle}>{t("title")}</h2>
      <p className={styles.cardText}>{t("text")}</p>
      {fileError && <p className={styles.fieldError} role="alert">{fileError}</p>}

      <section className={styles.mediaSection}>
        <div className={styles.mediaHead}>
          <h3>{t("cover")} <span className={styles.req}>*</span></h3>
          <Picker accept={IMAGE_TYPES} label={form.cover ? t("replace") : t("upload")} icon={<ImagePlus size={16} />} onFiles={(f) => {
            const ok = take(f, IMAGE_MB);
            if (ok) onChange("cover", { ...(form.cover?.id ? { id: form.cover.id } : {}), file: ok[0] });
          }} />
        </div>
        <p className={styles.mediaHint}>{t("coverHint", { p0: IMAGE_MB })}</p>
        {form.cover ? (
          <Thumb item={form.cover} large label={t("removeCover")} onRemove={() => onChange("cover", null)} />
        ) : (
          <div className={styles.coverEmpty}><ImagePlus size={28} aria-hidden="true" /><span>{t("noCover")}</span></div>
        )}
        {errors.cover && <p className={styles.fieldError} role="alert">{errors.cover}</p>}
      </section>

      <section className={styles.mediaSection}>
        <div className={styles.mediaHead}>
          <h3>{t("images", { p0: form.gallery.length, p1: MAX_GALLERY })}</h3>
          <Picker accept={IMAGE_TYPES} multiple label={t("addImages")} icon={<ImagePlus size={16} />} onFiles={(f) => {
            const ok = take(f.slice(0, room), IMAGE_MB);
            if (ok?.length) onChange("gallery", [...form.gallery, ...ok.map((file) => ({ file }))]);
          }} />
        </div>
        <p className={styles.mediaHint}>{t("imagesHint")}</p>
        {form.gallery.length > 0 && (
          <div className={styles.thumbGrid}>
            {form.gallery.map((g, i) => (
              <Thumb key={g.id ?? g.url ?? `${g.file?.name}-${i}`} item={g} label={t("removeImage", { p0: i + 1 })} onRemove={() => onChange("gallery", form.gallery.filter((x) => x !== g))} />
            ))}
          </div>
        )}
      </section>

      <section className={styles.mediaSection}>
        <div className={styles.mediaHead}>
          <h3>{t("video")}</h3>
          <Picker accept="video/mp4" label={form.video ? t("replace") : t("upload")} icon={<Film size={16} />} onFiles={(f) => {
            const ok = take(f, VIDEO_MB);
            if (ok) onChange("video", { ...(form.video?.id ? { id: form.video.id } : {}), file: ok[0] });
          }} />
        </div>
        <p className={styles.mediaHint}>{t("videoHint", { p0: VIDEO_MB })}</p>
        {form.video && (
          <div className={styles.videoBox}>
            {videoSrc ? <video src={videoSrc} controls preload="metadata" /> : <span>{form.video.file?.name}</span>}
            <Button variant="ghost" size="sm" leftIcon={<X size={15} />} onClick={() => onChange("video", null)}>{t("removeVideo")}</Button>
          </div>
        )}
        {errors.video && <p className={styles.fieldError} role="alert">{errors.video}</p>}
      </section>
    </Card>
  );
}
