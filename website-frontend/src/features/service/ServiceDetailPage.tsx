"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import {
  BadgeCheck, CalendarClock, Check, ChevronDown, ChevronRight, Clock, Flag, Heart, MapPin, MessageSquare,
  RotateCcw, Share2, ShieldCheck, Star,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Skeleton, SkeletonText } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import PrivateAttachments from "@/components/common/PrivateAttachments";
import { handOffChat, useSiteNav } from "@/components/layout/SiteNav";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { classifyApiError } from "@/lib/api/errors";
import { formatDateTime, formatRating, formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { availabilityApi } from "@/marketplace/api/availabilityApi";
import { isOrderable } from "@/marketplace/api/orderApi";
import { trustApi } from "@/marketplace/api/trustApi";
import { pageItems } from "@/marketplace/api/adapters";
import { useServiceDetail } from "@/features/catalog/queries";
import { useIsSaved, useToggleSaved } from "@/features/catalog/saved";
import type { ServiceDetailData } from "@/features/catalog/types";
import { checkoutHref } from "@/features/checkout/checkoutLink";
import { ServiceGallery } from "./ServiceGallery";
import styles from "./ServiceDetailPage.module.css";

type Slot = { bookingSlotId: string; startedAt: string; endAt: string; status: string };

export default function ServiceDetailPage({ serviceId }: { serviceId: string }) {
  const t = useTranslations("serviceDetail");
  const locale = useLocale();
  const { data: service, isPending, isError, error, refetch, isFetching } = useServiceDetail(serviceId);

  if (isPending) return <DetailSkeleton />;
  if (isError) {
    const notFound = ["notFound", "validation"].includes(classifyApiError(error).kind);
    return (
      <div className="wg-container">
        {notFound ? (
          <EmptyState
            title={t("notFoundTitle")}
            description={t("notFoundText")}
            action={<Button asChild variant="secondary"><Link href={localizedPagePath(locale, "catalog")}>{t("browseServices")}</Link></Button>}
          />
        ) : (
          <ApiErrorState error={error} onRetry={() => refetch()} retrying={isFetching} />
        )}
      </div>
    );
  }
  return <ServiceDetailView service={service} />;
}

function ServiceDetailView({ service }: { service: ServiceDetailData }) {
  const t = useTranslations("serviceDetail");
  const locale = useLocale();
  const router = useRouter();
  const toast = useToast();
  const session = useSession();
  const { navigate, openAuth } = useSiteNav();
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [reportOpen, setReportOpen] = useState(false);

  const pkg = service.packages[0];
  const orderable = isOrderable(service.executionType) && !!pkg;
  const isOnsite = service.executionType === "ONSITE";
  const selectedAddons = service.addons.filter((a) => addonIds.includes(a.id));
  const total = (pkg?.price ?? service.basePrice) + selectedAddons.reduce((sum, a) => sum + a.price, 0);

  const toggleAddon = (id: string) => setAddonIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const order = () => {
    const url = checkoutHref(locale, service.serviceId, selectedAddons.map((a) => a.id));
    if (!session.signedIn) openAuth("login", url);
    else router.push(url);
  };

  const contact = () => {
    if (!service.providerId) return;
    handOffChat({
      providerId: service.providerId,
      participantName: service.provider.name,
      participantRole: "PROVIDER",
      context: { type: "service", id: service.serviceId, title: service.title },
    });
    navigate("messages");
  };

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.show({ tone: "success", message: t("linkCopied") });
    } catch {
      toast.show({ tone: "warning", message: t("copyFailed") });
    }
  };

  const category = service.categoryName;
  const categoryHref = localizedPagePath(locale, "catalog", { category: service.categorySlug ?? undefined });

  return (
    <div className={clsx("wg-container", styles.page)}>
      <nav className={styles.breadcrumb} aria-label={t("breadcrumb")}>
        <Link href={`/${locale}`}>{t("home")}</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <Link href={localizedPagePath(locale, "catalog")}>{t("allServices")}</Link>
        {service.categorySlug && (
          <>
            <ChevronRight size={14} aria-hidden="true" />
            <Link href={categoryHref}>{category}</Link>
          </>
        )}
      </nav>

      <div className={styles.layout}>
        <div className={styles.main}>
          <header className={styles.head}>
            <div className={styles.headTop}>
              <Badge tone={isOnsite ? "warning" : "info"} icon={isOnsite ? <MapPin /> : undefined}>
                {t(isOnsite ? "typeOnsite" : "typeOnline")}
              </Badge>
              <div className={styles.actions}>
                <SaveButton serviceId={service.serviceId} />
                <Button variant="ghost" size="sm" leftIcon={<Share2 size={16} />} onClick={share}>{t("share")}</Button>
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={<Flag size={16} />}
                  onClick={() => (session.signedIn ? setReportOpen(true) : openAuth("login"))}
                >
                  {t("report")}
                </Button>
              </div>
            </div>
            <h1 className={styles.title}>{service.title}</h1>
            <SellerLine service={service} />
          </header>

          <ServiceGallery media={service.mediaList} title={service.title} />

          {/* Dien thoai: khung dat hang hien ngay sau anh */}
          <div className={styles.mobileOrder}>
            <OrderBox service={service} addonIds={addonIds} onToggleAddon={toggleAddon} total={total} orderable={orderable} onOrder={order} onContact={contact} />
          </div>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>{t("about")}</h2>
            {service.description ? (
              <div className={styles.description}>
                {service.description.split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}
              </div>
            ) : (
              <p className={styles.muted}>{t("noDescription")}</p>
            )}
          </section>

          {isOnsite && <OnsiteSlots serviceId={service.serviceId} />}

          <SellerCard service={service} onContact={contact} onOpenProfile={() => navigate("provider-profile", { providerId: service.providerId })} />

          {service.faqs.length > 0 && (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>{t("faq")}</h2>
              <div className={styles.faqList}>
                {service.faqs.map((faq, i) => (
                  <details key={i} className={styles.faq}>
                    <summary className={styles.faqQ}>
                      {faq.q}
                      <ChevronDown size={18} className={styles.faqIcon} aria-hidden="true" />
                    </summary>
                    <p className={styles.faqA}>{faq.a}</p>
                  </details>
                ))}
              </div>
            </section>
          )}

          <Reviews service={service} />
        </div>

        <aside className={styles.aside} aria-label={t("orderBox")}>
          <div className={styles.sticky}>
            <OrderBox service={service} addonIds={addonIds} onToggleAddon={toggleAddon} total={total} orderable={orderable} onOrder={order} onContact={contact} />
          </div>
        </aside>
      </div>

      {/* Thanh dat hang dinh duoi man hinh tren dien thoai */}
      {orderable && (
        <div className={styles.bottomBar} data-bottom-bar>
          <div>
            <span className={styles.bottomLabel}>{t("total")}</span>
            <strong className={styles.bottomTotal}>{formatVnd(total, locale)}</strong>
          </div>
          <Button onClick={order}>{t("continue")}</Button>
        </div>
      )}

      <ReportModal open={reportOpen} onOpenChange={setReportOpen} serviceId={service.serviceId} />
    </div>
  );
}

