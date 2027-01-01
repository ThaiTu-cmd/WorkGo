"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowRight, BadgeCheck, ChevronLeft, ChevronRight, Code2, GraduationCap, LayoutGrid, Megaphone, MessageSquare, Palette, PenLine,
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
import { ServiceCard, ServiceCardSkeleton } from "@/features/catalog/ServiceCard";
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
  "on-site": MapPin,
  "tai-nha": MapPin,
  digital: LayoutGrid,
  online: LayoutGrid,
  "truc-tuyen": LayoutGrid,
  "graphics-design": Palette,
  "programming-tech": Code2,
  "writing-translation": PenLine,
  "digital-marketing": Megaphone,
  "home-services": Wrench,
  "lessons-tutoring": GraduationCap,
};

// Anh poster theo slug danh muc; slug la khong biet truoc thi dung theo ten.
const CATEGORY_IMAGES_BY_SLUG: Record<string, string> = {
  "on-site": "/home/cat-onsite.jpg",
  "tai-nha": "/home/cat-onsite.jpg",
  digital: "/home/cat-digital.jpg",
  online: "/home/cat-digital.jpg",
  "truc-tuyen": "/home/cat-digital.jpg",
  "thiet-ke-do-hoa": "/home/cat-design.jpg",
  "graphics-design": "/home/cat-design.jpg",
  "lap-trinh-it": "/home/cat-it.jpg",
  "programming-tech": "/home/cat-it.jpg",
  "viet-lach-dich-thuat": "/home/cat-writing.jpg",
  "writing-translation": "/home/cat-writing.jpg",
  "marketing-quang-cao": "/home/cat-marketing.jpg",
  "digital-marketing": "/home/cat-marketing.jpg",
  "sua-chua-bao-tri": "/home/cat-repair.jpg",
  "home-services": "/home/cat-repair.jpg",
  "ve-sinh-don-dep": "/home/cat-cleaning.jpg",
  cleaning: "/home/cat-cleaning.jpg",
  "van-chuyen-giao-hang": "/home/cat-delivery.jpg",
  delivery: "/home/cat-delivery.jpg",
  "giao-duc-gia-su": "/home/cat-tutoring.jpg",
  "lessons-tutoring": "/home/cat-tutoring.jpg",
};

const CATEGORY_IMAGES_BY_NAME: Record<string, string> = {
  "ON SITE": "/home/cat-onsite.jpg",
  DIGITAL: "/home/cat-digital.jpg",
};

const STEP_IMAGES = [
  "/home/step-search.jpg",
  "/home/step-chat.jpg",
  "/home/step-pay.jpg",
  "/home/step-review.jpg",
];

const TINTS = [styles.tintSand, styles.tintBlue, styles.tintRose, styles.tintGreen, styles.tintSage];
const STEP_TINTS = [styles.tintGreen, styles.tintSand, styles.tintBlue, styles.tintRose];

function categoryIcon(cat: { slug: string; name: string }): LucideIcon {
  return CATEGORY_ICONS[cat.slug] ?? (cat.name === "ON SITE" ? MapPin : LayoutGrid);
}

