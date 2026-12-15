import { useTranslations , useTranslations as useUiCopy } from "next-intl";
import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import styles from './Pagination.module.css';
export default function Pagination({
  currentPage,
  totalPages,
  onPageChange
}) {
  const uiCopy = useUiCopy('ui');

  const tr = useTranslations("misc");
  if (totalPages <= 1) return null;
  const pages = [];
  for (let i = 1; i <= totalPages; i++) {
    pages.push(i);
  }
  return <nav className={styles.paginationNav} aria-label={uiCopy('c7b3f674b62')}>
      <button type="button" className={styles.pageBtn} onClick={() => onPageChange(currentPage - 1)} disabled={currentPage === 1} aria-label={tr("m425")}>
        <ChevronLeft size={16} />
        <span>{tr("m426")}</span>
      </button>

      <div className={styles.pageNumbers}>
        {pages.map(p => <button key={p} type="button" className={`${styles.numberBtn} ${currentPage === p ? styles.numberBtnActive : ''}`} onClick={() => onPageChange(p)}>
            {p}
          </button>)}
      </div>

      <button type="button" className={styles.pageBtn} onClick={() => onPageChange(currentPage + 1)} disabled={currentPage === totalPages} aria-label={uiCopy('cb25f1716c6')}>
        <span>{uiCopy('c6f2ec8d670')}</span>
        <ChevronRight size={16} />
      </button>
    </nav>;
}