import { useTranslations , useTranslations as useUiCopy } from "next-intl";
import React, { useEffect, useRef, useState } from 'react';
import { CloudUpload, Film, ImagePlus, Sparkles, X } from 'lucide-react';
import { initialAvatar, placeholderCover } from '../../../../api/adapters';
import { catalogMediaUrl } from '../../../../api/catalogApi';
import { useMyDisplayName } from '../../../../hooks/useMyDisplayName';
import styles from './Step3Media.module.css';

// Local file previews use object URLs, revoked when the file changes. Stored
// media coming back from the server keeps its /medias/... URL but is never
// rendered as a raw, copyable URL in this UI.
function useObjectUrl(file) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!file) {
      setUrl('');
      return undefined;
    }
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return url;
}

function UploadZone({ id, title, hint, dropLabel, accept, maxMb, multiple = false, icon: Icon, onFiles, children }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const handleInput = (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (files.length) onFiles(files);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    const files = Array.from(event.dataTransfer?.files || []);
    if (files.length) onFiles(files);
  };

  return (
    <div
      className={`${styles.uploadZone} ${dragging ? styles.uploadZoneDragging : ''}`}
      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        id={id}
        className={styles.visuallyHidden}
        type="file"
        accept={accept}
        multiple={multiple}
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleInput}
      />
      <button type="button" className={styles.uploadBtn} onClick={() => inputRef.current?.click()}>
        <Icon size={17} aria-hidden="true" />
        {title}
      </button>
      <span className={styles.uploadHint}>{hint}</span>
      {dragging && <span className={styles.dropHint}>{dropLabel}</span>}
      {children}
    </div>
  );
}

