import { useTranslations as useUiCopy } from 'next-intl';
import { useTranslations } from "next-intl";
import React, { useState, useMemo, useEffect, useRef } from 'react';
import FilterSidebar from './components/FilterSidebar/FilterSidebar';
import SearchToolbar from './components/SearchToolbar/SearchToolbar';
import Pagination from './components/Pagination/Pagination';
import ServiceCard from '../../components/common/ServiceCard/ServiceCard';
import SkeletonServiceCard from '../../components/common/Skeleton/SkeletonServiceCard';
import { useCatalogCategories } from '../../hooks/useCatalogCategories';
import { useServiceList } from '../../hooks/useServiceList';
import { buildCategoryFilterOptions } from '../../utils/categoryTree';
import { SearchX, RotateCcw, X } from 'lucide-react';
import CatalogKindTabs from '@/components/common/CatalogKindTabs';
import styles from './CatalogSearchPage.module.css';
import { useFocusTrap } from '../../hooks/useFocusTrap';

export default function CatalogSearchPage({
  initialCategory = 'ALL',
  initialExecutionType = 'ALL',
  initialSearchQuery = '',
  onSelectService,
  onGoHome,
  onBrowseJobs
}) {
  const uiCopy = useUiCopy('ui');

  const tr = useTranslations("misc");
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedType, setSelectedType] = useState(initialExecutionType);
  const [priceRange, setPriceRange] = useState({
    min: null,
    max: null
  });
  const [deliveryTime, setDeliveryTime] = useState('ALL');
  const [minRating, setMinRating] = useState(0);
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [sortBy, setSortBy] = useState('POPULAR');
  const [currentPage, setCurrentPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  // C2-3: brief skeleton shimmer while filters settle (debounced, local only).
  const [isFiltering, setIsFiltering] = useState(false);
  const pageSize = 12;
  const {
    categories: roots,
    status: categoriesStatus
  } = useCatalogCategories();
  const categoriesWithCounts = useMemo(() => buildCategoryFilterOptions(roots, null), [roots]);
  const categoryId = categoriesWithCounts.find(category => category.slug === selectedCategory)?.categoryId;
  const [debouncedQuery, setDebouncedQuery] = useState(searchQuery);
  useEffect(() => { const timer = setTimeout(() => setDebouncedQuery(searchQuery), 250); return () => clearTimeout(timer); }, [searchQuery]);
  const { services: listedServices, status: servicesStatus, totalPages: serverPages, totalElements } = useServiceList({
    keyword: debouncedQuery || undefined, categoryId, executionType: selectedType === 'ALL' ? undefined : selectedType,
    minPrice: priceRange.min ?? undefined, maxPrice: priceRange.max ?? undefined,
    minRating: minRating || undefined, maxDeliveryDays: deliveryTime === 'ALL' ? undefined : Number(deliveryTime),
    verifiedOnly: onlyVerified, sort: sortBy, page: currentPage - 1, size: pageSize,
  });  const categories = categoriesWithCounts;
  useEffect(() => {
    setIsFiltering(true);
    const t = setTimeout(() => setIsFiltering(false), 250);
    return () => clearTimeout(t);
  }, [selectedCategory, selectedType, priceRange, deliveryTime, minRating, onlyVerified, searchQuery, sortBy]);

  // R3: Escape closes the mobile filter drawer.
  useEffect(() => {
    if (!mobileFilterOpen) return;
    const onKey = e => {
      if (e.key === 'Escape') setMobileFilterOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileFilterOpen]);
  // F3: keep Tab cycling inside the filter drawer while open.
  const filterDrawerRef = useRef(null);
  useFocusTrap(filterDrawerRef, mobileFilterOpen);
  // V3-trap needs focus INSIDE first: on open, move it to the close button
  // (same pattern as the header drawer). Otherwise Tab walks the background.
  useEffect(() => {
    if (!mobileFilterOpen) return;
    const closeBtn = filterDrawerRef.current ? filterDrawerRef.current.querySelector("button") : null;
    if (closeBtn) closeBtn.focus();
  }, [mobileFilterOpen]);

  // Resolve category display name
  const currentCategoryObj = useMemo(() => {
    if (selectedCategory === 'ALL') return null;
    return categories.find(c => c.slug === selectedCategory);
  }, [selectedCategory, categories]);
  const categoryName = currentCategoryObj ? currentCategoryObj.name : tr("m102");

  const totalPages = Math.max(1, serverPages);
  const paginatedServices = listedServices;

  // Count active filters
  const activeFilters = useMemo(() => {
    const chips = [];
    if (selectedCategory !== 'ALL' && currentCategoryObj) {
      chips.push({
        label: tr("m383", {
          p0: currentCategoryObj.name
        }),
        onRemove: () => {
          setSelectedCategory('ALL');
          setCurrentPage(1);
        }
      });
    }
    if (selectedType !== 'ALL') {
      const typeLabelMap = {
        DIGITAL: 'Online / Digital',
        ONSITE: tr("m384"),
        DELIVERY: tr("m76"),
        APPOINTMENT: tr("m83")
      };
      chips.push({
        label: tr("m385", {
          p0: typeLabelMap[selectedType] || selectedType
        }),
        onRemove: () => {
          setSelectedType('ALL');
          setCurrentPage(1);
        }
      });
    }
    if (priceRange.min !== null || priceRange.max !== null) {
      let priceLabel = tr("m386");
      if (priceRange.min !== null && priceRange.max !== null) {
        priceLabel += `${priceRange.min.toLocaleString('vi-VN')}₫ - ${priceRange.max.toLocaleString('vi-VN')}₫`;
      } else if (priceRange.min !== null) {
        priceLabel += uiCopy('ca248e1f023', { p0: (priceRange.min.toLocaleString('vi-VN')) });
      } else {
        priceLabel += tr("m387", {
          p0: priceRange.max.toLocaleString('vi-VN')
        });
      }
      chips.push({
        label: priceLabel,
        onRemove: () => {
          setPriceRange({
            min: null,
            max: null
          });
          setCurrentPage(1);
        }
      });
    }
    if (deliveryTime !== 'ALL') {
      chips.push({
        label: tr("m388", {
          p0: deliveryTime
        }),
        onRemove: () => {
          setDeliveryTime('ALL');
          setCurrentPage(1);
        }
      });
    }
    if (minRating > 0) {
      chips.push({
        label: tr("m389", {
          p0: minRating
        }),
        onRemove: () => {
          setMinRating(0);
          setCurrentPage(1);
        }
      });
    }
    if (onlyVerified) {
      chips.push({
        label: tr("m390"),
        onRemove: () => {
          setOnlyVerified(false);
          setCurrentPage(1);
        }
      });
    }
    return chips;
  }, [selectedCategory, currentCategoryObj, selectedType, priceRange, deliveryTime, minRating, onlyVerified]);
  const hasActiveFilters = activeFilters.length > 0;
  const handleResetFilters = () => {
    setSelectedCategory('ALL');
    setSelectedType('ALL');
    setPriceRange({
      min: null,
      max: null
    });
    setDeliveryTime('ALL');
    setMinRating(0);
    setOnlyVerified(false);
    setSearchQuery('');
    setCurrentPage(1);
  };
  return <div className={styles.catalogPage}>
      {/* Main Content Layout: edge-pinned Filter Rail + Grid (full viewport width) */}
      <div className={styles.mainLayout}>
          {/* Desktop Filter Sidebar */}
          <div className={styles.sidebarColumn}>
            <FilterSidebar categories={categoriesWithCounts} categoriesStatus={categoriesStatus} selectedCategory={selectedCategory} onSelectCategory={cat => {
          setSelectedCategory(cat);
          setCurrentPage(1);
        }} selectedType={selectedType} onSelectType={t => {
          setSelectedType(t);
          setCurrentPage(1);
        }} priceRange={priceRange} onChangePriceRange={r => {
          setPriceRange(r);
          setCurrentPage(1);
        }} deliveryTime={deliveryTime} onChangeDeliveryTime={d => {
          setDeliveryTime(d);
          setCurrentPage(1);
        }} minRating={minRating} onChangeMinRating={r => {
          setMinRating(r);
          setCurrentPage(1);
        }} onlyVerified={onlyVerified} onToggleVerified={v => {
          setOnlyVerified(v);
          setCurrentPage(1);
        }} onResetFilters={handleResetFilters} hasActiveFilters={hasActiveFilters} />
          </div>

          {/* Services Grid Column */}
          <main className={styles.servicesColumn}>
            <div className={styles.servicesInner}>
              {onBrowseJobs && <CatalogKindTabs active="services" onChange={() => onBrowseJobs(searchQuery.trim())} />}
              <SearchToolbar categoryName={categoryName} totalResults={totalElements} sortBy={sortBy} onChangeSortBy={val => {
              setSortBy(val);
              setCurrentPage(1);
            }} activeFilterCount={activeFilters.length} onOpenMobileFilter={() => setMobileFilterOpen(true)} onGoHome={onGoHome} searchQuery={searchQuery} onClearSearchQuery={() => {
              setSearchQuery('');
              setCurrentPage(1);
            }} activeFilters={activeFilters} />
              {isFiltering || servicesStatus === 'loading' ? <div className={styles.servicesGrid} aria-busy="true" aria-label={tr("m391")}>
                <SkeletonServiceCard count={pageSize} />
              </div> : paginatedServices.length > 0 ? <>
                <div className={styles.servicesGrid}>
                  {paginatedServices.map(service => <div key={service.serviceId} className={styles.cardItem} onClick={() => onSelectService && onSelectService(service)}>
                      <ServiceCard service={service} onSelectService={onSelectService} />
                    </div>)}
                </div>

                {/* Pagination */}
                <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={p => {
              setCurrentPage(p);
              window.scrollTo({
                top: 120,
                behavior: 'smooth'
              });
            }} />
              </> : (/* Empty State */
          <div className={styles.emptyState}>
                <div className={styles.emptyIconBox}>
                  <SearchX size={48} className={styles.emptyIcon} />
                </div>
                <h3 className={styles.emptyTitle}>
                  {servicesStatus === 'ready' && listedServices.length > 0 ? tr("m392") : tr("m393")}
                </h3>
                <p className={styles.emptyDesc}>
                  {servicesStatus === 'needs-login' ? tr("m394") : servicesStatus === 'error' ? tr("m395") : listedServices.length > 0 ? tr("m396") : tr("m397")}
                </p>
                {hasActiveFilters && <button type="button" className={styles.emptyResetBtn} onClick={handleResetFilters}>
                    <RotateCcw size={16} />
                    <span>{tr("m401")}</span>
                  </button>}
              </div>)}
            </div>
            </main>
          </div>

      {/* Mobile Drawer Filter Modal */}
      {mobileFilterOpen && <div className={styles.mobileBackdrop} onClick={() => setMobileFilterOpen(false)}>
          <div className={styles.mobileDrawer} ref={filterDrawerRef} role="dialog" aria-modal="true" aria-label={tr("m402")} onClick={e => e.stopPropagation()}>
            <div className={styles.drawerHeader}>
              <h3 className={styles.drawerTitle}>{tr("m402")}</h3>
              <button type="button" className={styles.closeDrawerBtn} onClick={() => setMobileFilterOpen(false)} aria-label={tr("m398")}>
                <X size={20} />
              </button>
            </div>

            <div className={styles.drawerBody}>
              <FilterSidebar categories={categoriesWithCounts} categoriesStatus={categoriesStatus} selectedCategory={selectedCategory} onSelectCategory={cat => {
            setSelectedCategory(cat);
            setCurrentPage(1);
          }} selectedType={selectedType} onSelectType={t => {
            setSelectedType(t);
            setCurrentPage(1);
          }} priceRange={priceRange} onChangePriceRange={r => {
            setPriceRange(r);
            setCurrentPage(1);
          }} deliveryTime={deliveryTime} onChangeDeliveryTime={d => {
            setDeliveryTime(d);
            setCurrentPage(1);
          }} minRating={minRating} onChangeMinRating={r => {
            setMinRating(r);
            setCurrentPage(1);
          }} onlyVerified={onlyVerified} onToggleVerified={v => {
            setOnlyVerified(v);
            setCurrentPage(1);
          }} onResetFilters={handleResetFilters} hasActiveFilters={hasActiveFilters} />
            </div>

            <div className={styles.drawerFooter}>
              <button type="button" className={styles.applyDrawerBtn} onClick={() => setMobileFilterOpen(false)}>
                {tr("m1483")} {totalElements}{tr("m1484")}</button>
            </div>
          </div>
        </div>}
    </div>;
}
