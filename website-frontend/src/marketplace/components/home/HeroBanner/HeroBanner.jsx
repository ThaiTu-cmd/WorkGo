import { useTranslations } from "next-intl";
import React, { useCallback, useEffect, useRef, useState } from "react";
import SearchBar from "../../common/SearchBar/SearchBar";
import { ShieldCheck, Award, Zap } from "lucide-react";
import styles from "./HeroBanner.module.css";

function getVideoErrorDetails(video, extra = {}) {
  return {
    ...extra,
    currentSrc: video?.currentSrc || null,
    readyState: video?.readyState ?? null,
    networkState: video?.networkState ?? null,
    errorCode: video?.error?.code ?? null,
    errorMessage: video?.error?.message || null,
  };
}

export default function HeroBanner({
  onSearch
}) {
  const tr = useTranslations("misc");
  const [showVideo, setShowVideo] = useState(true);
  const videoRef = useRef(null);

  const disableVideo = useCallback((reason, detail) => {
    console.warn(`[HeroBanner] Hero background video disabled (${reason}). Falling back to static poster.`, detail);
    setShowVideo(false);
  }, []);

  // Ảnh nền tĩnh luôn hiện phía sau; video luôn cố gắng phát bất kể cài đặt
  // prefers-reduced-motion của OS và chỉ fallback về ảnh nền khi lỗi/bị chặn.
  useEffect(() => {
    const video = videoRef.current;
    if (!showVideo || !video) return;

    let cancelled = false;

    if (video.error) {
      disableVideo("media-error", getVideoErrorDetails(video));
      return;
    }

    video.defaultMuted = true;
    video.muted = true;

    const played = video.play();
    if (played && typeof played.catch === "function") {
      played.catch((error) => {
        if (cancelled) return;
        const details = getVideoErrorDetails(video, {
          errorName: error?.name || "UnknownError",
          errorReason: error?.message || String(error),
        });
        if (error?.name === "AbortError") {
          console.warn("[HeroBanner] Video play() was interrupted (AbortError); keeping video mounted.", details);
          return;
        }
        disableVideo("play-rejected", details);
      });
    }

    return () => {
      cancelled = true;
    };
  }, [showVideo, disableVideo]);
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
  return <section className={styles.heroSection} data-hero-video={showVideo ? "active" : "fallback"}>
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
        onError={(event) => disableVideo("video-error", getVideoErrorDetails(event.currentTarget))}
      >
        <source
          src="/hero-videos/workgo-pink-purple-waves-720.mp4"
          type="video/mp4"
          media="(max-width: 1440px)"
          onError={(event) => console.warn("[HeroBanner] 720p hero video source failed; trying 1080p fallback.", getVideoErrorDetails(videoRef.current, { source: event.currentTarget.src }))}
        />
        {/* Lỗi tải nguồn bắn ở <source> cuối, không bubble lên <video>. */}
        <source src="/hero-videos/workgo-pink-purple-waves.mp4" type="video/mp4" onError={(event) => disableVideo("source-error", getVideoErrorDetails(videoRef.current, { source: event.currentTarget.src }))} />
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
