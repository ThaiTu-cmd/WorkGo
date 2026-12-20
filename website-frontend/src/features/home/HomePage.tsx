"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowRight, BadgeCheck, Code2, GraduationCap, LayoutGrid, Megaphone, MessageSquare, Palette, PenLine,
  Search, ShieldCheck, Sparkles, Truck, Wallet, Wrench, MapPin, type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { useSession } from "@/lib/session";
import { localizedPagePath } from "@/lib/routes";
import { takeHomeIntent, useSiteNav } from "@/components/layout/SiteNav";
import { useRootCategories, useServiceList } from "@/features/catalog/queries";
import { ServiceCard, ServiceCardSkeleton, ServiceGrid } from "@/features/catalog/ServiceCard";
import styles from "./HomePage.module.css";

// Bieu tuong theo slug danh muc trong catalog_db; danh muc moi dung bieu tuong chung.
const CATEGORY_ICONS: Record<string, LucideIcon> = {
  "thiet-ke-do-hoa": Palette,
  "lap-trinh-it": Code2,
  "viet-lach-dich-thuat": PenLine,
  "marketing-quang-cao": Megaphone,
  "sua-chua-bao-tri": Wrench,
  "ve-sinh-don-dep": Sparkles,
  "van-chuyen-giao-hang": Truck,
  "giao-duc-gia-su": GraduationCap,
  "graphics-design": Palette,
  "programming-tech": Code2,
  "writing-translation": PenLine,
  "digital-marketing": Megaphone,
  "home-services": Wrench,
  "lessons-tutoring": GraduationCap,
};

const POPULAR_FILTERS = { sort: "POPULAR", page: 0, size: 8 };

export interface HomePageProps {
  /** Route that "/": nguoi da dang nhap vao thang trang chu thi chuyen sang /services (giu hanh vi cu). */
  redirectSignedIn?: boolean;
}