function GalleryThumb({ item, removeLabel, onRemove }) {
  const objectUrl = useObjectUrl(item.file);
  const shown = objectUrl || catalogMediaUrl(item.url);
  return (
    <div className={styles.gallerySlot}>
      {shown ? <img src={shown} alt={removeLabel} /> : <span>{item.file?.name}</span>}
      <button type="button" className={styles.galleryRemove} onClick={onRemove} aria-label={removeLabel}>
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

export default function Step3Media({ formData, onChange, errors = {} }) {
  const uiCopy = useUiCopy('ui');

  const tr = useTranslations("misc");
  const mediaTr = useTranslations("catalogUpload");
  // The preview shows the signed-in provider, not a sample person.
  const providerName = useMyDisplayName() || tr("m86");
  const gallery = formData.gallery || [];
  const [fileError, setFileError] = useState('');
  const coverPreview = useObjectUrl(formData.coverFile);
  const videoPreview = useObjectUrl(formData.videoFile);

  const takeFiles = (files, maxMb, multiple) => {
    const valid = [];
    for (const file of files) {
      if (!file.size || file.size > maxMb * 1024 * 1024) {
        setFileError(mediaTr('fileSize', { p0: maxMb }));
        return null;
      }
      valid.push(file);
    }
    setFileError('');
    return multiple ? valid : valid[0];
  };

  const onCoverFiles = (files) => {
    const file = takeFiles(files, 5, false);
    if (file) onChange('coverFile', file);
  };
  const onGalleryFiles = (files) => {
    const picked = takeFiles(files, 5, true);
    if (picked?.length) onChange('gallery', [...gallery, ...picked.map((file) => ({ file }))]);
  };
  const onVideoFiles = (files) => {
    const file = takeFiles(files, 50, false);
    if (file) onChange('videoFile', file);
  };

  const removeCover = () => {
    onChange('coverFile', null);
    onChange('coverStored', false);
    onChange('coverImage', '');
  };
  const removeGallery = (index) => onChange('gallery', gallery.filter((_, i) => i !== index));
  const removeVideo = () => {
    onChange('videoFile', null);
    onChange('videoStored', false);
    onChange('videoUrl', '');
  };

  const coverUrl = coverPreview || catalogMediaUrl(formData.coverImage) || placeholderCover(formData.title);
  const coverSelected = formData.coverFile?.name || (formData.coverImage ? mediaTr('existingCover') : '');
  const videoSelected = formData.videoFile?.name || (formData.videoUrl ? mediaTr('existingVideo') : '');
  const videoUrl = videoPreview || catalogMediaUrl(formData.videoUrl);
  const basePrice = formData.packages?.basic?.price || 2500000;
  const formattedPrice = new Intl.NumberFormat('vi-VN').format(basePrice) + ' ₫';

  return (
    <div className={styles.card}>
      <div className={styles.cardHeader}>
        <h2 className={styles.heading}>{tr("m1104")}</h2>
        <p className={styles.desc}>{tr("m1105")}</p>
      </div>

      <div className={styles.layoutGrid}>
        {/* Left: upload-only media inputs, no URL fields */}
        <div>
          <div className={styles.formGroup}>
            <div className={styles.labelRow}>
              <span className={styles.label}>{tr("m1106")}<span className={styles.required}>*</span></span>
            </div>
            <UploadZone
              id="catalog-cover-file"
              title={mediaTr('coverTitle')}
              hint={mediaTr('coverHint')}
              dropLabel={mediaTr('dropLabel')}
              accept="image/jpeg,image/png,image/webp"
              icon={ImagePlus}
              onFiles={onCoverFiles}
            >
              {coverSelected && <p className={styles.fileNameText}>{mediaTr('selected', { p0: coverSelected })}</p>}
              {coverSelected && (
                <button type="button" className={styles.removeFileBtn} onClick={removeCover}>
                  <X size={14} aria-hidden="true" />{mediaTr('remove')}
                </button>
              )}
            </UploadZone>
            {errors.coverImage && <p className={styles.errorMsg}>{errors.coverImage}</p>}

            <div className={styles.coverPreviewBox}>
              <img src={coverUrl} alt={tr("m1098")} className={styles.coverImg} />
              <span className={styles.coverBadge}>{tr("m1107")}</span>
            </div>
          </div>

          <div className={styles.formGroup}>
            <span className={styles.label}>{tr("m1108")}</span>
            <p className={styles.desc}>{tr("m1109")}</p>
            <UploadZone
              id="catalog-gallery-file"
              title={mediaTr('galleryTitle')}
              hint={mediaTr('galleryHint')}
              dropLabel={mediaTr('dropLabel')}
              accept="image/jpeg,image/png,image/webp"
              multiple
              icon={ImagePlus}
              onFiles={onGalleryFiles}
            />
            {gallery.length > 0 && (
              <div className={styles.galleryGrid}>
                {gallery.map((item, index) => (
                  <GalleryThumb
                    key={item.id || item.url || index}
                    item={item}
                    removeLabel={tr("m1100", { p0: index + 1 })}
                    onRemove={() => removeGallery(index)}
                  />
                ))}
              </div>
            )}
          </div>

          <div className={styles.formGroup}>
            <span className={styles.label}>{tr("m1111")}</span>
            <UploadZone
              id="catalog-video-file"
              title={mediaTr('videoTitle')}
              hint={mediaTr('videoHint')}
              dropLabel={mediaTr('dropLabel')}
              accept="video/mp4"
              icon={Film}
              onFiles={onVideoFiles}
            >
              {videoSelected && <p className={styles.fileNameText}>{mediaTr('selected', { p0: videoSelected })}</p>}
              {videoSelected && (
                <button type="button" className={styles.removeFileBtn} onClick={removeVideo}>
                  <X size={14} aria-hidden="true" />{mediaTr('removeVideo')}
                </button>
              )}
            </UploadZone>
            {videoUrl && <video className={styles.videoPreview} src={videoUrl} controls playsInline preload="metadata" />}
            {errors.videoUrl && <p className={styles.errorMsg}>{errors.videoUrl}</p>}
          </div>

          {fileError && <p role="alert" className={styles.errorMsg}>{fileError}</p>}
        </div>

        {/* Right: Live Marketplace Card Preview */}
        <div>
          <div className={styles.livePreviewBox}>
            <div className={styles.previewHeader}>
              <span className={styles.liveBadge}>
                <Sparkles size={12} />{tr("m1112")}</span>
              <span className={styles.previewNote}>{tr("m1113")}</span>
            </div>

            <div className={styles.mockCard}>
              <img src={coverUrl} alt={uiCopy('cf3fe2c93b3')} className={styles.mockCardImg} />
              <div className={styles.mockCardBody}>
                <div className={styles.mockProvider}>
                  <img src={initialAvatar(providerName)} alt="" className={styles.mockAvatar} />
                  <span className={styles.mockPname}>{providerName}</span>
                </div>
                <h4 className={styles.mockTitle}>
                  {formData.title || tr("m1763")}
                </h4>
                <div className={styles.mockRating}>{tr("m1762")}</div>
                <div className={styles.mockFooter}>
                  <span className={styles.mockPriceLabel}>{tr("m1116")}</span>
                  <span className={styles.mockPriceVal}>{formattedPrice}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
