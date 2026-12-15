import { useTranslations , useTranslations as useUiCopy } from "next-intl";
import React, { useEffect, useState } from 'react';
import { Filter, RotateCcw, ChevronDown, ChevronUp, Check, Star, ShieldCheck, Clock, DollarSign, Grid, Sparkles, X } from 'lucide-react';
import styles from './FilterSidebar.module.css';

function FilterSection({ sectionKey, title, Icon, open, onToggle, children }) {
  return (
    <div className={styles.filterGroup}>
      <button
        type="button"
        className={styles.groupHeader}
        aria-expanded={Boolean(open)}
        onClick={() => onToggle(sectionKey)}
      >
        <span className={styles.groupTitle}><Icon size={16} className={styles.sectionIcon} />{title}</span>
        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
      {open && <div className={styles.groupBody}>{children}</div>}
    </div>
  );
}

function ChipRow({ options, value, onChange }) {
  return (
    <div className={styles.chipRow}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`${styles.chip} ${value === option.value ? styles.chipActive : ''}`}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.showStar && <Star size={13} fill="#ffb33e" color="#ffb33e" aria-hidden="true" />}
          {option.label}
        </button>
      ))}
    </div>
  );
}

export default function FilterSidebar({
  categories = [],
  categoriesStatus,
  selectedCategory,
  onSelectCategory,
  selectedType,
  onSelectType,
  priceRange,
  onChangePriceRange,
  deliveryTime,
  onChangeDeliveryTime,
  minRating,
  onChangeMinRating,
  onlyVerified,
  onToggleVerified,
  onResetFilters,
  hasActiveFilters
}) {
  const uiCopy = useUiCopy('ui');

  const tr = useTranslations("misc");
  const [openSections, setOpenSections] = useState(() => ({
    category: true,
    type: selectedType !== 'ALL',
    price: Boolean(priceRange?.min || priceRange?.max),
    delivery: deliveryTime !== 'ALL',
    rating: minRating > 0 || onlyVerified,
  }));
  const [minInput, setMinInput] = useState(priceRange.min || '');
  const [maxInput, setMaxInput] = useState(priceRange.max || '');

  // A section that gains an active filter opens itself so the chosen value is
  // never hidden behind a collapsed header.
  useEffect(() => {
    setOpenSections((prev) => {
      const next = {
        category: true,
        type: prev.type || selectedType !== 'ALL',
        price: prev.price || Boolean(priceRange?.min || priceRange?.max),
        delivery: prev.delivery || deliveryTime !== 'ALL',
        rating: prev.rating || minRating > 0 || onlyVerified,
      };
      return Object.keys(next).every((key) => next[key] === prev[key]) ? prev : next;
    });
  }, [selectedType, priceRange?.min, priceRange?.max, deliveryTime, minRating, onlyVerified]);

  const toggleSection = (key) => setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const executionTypes = [
    { value: 'ALL', label: tr("m73") },
    { value: 'DIGITAL', label: 'Online / Digital' },
    { value: 'ONSITE', label: tr("m384") },
    { value: 'DELIVERY', label: tr("m404") },
    { value: 'APPOINTMENT', label: tr("m77") },
  ];
  const deliveryOptions = [
    { value: 'ALL', label: tr("m409") },
    { value: '1', label: tr("m410") },
    { value: '3', label: tr("m411") },
    { value: '7', label: tr("m412") },
  ];
  const ratingOptions = [
    { value: 0, label: tr("m413") },
    { value: 4.5, label: tr("m414"), showStar: true },
    { value: 4.9, label: tr("m415"), showStar: true },
  ];
  const quickPricePresets = [
    { label: '< 500.000₫', min: 0, max: 500000 },
    { label: tr("m405"), min: 500000, max: 2000000 },
    { label: tr("m406"), min: 2000000, max: 5000000 },
    { label: tr("m407"), min: 5000000, max: 50000000 },
  ];

  const money = (value) => new Intl.NumberFormat('vi-VN').format(value || 0);
  const clearPrice = () => {
    setMinInput('');
    setMaxInput('');
    onChangePriceRange({ min: null, max: null });
  };
  const handleApplyPrice = (event) => {
    event.preventDefault();
    onChangePriceRange({
      min: minInput === '' ? null : Number(minInput),
      max: maxInput === '' ? null : Number(maxInput),
    });
  };
  const handlePresetPrice = (preset) => {
    setMinInput(preset.min);
    setMaxInput(preset.max);
    onChangePriceRange({ min: preset.min, max: preset.max });
  };

  const activeChips = [];
  if (selectedCategory !== 'ALL') {
    const category = categories.find((item) => item.slug === selectedCategory);
    if (category) {
      activeChips.push({ key: 'category', label: category.name, onRemove: () => onSelectCategory('ALL') });
    }
  }
  if (selectedType !== 'ALL') {
    activeChips.push({
      key: 'type',
      label: executionTypes.find((item) => item.value === selectedType)?.label || selectedType,
      onRemove: () => onSelectType('ALL'),
    });
  }
  if (priceRange?.min != null || priceRange?.max != null) {
    activeChips.push({
      key: 'price',
      label: `${money(priceRange.min)}₫ – ${priceRange.max != null ? `${money(priceRange.max)}₫` : '∞'}`,
      onRemove: clearPrice,
    });
  }
  if (deliveryTime !== 'ALL') {
    activeChips.push({
      key: 'delivery',
      label: deliveryOptions.find((item) => item.value === deliveryTime)?.label || deliveryTime,
      onRemove: () => onChangeDeliveryTime('ALL'),
    });
  }
  if (minRating > 0) {
    activeChips.push({
      key: 'rating',
      label: ratingOptions.find((item) => item.value === minRating)?.label || `${minRating}★`,
      onRemove: () => onChangeMinRating(0),
    });
  }
  if (onlyVerified) {
    activeChips.push({ key: 'verified', label: tr("m424"), onRemove: () => onToggleVerified(false) });
  }

  return (
    <aside className={styles.sidebar}>
      <div className={styles.sidebarHeader}>
        <div className={styles.headerTitleWrap}>
          <Filter size={18} className={styles.filterIcon} />
          <h2 className={styles.sidebarTitle}>{tr("m402")}</h2>
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            className={styles.resetBtn}
            onClick={() => {
              setMinInput('');
              setMaxInput('');
              onResetFilters();
            }}
            title={tr("m401")}
          >
            <RotateCcw size={14} />
            <span>{tr("m416")}</span>
          </button>
        )}
      </div>

      {activeChips.length > 0 && (
        <div className={styles.activeChips} aria-label={tr("filterActive")}>
          {activeChips.map((chip) => (
            <span key={chip.key} className={styles.activeChip}>
              {chip.label}
              <button
                type="button"
                className={styles.activeChipRemove}
                onClick={chip.onRemove}
                aria-label={tr("filterRemove", { p0: chip.label })}
              >
                <X size={12} aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}

      <FilterSection sectionKey="category" title={tr("m417")} Icon={Grid} open={openSections.category} onToggle={toggleSection}>
        <button
          type="button"
          className={`${styles.catItem} ${selectedCategory === 'ALL' ? styles.catItemActive : ''}`}
          onClick={() => onSelectCategory('ALL')}
        >
          <span className={styles.catName}>{tr("m102")}</span>
        </button>
        {categoriesStatus === 'needs-login' && <p className={styles.catNotice}>{tr("m418")}</p>}
        {categoriesStatus === 'error' && <p className={styles.catNotice}>{tr("m419")}</p>}
        {categories.map((cat) => (
          <button
            key={cat.categoryId}
            type="button"
            className={`${styles.catItem} ${selectedCategory === cat.slug ? styles.catItemActive : ''}`}
            onClick={() => onSelectCategory(cat.slug)}
          >
            <span className={styles.catName}>{cat.displayName || cat.name}</span>
            {cat.serviceCount != null && <span className={styles.catCount}>{cat.serviceCount}</span>}
          </button>
        ))}
      </FilterSection>

      <FilterSection sectionKey="type" title={tr("m79")} Icon={Sparkles} open={openSections.type} onToggle={toggleSection}>
        <ChipRow options={executionTypes} value={selectedType} onChange={onSelectType} />
      </FilterSection>

      <FilterSection sectionKey="price" title={tr("m420")} Icon={DollarSign} open={openSections.price} onToggle={toggleSection}>
        <div className={styles.presetWrap}>
          {quickPricePresets.map((preset, index) => (
            <button key={index} type="button" className={styles.presetBtn} onClick={() => handlePresetPrice(preset)}>
              {preset.label}
            </button>
          ))}
        </div>
        <form onSubmit={handleApplyPrice} className={styles.priceForm}>
          <div className={styles.priceInputsRow}>
            <input type="number" placeholder={uiCopy('c70e8c6fe65')} value={minInput} onChange={(e) => setMinInput(e.target.value)} className={styles.priceInput} min="0" aria-label={tr("filterPriceFrom")} />
            <span className={styles.dash}>-</span>
            <input type="number" placeholder={tr("m408")} value={maxInput} onChange={(e) => setMaxInput(e.target.value)} className={styles.priceInput} min="0" aria-label={tr("filterPriceTo")} />
          </div>
          <button type="submit" className={styles.applyPriceBtn}>{tr("m421")}</button>
        </form>
      </FilterSection>

      <FilterSection sectionKey="delivery" title={tr("m422")} Icon={Clock} open={openSections.delivery} onToggle={toggleSection}>
        <ChipRow options={deliveryOptions} value={deliveryTime} onChange={onChangeDeliveryTime} />
      </FilterSection>

      <FilterSection sectionKey="rating" title={tr("m423")} Icon={ShieldCheck} open={openSections.rating} onToggle={toggleSection}>
        <label className={styles.checkboxLabel}>
          <input type="checkbox" checked={onlyVerified} onChange={(e) => onToggleVerified(e.target.checked)} className={styles.checkboxInput} />
          <span className={styles.checkboxCustom}>
            {onlyVerified && <Check size={13} />}
          </span>
          <span className={styles.verifiedTag}>
            <ShieldCheck size={14} className={styles.shieldIcon} />{tr("m424")}
          </span>
        </label>
        <div className={styles.ratingList}>
          <ChipRow options={ratingOptions} value={minRating} onChange={onChangeMinRating} />
        </div>
      </FilterSection>
    </aside>
  );
}
