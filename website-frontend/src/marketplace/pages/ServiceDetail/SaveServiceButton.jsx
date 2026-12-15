import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { catalogApi } from '../../api/catalogApi';
import { getAccessToken } from '../../api/axiosClient';

export default function SaveServiceButton({ serviceId, onRequireAuth }) {
  const t = useTranslations('catalogExtras');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    if (getAccessToken()) catalogApi.isSaved(serviceId).then(r => { if (active) setSaved(r.result === true); }).catch(() => { if (active) setError(t('loadFailed')); });
    return () => { active = false; };
  }, [serviceId, t]);
  const toggle = async () => {
    if (!getAccessToken()) return onRequireAuth?.();
    if (busy) return;
    setBusy(true); setError('');
    try {
      const r = await catalogApi.saveService(serviceId, !saved);
      if (r.result !== !saved) throw new Error();
      setSaved(r.result);
    } catch { setError(t('saveFailed')); }
    finally { setBusy(false); }
  };
  return <span><button type="button" aria-pressed={saved} disabled={busy} onClick={toggle}>{t(saved ? 'unsave' : 'saveService')}</button>{error && <span role="alert">{error}</span>}</span>;
}