function SellerLine({ service }: { service: ServiceDetailData }) {
  const t = useTranslations("serviceDetail");
  return (
    <div className={styles.sellerLine}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={service.provider.avatar} alt="" className={styles.avatarSm} />
      <strong>{service.provider.name}</strong>
      {service.provider.isVerified && <BadgeCheck size={16} className={styles.verified} aria-label={t("verified")} />}
      <span className={styles.dot} aria-hidden="true" />
      {service.avgRating != null ? (
        <span className={styles.ratingInline}>
          <Star size={15} fill="currentColor" aria-hidden="true" />
          <strong>{formatRating(service.avgRating)}</strong>
          <span className={styles.muted}>({t("reviewCount", { count: service.reviewCount })})</span>
        </span>
      ) : (
        <span className={styles.muted}>{t("noReviews")}</span>
      )}
      {service.orderCount > 0 && (
        <>
          <span className={styles.dot} aria-hidden="true" />
          <span className={styles.muted}>{t("orderCount", { count: service.orderCount })}</span>
        </>
      )}
    </div>
  );
}

function SaveButton({ serviceId }: { serviceId: string }) {
  const t = useTranslations("serviceDetail");
  const session = useSession();
  const { openAuth } = useSiteNav();
  const toast = useToast();
  const { data: saved = false } = useIsSaved(serviceId);
  const toggle = useToggleSaved();
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-pressed={saved}
      loading={toggle.isPending}
      leftIcon={<Heart size={16} fill={saved ? "currentColor" : "none"} className={saved ? styles.heartOn : undefined} />}
      onClick={() => {
        if (!session.signedIn) return openAuth("login");
        toggle.mutate(
          { serviceId, saved: !saved },
          { onSuccess: (now) => toast.show({ tone: "success", message: t(now ? "savedToast" : "unsavedToast") }) },
        );
      }}
    >
      {t(saved ? "saved" : "save")}
    </Button>
  );
}

interface OrderBoxProps {
  service: ServiceDetailData;
  addonIds: string[];
  onToggleAddon: (id: string) => void;
  total: number;
  orderable: boolean;
  onOrder: () => void;
  onContact: () => void;
}

