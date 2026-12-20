"use client";

import Link from "next/link";
import clsx from "clsx";
import { useLocale, useTranslations } from "next-intl";
import { BadgeCheck, Heart, Star } from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatRating, formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import type { ServiceCardData } from "./types";
import styles from "./ServiceCard.module.css";

export interface ServiceCardProps {
  service: ServiceCardData;
  /** Co thi hien nut tim o goc anh (trang Da luu, ...). */
  saved?: boolean;
  onToggleSave?: (service: ServiceCardData) => void;
  savePending?: boolean;
}

/** Thẻ dich vu kieu Fiverr: anh 3:2 bo goc, nguoi ban, tieu de 2 dong, danh gia, "Tu ... ₫". */
export function ServiceCard({ service, saved, onToggleSave, savePending }: ServiceCardProps) {
  const t = useTranslations("shop");
  const locale = useLocale();
  const href = localizedPagePath(locale, "detail", { serviceId: service.serviceId });

  return (
    <article className={styles.card}>
      <div className={styles.media}>
        <Link href={href} className={styles.imageLink} tabIndex={-1} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element -- anh tu catalog-service hoac data URI */}
          <img src={service.coverImage} alt="" className={styles.image} loading="lazy" />
        </Link>
        <span className={styles.typeTag}>{t(service.executionType === "ONSITE" ? "typeOnsite" : "typeOnline")}</span>
        {onToggleSave && (
          <button
            type="button"
            className={clsx(styles.save, saved && styles.saved)}
            aria-pressed={!!saved}
            aria-label={saved ? t("unsave") : t("save")}
            disabled={savePending}
            onClick={() => onToggleSave(service)}
          >
            <Heart size={18} fill={saved ? "currentColor" : "none"} />
          </button>
        )}
      </div>

      <div className={styles.body}>
        <div className={styles.seller}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={service.provider.avatar} alt="" className={styles.avatar} />
          <span className={styles.sellerName}>{service.provider.name}</span>
          {service.provider.isVerified && (
            <BadgeCheck size={15} className={styles.verified} aria-label={t("verified")} />
          )}
        </div>

        <h3 className={styles.title}>
          <Link href={href} className={styles.titleLink}>{service.title}</Link>
        </h3>

        <p className={styles.rating}>
          {service.reviewCount > 0 ? (
            <>
              <Star size={14} className={styles.star} fill="currentColor" aria-hidden="true" />
              <strong>{formatRating(service.avgRating)}</strong>
              <span className={styles.muted}>({service.reviewCount})</span>
            </>
          ) : (
            <span className={styles.muted}>{t("noReviews")}</span>
          )}
        </p>

        <p className={styles.price}>
          <span className={styles.muted}>{t("from")}</span> <strong>{formatVnd(service.basePrice, locale)}</strong>
        </p>
      </div>
    </article>
  );
}

export function ServiceCardSkeleton() {
  return (
    <div className={styles.card} aria-hidden="true">
      <Skeleton className={styles.skeletonMedia} height="auto" radius="var(--radius-lg-ui)" />
      <div className={styles.body}>
        <div className={styles.seller}>
          <Skeleton circle width={24} height={24} />
          <Skeleton width={96} height={12} />
        </div>
        <Skeleton height={14} />
        <Skeleton height={14} width="70%" />
        <Skeleton height={12} width={60} />
        <Skeleton height={16} width={110} />
      </div>
    </div>
  );
}

/** Luoi thẻ: 4 cot desktop, 3 tablet, 2 nho, 1 cot dien thoai. */
export function ServiceGrid({ children, busy, className }: { children: React.ReactNode; busy?: boolean; className?: string }) {
  return (
    <div className={clsx(styles.grid, busy && styles.gridBusy, className)} aria-busy={busy || undefined}>
      {children}
    </div>
  );
}
