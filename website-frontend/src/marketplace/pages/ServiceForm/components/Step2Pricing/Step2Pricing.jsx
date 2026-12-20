import { useTranslations } from 'next-intl';
import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import styles from './Step2Pricing.module.css';
import { DURATION_OPTIONS, defaultPackages } from '../../serviceFormSync';

let nextAddonKey = 0;

export default function Step2Pricing({ formData, onChange, errors = {} }) {
  const tr = useTranslations('misc');
  const isDigital = formData.executionType === 'DIGITAL';
  const base = formData.packages?.basic || defaultPackages(tr).basic;
  const days = [...new Set([1, 2, 3, 5, 7, 10, 14, 21, base.days].filter(value => value > 0))].sort((a, b) => a - b);
  const durations = [...new Set([...DURATION_OPTIONS, base.minutes].filter(value => value > 0))].sort((a, b) => a - b);
  const updateBase = (field, value) => onChange('packages', {
    basic: { ...base, [field]: value }
  });

  const addons = formData.addons || [];
  const updateAddon = (index, field, value) => onChange('addons', addons.map((item, i) => i === index ? { ...item, [field]: value } : item));
  const removeAddon = index => onChange('addons', addons.filter((_, i) => i !== index));
  const addAddon = () => onChange('addons', [...addons, {
    key: `new-${nextAddonKey += 1}`, name: '', desc: '', price: 100000
  }]);

  return <div className={styles.card}>
    <div className={styles.cardHeader}>
      <h2 className={styles.heading}>{tr('m1064')}</h2>
      <p className={styles.desc}>{tr('m1065')}</p>
    </div>

    <div className={styles.matrixWrapper} style={{ padding: '1.5rem', display: 'grid', gap: '1rem' }}>
      <label>{tr('m1089')}
        <div className={styles.priceInputRow}>
          <input type="number" className={styles.priceInput} value={base.price ?? ''} min={50000} step={50000}
            onChange={e => updateBase('price', e.target.value === '' ? '' : Number(e.target.value))} />
          <span className={styles.currency}>₫</span>
        </div>
      </label>
      {isDigital ? <label>{tr('m422')}
        <select className={styles.select} value={base.days || ''} onChange={e => updateBase('days', Number(e.target.value) || null)}>
          <option value="">{tr('durationUnspecified')}</option>
          {days.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
      </label> : <label>{tr('m1568')}
        <select className={styles.select} value={base.minutes || ''} onChange={e => updateBase('minutes', Number(e.target.value) || null)}>
          <option value="">{tr('durationUnspecified')}</option>
          {durations.map(minutes => <option key={minutes} value={minutes}>{tr('m1569', { p0: minutes })}</option>)}
        </select>
      </label>}
      <label>{tr('m1082')}
        <input type="number" className={styles.priceInput} value={base.rev ?? ''} min={0} max={2147483647}
          onChange={e => updateBase('rev', e.target.value)} />
        {errors.revisions && <span role="alert">{errors.revisions}</span>}
      </label>
    </div>
    {errors.price && <p role="alert" style={{ color: '#ef4444' }}>{errors.price}</p>}

    <h3 className={styles.addonsSectionTitle}>{tr('m1090')}</h3>
    <p className={styles.addonsSectionDesc}>{tr('m1091')}</p>
    <div className={styles.addonsGrid}>
      {addons.map((addon, index) => <div key={addon.id || addon.key || index} className={`${styles.addonCard} ${styles.active}`}>
        <div className={styles.addonContent}>
          <input type="text" className={styles.inputTitle} placeholder={tr('m1058')}
            aria-label={tr('m1059', { p0: index + 1 })} value={addon.name}
            onChange={e => updateAddon(index, 'name', e.target.value)} />
          <textarea className={styles.textareaDesc} placeholder={tr('m1060')}
            aria-label={tr('m1061', { p0: index + 1 })} value={addon.desc}
            onChange={e => updateAddon(index, 'desc', e.target.value)} />
          <div className={styles.addonPriceRow}>
            <input type="number" className={styles.addonPriceInput} value={addon.price ?? 0} min={0} step={50000}
              aria-label={tr('m1062', { p0: index + 1 })}
              onChange={e => updateAddon(index, 'price', Number(e.target.value))} />
            <span className={styles.currency}>{tr('m1092')}</span>
            <button type="button" className={styles.addonRemove} onClick={() => removeAddon(index)}
              aria-label={tr('m1063', { p0: index + 1 })}>
              <Trash2 size={14} aria-hidden="true" />{tr('m1093')}
            </button>
          </div>
        </div>
      </div>)}
      <button type="button" className={styles.addonAdd} onClick={addAddon}><Plus size={16} aria-hidden="true" />{tr('m1094')}</button>
    </div>
    {addons.length === 0 && <p className={styles.addonsSectionDesc}>{tr('m1095')}</p>}
    {errors.addons && <p role="alert" style={{ color: '#ef4444' }}>{errors.addons}</p>}
  </div>;
}
