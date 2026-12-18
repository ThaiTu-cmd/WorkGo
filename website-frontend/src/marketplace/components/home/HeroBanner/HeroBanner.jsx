import { useTranslations } from "next-intl";
import React, { useEffect, useRef, useState } from "react";
import SearchBar from "../../common/SearchBar/SearchBar";
import { ShieldCheck, Award, Zap } from "lucide-react";
import styles from "./HeroBanner.module.css";
export default function HeroBanner({
  onSearch
}) {
  const tr = useTranslations("misc");
  const [showVideo, setShowVideo] = useState(false);
  const videoRef = useRef(null);

  // Ảnh nền tĩnh luôn hiện; video chỉ phủ lên khi máy cho phép chuyển động.
  // Máy bật "giảm chuyển động" (Windows tắt Animation effects) hoặc chặn
  // autoplay (tiết kiệm pin) vẫn thấy ảnh nền thay vì nền trống.
  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncVideo = () => setShowVideo(!reducedMotion.matches);

    syncVideo();
    reducedMotion.addEventListener("change", syncVideo);
    return () => reducedMotion.removeEventListener("change", syncVideo);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!showVideo || !video) return;
    const played = video.play();
    if (played && typeof played.catch === "function") played.catch(() => setShowVideo(false));
  }, [showVideo]);
  const trendingTags = [{
    label: tr("m114"),
    query: tr("m114")
  }, {
    label: tr("m115"),
    query: tr("m115")
  }, {
    label: tr("m116"),
    query: tr("m116")
  }, {
    label: tr("m117"),
    query: tr("m117")
  }, {
    label: tr("m118"),
    query: tr("m118")
  }, {
    label: "Figma UI/UX",
    query: "Figma UI/UX"
  }];
  return <section className={styles.heroSection}>
      <div className={styles.heroPoster} aria-hidden="true" />
      {showVideo && <video
        ref={videoRef}
        className={styles.heroVideo}
        poster="/hero-videos/workgo-pink-purple-waves.jpg"
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        aria-hidden="true"
        onError={() => setShowVideo(false)}
      >
        <source src="/hero-videos/workgo-pink-purple-waves-720.mp4" type="video/mp4" media="(max-width: 1440px)" />
        {/* Lỗi tải nguồn bắn ở <source> cuối, không bubble lên <video>. */}
        <source src="/hero-videos/workgo-pink-purple-waves.mp4" type="video/mp4" onError={() => setShowVideo(false)} />
      </video>}
      <div className={`container ${styles.heroContainer}`}>
        <div className={styles.heroContent}>
          {/* Main Headline */}
          <h1 className={styles.headline}>{tr("m119")}</h1>

          {/* Subtitle */}
          <p className={styles.subtitle}>{tr("m120")}</p>

          {/* Central Search Component */}
          <div id="hero-search" className={styles.searchWrapper}>
            <SearchBar onSearch={onSearch} />
          </div>

          {/* Popular Trending Tags */}
          <div className={styles.trendingWrap}>
            <span className={styles.trendingLabel}>{tr("m121")}</span>
            <div className={styles.tagList}>
              {trendingTags.map((tag, idx) => <button key={idx} type="button" className={styles.tagBtn} onClick={() => onSearch && onSearch({
              keyword: tag.query,
              executionType: "ALL"
            })}>
                  {tag.label}
                </button>)}
            </div>
          </div>
        </div>

        {/* Value Trust Badges at bottom of Hero */}
        <div className={styles.trustBanner}>
          <div className={styles.trustItem}>
            <ShieldCheck size={22} className={styles.trustIcon} />
            <div className={styles.trustText}>
              <strong>{tr("m122")}</strong>
              <span>{tr("m123")}</span>
            </div>
          </div>

          <div className={styles.trustItem}>
            <Award size={22} className={styles.trustIcon} />
            <div className={styles.trustText}>
              <strong>{tr("m124")}</strong>
              <span>{tr("m125")}</span>
            </div>
          </div>

          <div className={styles.trustItem}>
            <Zap size={22} className={styles.trustIcon} />
            <div className={styles.trustText}>
              <strong>{tr("m126")}</strong>
              <span>{tr("m127")}</span>
            </div>
          </div>
        </div>
      </div>
    </section>;
}
