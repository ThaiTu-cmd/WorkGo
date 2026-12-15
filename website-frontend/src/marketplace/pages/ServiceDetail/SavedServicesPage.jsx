import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { catalogApi } from '../../api/catalogApi';

export default function SavedServicesPage({ onOpen }) {
  const t = useTranslations('catalogExtras');
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true; setData(null); setError('');
    catalogApi.getSavedServices(page).then(r => { if (active) setData(r.result); })
      .catch(() => { if (active) setError(t('loadFailed')); });
    return () => { active = false; };
  }, [page, refresh, t]);
  return <main><h1>{t('wishlist')}</h1>{error && <p role="alert">{error}<button type="button" onClick={() => setRefresh(v => v + 1)}>{t('reload')}</button></p>}
    {!data && !error && <p role="status">{t('loading')}</p>}
    {data && !data.data.length && <p>{t('empty')}</p>}
    <ul>{data?.data.map(row => <li key={row.serviceId}><button type="button" onClick={() => onOpen(row.serviceId)}>{row.title}</button></li>)}</ul>
    <button type="button" disabled={!data || page === 0} onClick={() => setPage(p => p - 1)}>{t('previous')}</button>
    <button type="button" disabled={!data || page + 1 >= data.totalPages} onClick={() => setPage(p => p + 1)}>{t('next')}</button>
  </main>;
}
