import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Bookmark, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { catalogApi } from '../../api/catalogApi';
import { toServiceCard } from '../../api/adapters';
import ServiceCard from '../../components/common/ServiceCard/ServiceCard';
import SkeletonServiceCard from '../../components/common/Skeleton/SkeletonServiceCard';
import styles from './SavedServicesPage.module.css';

const PAGE_SIZE = 12;

// Trang "Dịch vụ đã lưu": cùng lưới ServiceCard với trang Danh mục (mục 8 góp ý lần 1).
export default function SavedServicesPage({ onOpen, onBrowse }) {
  const t = useTranslations('catalogExtras');
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true; setData(null); setError('');
    catalogApi.getSavedServices(page, PAGE_SIZE).then(r => { if (active) setData(r.result); })
      .catch(() => { if (active) setError(t('loadFailed')); });
    return () => { active = false; };
  }, [page, refresh, t]);
  const cards = useMemo(() => (data?.data ?? []).map(row => toServiceCard(row)), [data]);
  const totalPages = data?.totalPages ?? 0;

  return <main className={`container ${styles.page}`}>
    <header className={styles.head}>
      <h1 className={styles.title}><Bookmark size={24} className={styles.titleIcon} aria-hidden="true" />{t('wishlist')}</h1>
      {data && <p className={styles.count}>{t('savedCount', { p0: data.totalElements ?? cards.length })}</p>}
    </header>

    {error && <div className={styles.state} role="alert">
      <p>{error}</p>
      <button type="button" className={styles.btn} onClick={() => setRefresh(v => v + 1)}><RefreshCw size={16} aria-hidden="true" />{t('reload')}</button>
    </div>}

    {!data && !error && <div className={styles.grid} aria-busy="true" aria-label={t('loading')}>
      <SkeletonServiceCard count={6} />
    </div>}

    {data && !cards.length && <div className={styles.state}>
      <Bookmark size={36} className={styles.stateIcon} aria-hidden="true" />
      <p>{t('empty')}</p>
      {onBrowse && <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={onBrowse}>{t('browseServices')}</button>}
    </div>}

    {cards.length > 0 && <div className={styles.grid}>
      {cards.map(service => <ServiceCard key={service.serviceId} service={service} onSelectService={s => onOpen(s.serviceId)} />)}
    </div>}

    {totalPages > 1 && <nav className={styles.pager} aria-label={t('wishlist')}>
      <button type="button" className={styles.btn} disabled={!data || page === 0} onClick={() => setPage(p => p - 1)}><ChevronLeft size={16} aria-hidden="true" />{t('previous')}</button>
      <span>{page + 1} / {totalPages}</span>
      <button type="button" className={styles.btn} disabled={!data || page + 1 >= totalPages} onClick={() => setPage(p => p + 1)}>{t('next')}<ChevronRight size={16} aria-hidden="true" /></button>
    </nav>}
  </main>;
}
