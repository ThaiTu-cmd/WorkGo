import { useLocale } from 'next-intl';
import { clientMessage } from '../i18n/clientMessages.js';
import { useEffect, useState } from 'react';
import { catalogApi } from '../api/catalogApi';

// Visual and layout metadata keyed by real category slug in catalog_db
export const CATEGORY_META = {
  'thiet-ke-do-hoa': {
    iconName: 'Palette',
    accentColor: '#158852',
    executionType: 'DIGITAL',
    executionLabel: 'Online',
    popularTags: ['Logo Branding', 'Figma UI/UX', 'Banner Ads'],
  },
  'lap-trinh-it': {
    iconName: 'Code2',
    accentColor: '#1dbf73',
    executionType: 'DIGITAL',
    executionLabel: 'Online',
    popularTags: ['Web Next.js', 'App Mobile', 'API & Cloud'],
  },
  'viet-lach-dich-thuat': {
    iconName: 'PenLine',
    accentColor: '#0f766e',
    executionType: 'DIGITAL',
    executionLabel: 'Online',
    get popularTags(){ return [clientMessage('cb3f58cd61a'), clientMessage('ca9a4df9c2d'), 'Content Marketing']; },
  },
  'marketing-quang-cao': {
    iconName: 'Megaphone',
    accentColor: '#047857',
    executionType: 'DIGITAL',
    executionLabel: 'Online',
    popularTags: ['Facebook Ads', 'Google Ads', 'SEO Fanpage'],
  },
  'sua-chua-bao-tri': {
    iconName: 'Wrench',
    accentColor: '#b45309',
    executionType: 'ONSITE',
    get executionLabel(){ return clientMessage('c5ff2b9c146'); },
    get popularTags(){ return [clientMessage('c46f0c6a2af'), clientMessage('c36811a4b99'), clientMessage('c6fd1a6baec')]; },
  },
  've-sinh-don-dep': {
    iconName: 'Sparkles',
    accentColor: '#15803d',
    executionType: 'ONSITE',
    get executionLabel(){ return clientMessage('c5ff2b9c146'); },
    get popularTags(){ return [clientMessage('c96d568ea54'), clientMessage('cc833a991c6'), clientMessage('c794eaee488')]; },
  },
  'van-chuyen-giao-hang': {
    iconName: 'Truck',
    accentColor: '#0e7490',
    executionType: 'ONSITE',
    get executionLabel(){ return clientMessage('c3033a8b25a'); },
    get popularTags(){ return [clientMessage('c67c1f1ca6f'), clientMessage('c6927d22b0f'), clientMessage('cc61f435d4a')]; },
  },
  'giao-duc-gia-su': {
    iconName: 'GraduationCap',
    accentColor: '#147a49',
    executionType: 'DIGITAL',
    get executionLabel(){ return clientMessage('c729e485ca5'); },
    get popularTags(){ return [clientMessage('c87a7447e75'), clientMessage('c6bfb86d28d'), clientMessage('c3dcbe8372d')]; },
  },
};

// Root categories from catalog-service (public, no sign-in needed).
// All categories are loaded strictly from the real backend database.
// status: 'loading' | 'api' | 'needs-login' | 'error' | 'empty'
export function useCatalogCategories() {
  const locale=useLocale();
  const [state, setState] = useState({ categories: [], status: 'loading' });

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setState((s) => ({ ...s, status: 'loading' }));
      try {
        const res = await catalogApi.getRootCategories();
        if (cancelled) return;
        const apiData = res?.result?.data ?? [];
        const enriched = apiData.map((cat) => {
          const meta = CATEGORY_META[cat.slug] || {};
          return {
            ...cat,
            iconName: meta.iconName || 'Default',
            accentColor: meta.accentColor || '#1dbf73',
            executionType: meta.executionType || 'DIGITAL',
            executionLabel: meta.executionLabel || null,
            popularTags: meta.popularTags || (cat.children || []).map((c) => c.name),
          };
        });

        setState({
          categories: enriched,
          status: enriched.length > 0 ? 'api' : 'empty',
        });
      } catch (err) {
        if (cancelled) return;
        setState({
          categories: [],
          status: err?.status === 401 ? 'needs-login' : 'error',
        });
      }
    };

    load();
    window.addEventListener('workgo-auth-changed', load);
    return () => {
      cancelled = true;
      window.removeEventListener('workgo-auth-changed', load);
    };
  }, [locale]);

  return state;
}

export default useCatalogCategories;