function OrderBox({ service, addonIds, onToggleAddon, total, orderable, onOrder, onContact }: OrderBoxProps) {
  const t = useTranslations("serviceDetail");
  const locale = useLocale();
  const pkg = service.packages[0];

  return (
    <Card padding="lg" className={styles.orderBox}>
      {pkg ? (
        <>
          <div className={styles.priceRow}>
            <span className={styles.pkgName}>{t("price")}</span>
            <strong className={styles.price}>{formatVnd(pkg.price, locale)}</strong>
          </div>
          {pkg.description && <p className={styles.pkgDesc}>{pkg.description}</p>}
          <ul className={styles.pkgMeta}>
            <li>
              <Clock size={16} aria-hidden="true" />
              {pkg.durationMinute ? t("duration", { p0: pkg.durationMinute }) : t("delivery", { count: pkg.deliveryDays ?? 0 })}
            </li>
            {service.executionType !== "ONSITE" && (
              <li><RotateCcw size={16} aria-hidden="true" />{t("revisions", { count: pkg.revisionLimit })}</li>
            )}
          </ul>

          {service.addons.length > 0 && (
            <fieldset className={styles.addons}>
              <legend className={styles.addonsTitle}>{t("addons")}</legend>
              {service.addons.map((addon) => {
                const checked = addonIds.includes(addon.id);
                return (
                  <label key={addon.id} className={clsx(styles.addon, checked && styles.addonOn)}>
                    <input type="checkbox" checked={checked} onChange={() => onToggleAddon(addon.id)} className={styles.addonInput} />
                    <span className={styles.addonBox} aria-hidden="true">{checked && <Check size={14} />}</span>
                    <span className={styles.addonText}>
                      <span>{addon.name}</span>
                      {addon.description && <small className={styles.muted}>{addon.description}</small>}
                    </span>
                    <span className={styles.addonPrice}>+{formatVnd(addon.price, locale)}</span>
                  </label>
                );
              })}
            </fieldset>
          )}

          <div className={styles.totalRow}>
            <span>{t("total")}</span>
            <strong>{formatVnd(total, locale)}</strong>
          </div>
          {orderable ? (
            <Button size="lg" fullWidth onClick={onOrder}>{t("continueWith", { p0: formatVnd(total, locale) })}</Button>
          ) : (
            <p className={styles.notice} role="note">{t("notOrderable")}</p>
          )}
        </>
      ) : (
        <p className={styles.notice} role="note">{t("noPackage")}</p>
      )}
      <Button variant="secondary" fullWidth leftIcon={<MessageSquare size={16} />} onClick={onContact}>{t("contact")}</Button>
      <p className={styles.escrow}>
        <ShieldCheck size={18} aria-hidden="true" />
        <span>{t("escrowNote")}</span>
      </p>
    </Card>
  );
}

