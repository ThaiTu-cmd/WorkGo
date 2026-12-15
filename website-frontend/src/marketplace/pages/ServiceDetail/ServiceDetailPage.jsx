import { useTranslations } from "next-intl";
import React, { useState, useEffect } from 'react';
import { useServiceDetail } from '../../hooks/useServiceDetail';
import { isOrderable, NOT_ORDERABLE_MESSAGE } from '../../api/orderApi';
import { availabilityApi } from '../../api/availabilityApi';
import { trustApi } from '../../api/trustApi';
import { getAccessToken } from '../../api/axiosClient';
import MediaGallery from './components/MediaGallery';
import PackageSidebar from './components/PackageSidebar';
import PackageComparisonTable from './components/PackageComparisonTable';
import ProviderCard from './components/ProviderCard';
import FaqAccordion from './components/FaqAccordion';
import SaveServiceButton from './SaveServiceButton';
import PrivateAttachments from '@/components/common/PrivateAttachments';
import ReviewsSection from './components/ReviewsSection';
import { ChevronRight, Star, CheckCircle2, MapPin, Laptop, Truck, ShieldCheck, ArrowLeft, Share2, Calendar, Clock } from 'lucide-react';
import styles from './ServiceDetailPage.module.css';
export default function ServiceDetailPage({
  serviceId,
  onGoBack,
  onSelectCategory,
  onGoHome,
  onShowToast,
  onCheckout,
  onContactSeller,
  onOpenProvider,
  onRequireAuth
}) {
  const tr = useTranslations("misc");
  const {
    status,
    service
  } = useServiceDetail(serviceId);
  const [pickedPackageId, setSelectedPackageId] = useState(null);
  const [pickedAddonIds, setSelectedAddonIds] = useState([]);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reportId, setReportId] = useState('');
  const [onsiteSlots, setOnsiteSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  useEffect(() => {
    if (service?.executionType !== 'ONSITE' || !service?.serviceId) return;
    let cancelled = false;
    setLoadingSlots(true);
    availabilityApi.getSlots(service.serviceId).then(res => {
      if (cancelled) return;
      const pageData = res?.result;
      const list = Array.isArray(pageData) ? pageData : pageData?.data || [];
      setOnsiteSlots(Array.isArray(list) ? list : []);
    }).catch(() => {
      if (!cancelled) setOnsiteSlots([]);
    }).finally(() => {
      if (!cancelled) setLoadingSlots(false);
    });
    return () => {
      cancelled = true;
    };
  }, [service?.executionType, service?.serviceId]);
  const availableOnsiteSlots = onsiteSlots.filter(s => s.status === 'AVAILABLE');
  useEffect(() => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  }, [serviceId]);

  // Picks only count for the loaded service; otherwise default to Standard, else first package.
  const packages = service?.packages ?? [];
  const selectedPackageId = packages.some(p => p.id === pickedPackageId) ? pickedPackageId : packages[1]?.id || packages[0]?.id || null;
  const selectedAddonIds = pickedAddonIds.filter(id => (service?.addons ?? []).some(a => a.id === id));
  const handleToggleAddon = addonId => {
    setSelectedAddonIds(prev => prev.includes(addonId) ? prev.filter(id => id !== addonId) : [...prev, addonId]);
  };
  const handleOrder = (pkg, addons, total) => {
    if (onCheckout) {
      onCheckout({
        service,
        pkg,
        addons
      });
      return;
    }
    const formattedTotal = new Intl.NumberFormat('vi-VN').format(total) + ' ₫';
    if (onShowToast) {
      onShowToast(tr("m968", {
        p0: pkg.name,
        p1: formattedTotal
      }));
    }
  };
  const handleContactSeller = () => {
    if (onContactSeller && service.providerId) {
      onContactSeller({
        // Provider profile id; the chat resolves it to the provider's user id.
        providerId: service.providerId,
        participantName: service.provider.name,
        participantRole: 'PROVIDER',
        context: {
          type: 'service',
          id: service.serviceId,
          title: service.title
        }
      });
      return;
    }
    if (onShowToast) {
      onShowToast(tr("m969", {
        p0: service.provider.name
      }));
    }
  };
  const handleShare = () => {
    navigator.clipboard?.writeText?.(window.location.href);
    if (onShowToast) {
      onShowToast(tr("m970"));
    }
  };
  const submitReport = async () => {
    if (reporting || !service?.serviceId || !reportReason.trim()) return;
    if (!getAccessToken()) { onShowToast?.(tr('serviceReportLogin')); return; }
    setReporting(true);
    try {
      const response = await trustApi.submitReport({ targetType: 'SERVICE', targetId: service.serviceId, reason: reportReason.trim() });
      if (!response?.result?.reportId) throw new Error(tr('serviceReportFailed'));
      setReportId(response.result.reportId);
      setReportOpen(false);
      setReportReason('');
      onShowToast?.(tr('serviceReportSent'));
    } catch (err) { onShowToast?.(err?.message || tr('serviceReportFailed')); }
    finally { setReporting(false); }
  };
  if (status !== 'ready' || !service) {
    const message = {
      loading: tr("m973"),
      'needs-login': tr("m974"),
      'not-found': tr("m975"),
      error: tr("m976")
    }[status];
    return <div className={styles.pageContainer}>
        <div className={styles.contentWrapper}>
          <div className={styles.topBar}>
            <button type="button" className={styles.backBtn} onClick={onGoBack} title={tr("m465")}>
              <ArrowLeft size={16} />{tr("m465")}</button>
          </div>
          <p className={styles.serviceTitle} role={status === 'error' ? 'alert' : 'status'}>
            {message}
          </p>
        </div>
      </div>;
  }
  const getExecutionTypeBadge = type => {
    switch (type) {
      case 'DIGITAL':
        return <span className={`${styles.badge} ${styles.badgeDigital}`}>
            <Laptop size={14} />{tr("m983")}</span>;
      case 'ONSITE':
        return <span className={`${styles.badge} ${styles.badgeOnsite}`}>
            <MapPin size={14} />{tr("m984")}</span>;
      case 'DELIVERY':
        return <span className={`${styles.badge} ${styles.badgeDelivery}`}>
            <Truck size={14} />{tr("m985")}</span>;
      default:
        return null;
    }
  };
  return <div className={styles.pageContainer}>
      <div className={styles.contentWrapper}>
        {/* Top Breadcrumb & Actions Bar */}
        <div className={styles.topBar}>
          <div className={styles.breadcrumbNav}>
            <button type="button" className={styles.backBtn} onClick={onGoBack} title={tr("m465")}>
              <ArrowLeft size={16} />{tr("m465")}</button>
            <span className={styles.bcSep}>/</span>
            <button type="button" className={styles.bcLink} onClick={onGoHome}>{tr("m242")}</button>
            <span className={styles.bcSep}>/</span>
            <button type="button" className={styles.bcLink} onClick={() => onSelectCategory && onSelectCategory({
            slug: service.categorySlug || service.rootCategorySlug || 'ALL',
            name: service.categoryName
          })}>
              {service.categoryName}
            </button>
            <span className={styles.bcSep}>/</span>
            <span className={styles.bcCurrent}>{service.title}</span>
          </div>

          <div className={styles.topActions}>
            <SaveServiceButton key={serviceId} serviceId={serviceId} onRequireAuth={onRequireAuth} />
            <button type="button" className={styles.actionBtn} onClick={handleShare} title={tr("m977")}>
              <Share2 size={16} />
              <span>{tr("m977")}</span>
            </button>
            <button type="button" className={styles.actionBtn} onClick={() => setReportOpen(value => !value)}>{tr('serviceReport')}</button>
          </div>
        </div>
        {reportOpen && <div className={styles.descriptionSection}><label>{tr('serviceReportReason')}<textarea value={reportReason} maxLength={150} onChange={event => setReportReason(event.target.value)} /></label><button type="button" disabled={reporting || !reportReason.trim()} onClick={submitReport}>{tr('serviceReportSubmit')}</button></div>}

        {/* Service Header Info */}
        {reportId && <PrivateAttachments key={reportId} kind="report" id={reportId} />}
        <div className={styles.serviceHeader}>
          <div className={styles.badgeRow}>
            {getExecutionTypeBadge(service.executionType)}
            <span className={styles.categoryPill}>{service.categoryName}</span>
          </div>

          <h1 className={styles.serviceTitle}>{service.title}</h1>

          {/* Provider Mini Summary */}
          <div className={styles.providerMiniBar}>
            <img src={service.provider.avatar} alt={service.provider.name} className={styles.miniAvatar} />
            <div className={styles.miniInfo}>
              <div className={styles.miniNameRow}>
                <strong className={styles.miniName}>{service.provider.name}</strong>
                {service.provider.isVerified && <CheckCircle2 size={15} className={styles.verifiedIcon} title={tr("m980")} />}
                {service.provider.level && <span className={styles.miniLevel}>{service.provider.level}</span>}
              </div>
            </div>

            {service.avgRating != null && <>
                <span className={styles.barDivider}>|</span>
                <div className={styles.ratingBox}>
                  <Star size={16} className={styles.starIcon} />
                  <strong className={styles.ratingScore}>{service.avgRating}</strong>
                  <span className={styles.ratingReviews}>({service.reviewCount} {tr("m1542")}</span>
                </div>
              </>}

            {service.ordersInQueue != null && <>
                <span className={styles.barDivider}>|</span>
                <div className={styles.ordersQueue}>{service.ordersInQueue}{tr("m1550")}</div>
              </>}
          </div>
        </div>

        {/* Main 2-Column Content Layout */}
        <div className={styles.mainGrid}>
          {/* LEFT COLUMN: Media, Description, Matrix, Seller, FAQs, Reviews */}
          <div className={styles.leftColumn}>
            {/* 1. Media Gallery */}
            <MediaGallery mediaList={service.mediaList} title={service.title} />

            {/* 2. Service Description */}
            <section className={styles.descriptionSection}>
              <h2 className={styles.blockTitle}>{tr("m989")}</h2>
              <div className={styles.richText}>
                {service.description ? service.description.split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>) : <p>{tr("m990")}</p>}

                <h3>{tr("m991")}</h3>
                <ol className={styles.stepsList}>
                  <li>
                    <strong>{tr("m992")}</strong>{tr("m993")}</li>
                  <li>
                    <strong>{tr("m994")}</strong>{tr("m995")}</li>
                  <li>
                    <strong>{tr("m996")}</strong>{tr("m997")}</li>
                  <li>
                    <strong>{tr("m998")}</strong>{tr("m999")}</li>
                </ol>

                <div className={styles.guaranteeBox}>
                  <ShieldCheck size={24} className={styles.guaranteeIcon} />
                  <div>
                    <h4>{tr("m1000")}</h4>
                    <p>{tr("m1001")}</p>
                  </div>
                </div>
              </div>
            </section>

            {/* 2.5 Onsite Booking Slots Available */}
            {service.executionType === 'ONSITE' && <section className={styles.descriptionSection} style={{
            borderTop: '1px solid var(--wg-border)',
            paddingTop: '20px'
          }}>
                <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '12px',
              flexWrap: 'wrap',
              gap: '8px'
            }}>
                  <h2 className={styles.blockTitle} style={{
                margin: 0,
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                    <Calendar size={18} color="#2563eb" />{tr("m1002")}</h2>
                  <span style={{
                fontSize: '0.85rem',
                fontWeight: 600,
                color: '#16a34a',
                backgroundColor: '#dcfce7',
                padding: '4px 10px',
                borderRadius: '12px'
              }}>
                    {availableOnsiteSlots.length}{tr("m1551")}</span>
                </div>

                {loadingSlots ? <p style={{
              color: 'var(--wg-text-muted)',
              fontSize: '0.9rem'
            }}>{tr("m1004")}</p> : availableOnsiteSlots.length === 0 ? <p style={{
              color: 'var(--wg-text-muted)',
              fontSize: '0.9rem'
            }}>{tr("m1005")}</p> : <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
              gap: '10px',
              marginTop: '10px'
            }}>
                    {availableOnsiteSlots.slice(0, 12).map(slot => {
                const sid = slot.bookingSlotId || slot.id;
                const start = slot.startedAt ? new Date(slot.startedAt) : null;
                const end = slot.endAt ? new Date(slot.endAt) : null;
                const timeStr = start && end ? `${start.toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit'
                })} - ${end.toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit'
                })}` : tr("m981");
                const dateStr = start ? start.toLocaleDateString('vi-VN', {
                  weekday: 'short',
                  day: '2-digit',
                  month: '2-digit'
                }) : '';
                return <div key={sid} style={{
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--wg-border)',
                  backgroundColor: 'var(--wg-surface-alt)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px'
                }}>
                          <span style={{
                    fontWeight: 600,
                    color: 'var(--wg-text)',
                    fontSize: '0.88rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}>
                            <Clock size={14} color="#64748b" /> {timeStr}
                          </span>
                          <span style={{
                    fontSize: '0.78rem',
                    color: 'var(--wg-text-muted)'
                  }}>{dateStr}</span>
                        </div>;
              })}
                  </div>}
              </section>}

            {/* 3. 3-Package Side-by-Side Comparison Matrix */}
            <PackageComparisonTable packages={service.packages} matrix={service.comparisonMatrix} selectedPackageId={selectedPackageId} onSelectPackage={setSelectedPackageId} />

            {/* 4. Provider Bio & Profile Card */}
            <ProviderCard provider={service.provider} sellerBio={service.sellerBio} responseTime={service.responseTime} lastDelivery={service.lastDelivery} memberSince={service.memberSince} languages={service.languages} avgRating={service.avgRating} reviewCount={service.reviewCount} ordersInQueue={service.ordersInQueue} onContactSeller={handleContactSeller} onOpenProvider={() => onOpenProvider?.(service.providerId)} />

            {/* 5. FAQs Accordion */}
            <FaqAccordion faqs={service.faqs} />

            {/* 6. Reviews & Rating Breakdown */}
            {service.reviews.length > 0 && <ReviewsSection reviews={service.reviews} avgRating={service.avgRating} reviewCount={service.reviewCount} />}
          </div>

          {/* RIGHT COLUMN: Sticky Order Box */}
          <div className={styles.rightColumn}>
            {!isOrderable(service.executionType) && <p className={styles.notOrderable} role="note">
                {NOT_ORDERABLE_MESSAGE}
              </p>}
            <PackageSidebar packages={service.packages} selectedPackageId={selectedPackageId} onSelectPackage={setSelectedPackageId} addons={service.addons} selectedAddonIds={selectedAddonIds} onToggleAddon={handleToggleAddon} onOrder={handleOrder} onContactSeller={handleContactSeller} />
          </div>
        </div>
      </div>
    </div>;
}
