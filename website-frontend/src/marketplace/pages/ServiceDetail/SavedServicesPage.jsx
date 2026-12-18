import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Bookmark, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { catalogApi } from '../../api/catalogApi';
import { hydrateServiceCards } from '../../hooks/useServiceList';
import ServiceCard from '../../components/common/ServiceCard/ServiceCard';
import SkeletonServiceCard from '../../components/common/Skeleton/SkeletonServiceCard';
import styles from './SavedServicesPage.module.css';

const PAGE_SIZE = 12;

// Trang "Dịch vụ đã lưu": cùng lưới ServiceCard với trang Danh mục (mục 8 góp ý lần 1).
export default function SavedServicesPage({ onOpen, onBrowse }) {
  const t = useTranslations('catalogExtras');
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [cards, setCards] = useState([]);
  const [unsavedIds, setUnsavedIds] = useState(() => new Set());
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true; setData(null); setError(''); setUnsavedIds(new Set());
    catalogApi.getSavedServices(page, PAGE_SIZE)
      .then(async r => {
        const rows = r.result?.data ?? [];
        // /saved chỉ trả ServiceResponse: lấy thêm provider + ảnh bìa như trang Danh mục.
        const hydrated = await hydrateServiceCards(rows);
        if (active) { setCards(hydrated); setData(r.result); }
      })
      .catch(() => { if (active) setError(t('loadFailed')); });
    return () => { active = false; };
  }, [page, refresh, t]);
  // Bỏ lưu vẫn giữ thẻ trên trang để bấm lại tim nếu lỡ tay.
  const toggleSave = async service => {
    const id = service.serviceId;
    const nextSaved = unsavedIds.has(id);
    try {
      await catalogApi.saveService(id, nextSaved);
      setError('');
      setUnsavedIds(prev => {
        const next = new Set(prev);
        if (nextSaved) next.delete(id); else next.add(id);
        return next;
      });
    } catch {
      setError(t('saveFailed'));
    }
  };
  const totalPages = data?.totalPages ?? 0;

  return <main className={`container ${styles.page}`}>
    <header className={styles.head}>
      <h1 className={styles.title}><Bookmark size={24} className={styles.titleIcon} aria-hidden="true" />{t('wishlist')}</h1>
      {data && <p className={styles.count}>{t('savedCount', { p0: (data.totalElements ?? cards.length) - unsavedIds.size })}</p>}
    </header>

    {error && !data && <div className={styles.state} role="alert">
      <p>{error}</p>
      <button type="button" className={styles.btn} onClick={() => setRefresh(v => v + 1)}><RefreshCw size={16} aria-hidden="true" />{t('reload')}</button>
    </div>}

    {data && error && <p className={styles.inlineError} role="alert">{error}</p>}

    {!data && !error && <div className={styles.grid} aria-busy="true" aria-label={t('loading')}>
      <SkeletonServiceCard count={6} />
    </div>}

    {data && !cards.length && <div className={styles.state}>
      <Bookmark size={36} className={styles.stateIcon} aria-hidden="true" />
      <p>{t('empty')}</p>
      {onBrowse && <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={onBrowse}>{t('browseServices')}</button>}
    </div>}

    {data && cards.length > 0 && <div className={styles.grid}>
      {cards.map(service => <ServiceCard key={service.serviceId} service={service} saved={!unsavedIds.has(service.serviceId)} onToggleSave={toggleSave} onSelectService={s => onOpen(s.serviceId)} />)}
    </div>}

    {totalPages > 1 && <nav className={styles.pager} aria-label={t('wishlist')}>
      <button type="button" className={styles.btn} disabled={!data || page === 0} onClick={() => setPage(p => p - 1)}><ChevronLeft size={16} aria-hidden="true" />{t('previous')}</button>
      <span>{page + 1} / {totalPages}</span>
      <button type="button" className={styles.btn} disabled={!data || page + 1 >= totalPages} onClick={() => setPage(p => p + 1)}>{t('next')}<ChevronRight size={16} aria-hidden="true" /></button>
    </nav>}
  </main>;
}