function OnsiteSlots({ serviceId }: { serviceId: string }) {
  const t = useTranslations("serviceDetail");
  const locale = useLocale();
  const { data, isPending, isError } = useQuery({
    queryKey: ["catalog", "slots", serviceId],
    // Chi giu khung con trong va chua bat dau, gan nhat truoc.
    queryFn: async () => {
      const now = Date.now();
      return (pageItems(await availabilityApi.getSlots(serviceId, 0, 100)) as Slot[])
        .filter((s) => s.status === "AVAILABLE" && Date.parse(s.startedAt) > now)
        .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
    },
    meta: { silent: true },
  });
  const upcoming = data ?? [];

  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}><CalendarClock size={20} aria-hidden="true" />{t("slotsTitle")}</h2>
      {isPending ? (
        <div className={styles.slots}>{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} height={56} radius="var(--radius-md-ui)" />)}</div>
      ) : isError ? (
        <p className={styles.muted}>{t("slotsError")}</p>
      ) : upcoming.length === 0 ? (
        <p className={styles.muted}>{t("slotsEmpty")}</p>
      ) : (
        <>
          <p className={styles.muted}>{t("slotsHint", { count: upcoming.length })}</p>
          <ul className={styles.slots}>
            {upcoming.slice(0, 8).map((s) => (
              <li key={s.bookingSlotId} className={styles.slot}>
                <strong>{formatDateTime(s.startedAt, locale)}</strong>
                <span className={styles.muted}>→ {formatDateTime(s.endAt, locale).split(" ").slice(-1)[0] ?? ""}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function SellerCard({ service, onContact, onOpenProfile }: { service: ServiceDetailData; onContact: () => void; onOpenProfile: () => void }) {
  const t = useTranslations("serviceDetail");
  const p = service.provider;
  const stats = [
    p.ratingAvg != null && p.ratingCount ? { label: t("statRating"), value: `${formatRating(p.ratingAvg)} (${p.ratingCount})` } : null,
    p.completedOrderCount != null ? { label: t("statOrders"), value: String(p.completedOrderCount) } : null,
    service.memberSince ? { label: t("statSince"), value: String(service.memberSince) } : null,
    p.serviceArea ? { label: t("statArea"), value: p.serviceArea } : null,
    p.yearsOfExperience != null ? { label: t("statExperience"), value: t("years", { count: p.yearsOfExperience }) } : null,
  ].filter(Boolean) as { label: string; value: string }[];

  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>{t("aboutSeller")}</h2>
      <div className={styles.seller}>
        <div className={styles.sellerTop}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.avatar} alt="" className={styles.avatarLg} />
          <div className={styles.sellerInfo}>
            <p className={styles.sellerName}>
              {p.name}
              {p.isVerified && <BadgeCheck size={18} className={styles.verified} aria-label={t("verified")} />}
            </p>
            {p.headline && <p className={styles.muted}>{p.headline}</p>}
            <div className={styles.sellerActions}>
              <Button variant="secondary" size="sm" onClick={onContact}>{t("contact")}</Button>
              {service.providerId && <Button variant="ghost" size="sm" onClick={onOpenProfile}>{t("viewProfile")}</Button>}
            </div>
          </div>
        </div>
        {stats.length > 0 && (
          <dl className={styles.stats}>
            {stats.map((s) => (
              <div key={s.label}>
                <dt>{s.label}</dt>
                <dd>{s.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {p.bio && <p className={styles.bio}>{p.bio}</p>}
      </div>
    </section>
  );
}

function Reviews({ service }: { service: ServiceDetailData }) {
  const t = useTranslations("serviceDetail");
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>
        {t("reviews")}
        {service.avgRating != null && (
          <span className={styles.ratingInline}>
            <Star size={18} fill="currentColor" aria-hidden="true" />
            {formatRating(service.avgRating)}
            <span className={styles.muted}>({t("reviewCount", { count: service.reviewCount })})</span>
          </span>
        )}
      </h2>
      {service.reviews.length === 0 ? (
        <p className={styles.muted}>{t("noReviewsText")}</p>
      ) : (
        <ul className={styles.reviewList}>
          {service.reviews.map((r) => (
            <li key={r.id} className={styles.review}>
              <div className={styles.reviewHead}>
                <span className={styles.stars} aria-label={t("starsLabel", { p0: r.rating })}>
                  {Array.from({ length: 5 }, (_, i) => (
                    <Star key={i} size={14} fill={i < r.rating ? "currentColor" : "none"} aria-hidden="true" />
                  ))}
                </span>
                <span className={styles.muted}>{t("customer")} · {r.date}</span>
              </div>
              {r.comment && <p className={styles.reviewText}>{r.comment}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ReportModal({ open, onOpenChange, serviceId }: { open: boolean; onOpenChange: (v: boolean) => void; serviceId: string }) {
  const t = useTranslations("serviceDetail");
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [reportId, setReportId] = useState("");

  const submit = async () => {
    if (!reason.trim() || busy) return;
    setBusy(true);
    try {
      const res = await trustApi.submitReport({ targetType: "SERVICE", targetId: serviceId, reason: reason.trim() });
      const id = res?.result?.reportId;
      if (!id) throw new Error("no report id");
      setReportId(id);
      toast.show({ tone: "success", message: t("reportSent") });
    } catch (err) {
      const message = (err as { serverMessage?: string })?.serverMessage;
      toast.show({ tone: "danger", message: message || t("reportFailed") });
    } finally {
      setBusy(false);
    }
  };

  const close = (v: boolean) => {
    onOpenChange(v);
    if (!v) { setReason(""); setReportId(""); }
  };

  return (
    <Modal
      open={open}
      onOpenChange={close}
      title={t("reportTitle")}
      description={reportId ? t("reportEvidence") : t("reportDescription")}
      dismissible={!busy}
      footer={reportId ? (
        <Button onClick={() => close(false)}>{t("done")}</Button>
      ) : (
        <>
          <Button variant="secondary" onClick={() => close(false)} disabled={busy}>{t("cancel")}</Button>
          <Button variant="danger" onClick={submit} loading={busy} disabled={!reason.trim()}>{t("reportSubmit")}</Button>
        </>
      )}
    >
      {reportId ? (
        <PrivateAttachments kind="report" id={reportId} />
      ) : (
        <Textarea label={t("reportReason")} value={reason} maxLength={150} onChange={(e) => setReason(e.target.value)} hint={`${reason.length}/150`} />
      )}
    </Modal>
  );
}

function DetailSkeleton() {
  return (
    <div className={clsx("wg-container", styles.page)} aria-busy="true">
      <Skeleton width={260} height={14} />
      <div className={styles.layout}>
        <div className={styles.main}>
          <Skeleton height={36} width="80%" />
          <Skeleton height={16} width={260} />
          <Skeleton height="auto" className={styles.skeletonMedia} radius="var(--radius-lg-ui)" />
          <SkeletonText lines={5} />
        </div>
        <aside className={styles.aside}>
          <Skeleton height={360} radius="var(--radius-lg-ui)" />
        </aside>
      </div>
    </div>
  );
}