export default function HomePage({ redirectSignedIn = false }: HomePageProps) {
  const t = useTranslations("home");
  const locale = useLocale();
  const router = useRouter();
  const session = useSession();
  const { navigate, openAuth } = useSiteNav();
  const checkedIntent = useRef(false);

  useEffect(() => {
    if (!redirectSignedIn || !session.ready || checkedIntent.current) return;
    checkedIntent.current = true;
    const intended = takeHomeIntent();
    if (session.signedIn && !intended) router.replace(localizedPagePath(locale, "catalog"));
  }, [redirectSignedIn, session.ready, session.signedIn, router, locale]);

  return (
    <div className={styles.page}>
      <Hero onSearch={(query) => navigate("catalog", { query })} />
      <TrustStrip />
      <Categories />
      <PopularServices />
      <HowItWorks />
      <section className="wg-container">
        <div className={styles.cta}>
          <div>
            <h2 className={styles.ctaTitle}>{t("ctaTitle")}</h2>
            <p className={styles.ctaText}>{t("ctaText")}</p>
          </div>
          <div className={styles.ctaActions}>
            {session.signedIn ? (
              <Button size="lg" variant="secondary" onClick={() => navigate(session.isProvider ? "my-services" : "provider-onboarding")}>
                {t(session.isProvider ? "ctaManage" : "ctaBecome")}
              </Button>
            ) : (
              <Button size="lg" variant="secondary" onClick={() => openAuth("register")}>{t("ctaJoin")}</Button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function Hero({ onSearch }: { onSearch: (query: string) => void }) {
  const t = useTranslations("home");
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const { data: roots } = useRootCategories();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSearch(query.trim());
  };

  return (
    <section className="wg-container">
      <div className={styles.hero}>
        <div className={styles.heroInner}>
          <h1 className={styles.heroTitle}>{t("heroTitle")}</h1>
          <p className={styles.heroText}>{t("heroText")}</p>
          <form id="hero-search" role="search" className={styles.heroSearch} onSubmit={submit}>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("searchPlaceholder")}
              aria-label={t("searchPlaceholder")}
              className={styles.heroInput}
            />
            <button type="submit" className={styles.heroButton} aria-label={t("searchButton")}>
              <Search size={20} />
            </button>
          </form>
          {roots && roots.length > 0 && (
            <div className={styles.heroChips}>
              <span className={styles.heroChipsLabel}>{t("popular")}</span>
              {roots.slice(0, 5).map((cat) => (
                <Link key={cat.categoryId} href={localizedPagePath(locale, "catalog", { category: cat.slug })} className={styles.heroChip}>
                  {cat.name}
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function TrustStrip() {
  const t = useTranslations("home");
  const items = [
    { icon: ShieldCheck, title: t("trustEscrowTitle"), text: t("trustEscrowText") },
    { icon: BadgeCheck, title: t("trustVerifiedTitle"), text: t("trustVerifiedText") },
    { icon: MapPin, title: t("trustOnsiteTitle"), text: t("trustOnsiteText") },
  ];
  return (
    <section className="wg-container" aria-label={t("trustAria")}>
      <ul className={styles.trust}>
        {items.map(({ icon: Icon, title, text }) => (
          <li key={title} className={styles.trustItem}>
            <span className={styles.trustIcon}><Icon size={22} aria-hidden="true" /></span>
            <span>
              <strong className={styles.trustTitle}>{title}</strong>
              <span className={styles.trustText}>{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SectionHead({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className={styles.sectionHead}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      {action}
    </div>
  );
}

function Categories() {
  const t = useTranslations("home");
  const locale = useLocale();
  const { data: roots, isPending, isError, error, refetch, isFetching } = useRootCategories();

  return (
    <section className={`wg-container ${styles.section}`}>
      <SectionHead title={t("categoriesTitle")} />
      {isPending ? (
        <div className={styles.catGrid}>
          {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} height={112} radius="var(--radius-lg-ui)" />)}
        </div>
      ) : isError ? (
        <ApiErrorState error={error} onRetry={() => refetch()} retrying={isFetching} size="inline" />
      ) : roots.length === 0 ? (
        <EmptyState size="inline" title={t("categoriesEmpty")} />
      ) : (
        <ul className={styles.catGrid}>
          {roots.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.slug] ?? LayoutGrid;
            return (
              <li key={cat.categoryId}>
                <Link href={localizedPagePath(locale, "catalog", { category: cat.slug })} className={styles.catTile}>
                  <Icon size={28} strokeWidth={1.6} className={styles.catIcon} aria-hidden="true" />
                  <span className={styles.catName}>{cat.name}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function PopularServices() {
  const t = useTranslations("home");
  const locale = useLocale();
  const { data, isPending, isError, error, refetch, isFetching } = useServiceList(POPULAR_FILTERS);
  const seeAll = (
    <Link href={localizedPagePath(locale, "catalog")} className={styles.seeAll}>
      {t("seeAll")} <ArrowRight size={16} aria-hidden="true" />
    </Link>
  );

  return (
    <section className={`wg-container ${styles.section}`}>
      <SectionHead title={t("popularTitle")} action={seeAll} />
      {isPending ? (
        <ServiceGrid busy>
          {Array.from({ length: 4 }, (_, i) => <ServiceCardSkeleton key={i} />)}
        </ServiceGrid>
      ) : isError ? (
        <ApiErrorState error={error} onRetry={() => refetch()} retrying={isFetching} size="inline" />
      ) : data.services.length === 0 ? (
        <EmptyState size="inline" title={t("popularEmpty")} description={t("popularEmptyText")} />
      ) : (
        <ServiceGrid>
          {data.services.map((service) => <ServiceCard key={service.serviceId} service={service} />)}
        </ServiceGrid>
      )}
    </section>
  );
}

function HowItWorks() {
  const t = useTranslations("home");
  const steps = [
    { icon: Search, title: t("step1Title"), text: t("step1Text") },
    { icon: MessageSquare, title: t("step2Title"), text: t("step2Text") },
    { icon: Wallet, title: t("step3Title"), text: t("step3Text") },
    { icon: BadgeCheck, title: t("step4Title"), text: t("step4Text") },
  ];
  return (
    <section className={`wg-container ${styles.section}`} id="how-it-works">
      <SectionHead title={t("howTitle")} />
      <ol className={styles.steps}>
        {steps.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className={styles.step}>
            <span className={styles.stepIcon}><Icon size={22} aria-hidden="true" /></span>
            <span className={styles.stepNumber}>{String(i + 1).padStart(2, "0")}</span>
            <h3 className={styles.stepTitle}>{title}</h3>
            <p className={styles.stepText}>{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