function categoryImage(cat: { slug: string; name: string }): string | undefined {
  return CATEGORY_IMAGES_BY_SLUG[cat.slug] ?? CATEGORY_IMAGES_BY_NAME[cat.name];
}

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
          <span className={styles.ctaRingA} aria-hidden="true" />
          <span className={styles.ctaRingB} aria-hidden="true" />
          <span className={styles.ctaDot} aria-hidden="true" />
          <div>
            <h2 className={styles.ctaTitle}>{t("ctaTitle")}</h2>
            <p className={styles.ctaText}>{t("ctaText")}</p>
          </div>
          <div className={styles.ctaActions}>
            {session.signedIn ? (
              <Button size="lg" variant="secondary" className={styles.ctaBtn} onClick={() => navigate(session.isProvider ? "my-services" : "provider-onboarding")}>
                {t(session.isProvider ? "ctaManage" : "ctaBecome")}
              </Button>
            ) : (
              <Button size="lg" variant="secondary" className={styles.ctaBtn} onClick={() => openAuth("register")}>{t("ctaJoin")}</Button>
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
      <div className={styles.heroPanel}>
        <figure className={styles.heroBg} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element -- poster tinh, khong can toi uu bang next/image */}
          <img src="/home/hero-poster.avif" alt="" width={740} height={493} />
        </figure>
        <div className={styles.heroShade} aria-hidden="true" />
        <div className={styles.heroContent}>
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
              <Search size={20} aria-hidden="true" />
              <span className={styles.heroButtonLabel}>{t("searchButton")}</span>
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
        {roots && roots.length > 0 && (
          <div className={styles.heroMarquee} aria-hidden="true">
            <div className={styles.marqueeTrack}>
              {[0, 1].map((copy) => (
                <div className={styles.marqueeGroup} key={copy}>
                  {roots.slice(0, 5).map((cat) => {
                    const Icon = categoryIcon(cat);
                    return (
                      <span className={styles.miniTile} key={`${copy}-${cat.categoryId}`}>
                        <span className={styles.miniIcon}>
                          <Icon size={19} aria-hidden="true" />
                        </span>
                        {cat.name}
                      </span>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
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
    <section className={`wg-container ${styles.trust}`} aria-label={t("trustAria")}>
      <ul className={styles.trustList}>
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

function SectionHead({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className={styles.sectionHead}>
      <div>
        <h2 className={styles.sectionTitle}>{title}</h2>
        {sub && <p className={styles.sectionSub}>{sub}</p>}
      </div>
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
          {roots.map((cat, i) => {
            const Icon = categoryIcon(cat);
            const image = categoryImage(cat);
            return (
              <li key={cat.categoryId}>
                <Link href={localizedPagePath(locale, "catalog", { category: cat.slug })} className={styles.catTile}>
                  <span
                    className={`${styles.catPoster} ${TINTS[i % TINTS.length]}`}
                    aria-hidden="true"
                    style={image ? { backgroundImage: `url(${image})` } : undefined}
                  >
                    <span className={styles.catPosterRing} />
                    <span className={styles.catPosterDot} />
                    <span className={styles.catPosterIcon}>
                      <Icon size={26} aria-hidden="true" />
                    </span>
                  </span>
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
  const railRef = useRef<HTMLUListElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const [railPaused, setRailPaused] = useState(false);
  const [railAtStart, setRailAtStart] = useState(true);
  const [railAtEnd, setRailAtEnd] = useState(false);

  const syncRail = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setRailAtStart(el.scrollLeft <= 4);
    setRailAtEnd(max <= 4 || el.scrollLeft >= max - 4);
    if (fillRef.current && el.scrollWidth > 0) {
      const pct = Math.max(0.12, Math.min(1, (el.scrollLeft + el.clientWidth) / el.scrollWidth));
      fillRef.current.style.transform = `scaleX(${pct})`;
    }
  }, []);

  useEffect(() => {
    syncRail();
  }, [data, syncRail]);

  useEffect(() => {
    if (railPaused) return undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const timer = window.setInterval(() => {
      const el = railRef.current;
      if (!el) return;
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 4) return;
      if (el.scrollLeft >= max - 4) {
        el.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        const first = el.children[0] as HTMLElement | undefined;
        const step = first ? first.offsetWidth + 20 : el.clientWidth * 0.32;
        el.scrollBy({ left: step, behavior: "smooth" });
      }
    }, 3600);
    return () => window.clearInterval(timer);
  }, [railPaused, data]);

  const scrollRail = (dir: 1 | -1) => {
    const el = railRef.current;
    if (!el) return;
    setRailPaused(true);
    const first = el.children[0] as HTMLElement | undefined;
    const step = first ? first.offsetWidth + 20 : el.clientWidth * 0.32;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * step, behavior: reduced ? "auto" : "smooth" });
  };

  const seeAll = (
    <Link href={localizedPagePath(locale, "catalog")} className={styles.seeAll}>
      {t("seeAll")} <ArrowRight size={16} aria-hidden="true" />
    </Link>
  );

  const headAction = (
    <div className={styles.headActions}>
      {seeAll}
      <div className={styles.railBtns}>
        <button
          type="button"
          className={styles.railBtn}
          aria-label={t("railPrev")}
          disabled={railAtStart || !data?.services.length}
          onClick={() => scrollRail(-1)}
        >
          <ChevronLeft size={19} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.railBtn}
          aria-label={t("railNext")}
          disabled={railAtEnd || !data?.services.length}
          onClick={() => scrollRail(1)}
        >
          <ChevronRight size={19} aria-hidden="true" />
        </button>
      </div>
    </div>
  );

  return (
    <section className={`wg-container ${styles.section}`}>
      <SectionHead title={t("popularTitle")} action={headAction} />
      {isPending ? (
        <ul className={styles.rail} aria-busy="true">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className={styles.railItem}>
              <ServiceCardSkeleton />
            </li>
          ))}
        </ul>
      ) : isError ? (
        <ApiErrorState error={error} onRetry={() => refetch()} retrying={isFetching} size="inline" />
      ) : data.services.length === 0 ? (
        <EmptyState size="inline" title={t("popularEmpty")} description={t("popularEmptyText")} />
      ) : (
        <>
          <ul
            className={styles.rail}
            ref={railRef}
            onScroll={syncRail}
            onPointerEnter={() => setRailPaused(true)}
            onPointerLeave={() => setRailPaused(false)}
            onPointerDown={() => setRailPaused(true)}
            onFocus={() => setRailPaused(true)}
            onBlur={() => setRailPaused(false)}
          >
            {data.services.map((service) => (
              <li key={service.serviceId} className={styles.railItem}>
                <ServiceCard service={service} />
              </li>
            ))}
          </ul>
          <div className={styles.railProgress} aria-hidden="true">
            <div className={styles.railProgressFill} ref={fillRef} />
          </div>
        </>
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
          <li key={title} className={styles.stepCard}>
            <span
              className={`${styles.stepPoster} ${STEP_TINTS[i % STEP_TINTS.length]}`}
              aria-hidden="true"
              style={{ backgroundImage: `url(${STEP_IMAGES[i % STEP_IMAGES.length]})` }}
            >
              <span className={styles.stepNum}>{String(i + 1).padStart(2, "0")}</span>
              <span className={styles.stepIcon}>
                <Icon size={22} aria-hidden="true" />
              </span>
            </span>
            <h3 className={styles.stepTitle}>{title}</h3>
            <p className={styles.stepText}>{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
