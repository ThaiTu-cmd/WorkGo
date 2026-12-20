import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import clsx from "clsx";
import { Badge } from "@/components/ui";
import { routing } from "@/i18n/routing";
import { localizedPagePath } from "@/lib/routes";
import {
  HELP_SLUGS,
  isHelpSlug,
  isRemovedHelpSlug,
  type HelpPageContent,
} from "@/features/help/content";
import FaqSection from "@/features/help/FaqSection";
import ContactForm from "@/features/help/ContactForm";
import styles from "@/features/help/HelpPage.module.css";

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => HELP_SLUGS.map((slug) => ({ locale, slug })));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  const safeLocale = routing.locales.includes(locale as "vi" | "en") ? locale : routing.defaultLocale;
  const publicTr = await getTranslations({ locale: safeLocale, namespace: "publicInfo" });
  const targetSlug = isRemovedHelpSlug(slug) ? "about" : isHelpSlug(slug) ? slug : null;
  if (!targetSlug) return { title: "WorkGo" };
  const content = publicTr.raw(targetSlug) as HelpPageContent;
  return {
    title: `${content.title} — WorkGo`,
    description: content.subtitle,
  };
}

export default async function HelpPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  const safeLocale = routing.locales.includes(locale as "vi" | "en") ? locale : routing.defaultLocale;

  if (isRemovedHelpSlug(slug)) {
    redirect(`/${safeLocale}/help/about`);
  }
  if (!isHelpSlug(slug)) {
    notFound();
  }

  setRequestLocale(safeLocale);
  const t = await getTranslations({ locale: safeLocale, namespace: "help" });
  const publicTr = await getTranslations({ locale: safeLocale, namespace: "publicInfo" });
  const content = publicTr.raw(slug) as HelpPageContent;

  return (
    <div className={clsx("wg-container", styles.page)}>
      <div className={styles.inner}>
        <nav className={styles.breadcrumb} aria-label={t("breadcrumbNav")}>
          <Link href={`/${safeLocale}`} className={styles.breadcrumbLink}>{t("backHome")}</Link>
          <span aria-hidden="true">/</span>
          <span>{t("label")}</span>
          <span aria-hidden="true">/</span>
          <span className={styles.breadcrumbCurrent}>{content.title}</span>
        </nav>

        <header className={styles.header}>
          <h1 className={styles.title}>{content.title}</h1>
          {content.subtitle && <p className={styles.subtitle}>{content.subtitle}</p>}
          {content.updatedAt && (
            <div className={styles.metaRow}>
              <Badge tone="neutral">{t("updatedAt", { date: content.updatedAt })}</Badge>
            </div>
          )}
        </header>

        {content.kind === "article" && (
          <article className={styles.articleLayout}>
            {content.sections?.map((sec) => (
              <section key={sec.heading} className={styles.section}>
                <h2 className={styles.sectionHeading}>{sec.heading}</h2>
                {sec.body.map((paragraph, idx) => (
                  <p key={idx} className={styles.paragraph}>{paragraph}</p>
                ))}
                {sec.bullets && (
                  <ul className={styles.bulletList}>
                    {sec.bullets.map((bullet, idx) => (
                      <li key={idx}>{bullet}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}

            {content.ctas && content.ctas.length > 0 && (
              <div className={styles.ctaRow}>
                {content.ctas.map((cta) => (
                  <Link
                    key={`${cta.page}-${cta.label}`}
                    href={localizedPagePath(safeLocale, cta.page)}
                    className={clsx(
                      styles.linkButton,
                      cta.variant === "primary" ? styles.linkDark : styles.linkSecondary,
                    )}
                  >
                    {cta.label}
                  </Link>
                ))}
              </div>
            )}
          </article>
        )}

        {content.kind === "faq" && <FaqSection groups={content.groups ?? []} />}

        {content.kind === "contact" && (
          <ContactForm topics={content.topics ?? []} channels={content.channels ?? []} />
        )}

        {content.disclaimer && (
          <div className={styles.disclaimer}>
            <p>{content.disclaimer}</p>
          </div>
        )}

        <div className={styles.bottomNav}>
          <span className={styles.bottomNavText}>{t("needMoreHelp")}</span>
          <div className={styles.bottomNavActions}>
            <Link href={`/${safeLocale}`} className={clsx(styles.linkButton, styles.linkSecondary)}>
              {t("backHome")}
            </Link>
            <Link href={`/${safeLocale}/services`} className={clsx(styles.linkButton, styles.linkPrimary)}>
              {t("exploreServices")}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
