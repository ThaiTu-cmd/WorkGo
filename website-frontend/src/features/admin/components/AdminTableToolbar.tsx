"use client";

import type { FormEvent } from "react";
import { RotateCcw, Search } from "lucide-react";
import { ColumnPicker, type ColumnOption } from "./ColumnPicker";
import styles from "./AdminTableToolbar.module.css";

export type StatusOption = {
  value: string;
  label: string;
};

type Props = {
  searchAriaLabel: string;
  searchPlaceholder: string;
  query: string;
  onQueryChange: (value: string) => void;
  statusAriaLabel?: string;
  allStatusesLabel?: string;
  statusOptions?: readonly StatusOption[];
  status?: string;
  onStatusChange?: (value: string) => void;
  columnsLabel: string;
  columnsAriaLabel: string;
  columns: readonly ColumnOption[];
  selectedColumns: readonly string[];
  onColumnsChange: (next: string[]) => void;
  showDateRange?: boolean;
  from?: string;
  to?: string;
  fromAriaLabel?: string;
  toAriaLabel?: string;
  dateError?: string | null;
  onFromChange?: (value: string) => void;
  onToChange?: (value: string) => void;
  resetLabel: string;
  onSubmit?: () => void;
  onReset: () => void;
};

/**
 * Single-row filter bar rendered inside the Admin table card (matching mockup tables.js).
 */
export function AdminTableToolbar({
  searchAriaLabel,
  searchPlaceholder,
  query,
  onQueryChange,
  statusAriaLabel,
  allStatusesLabel,
  statusOptions,
  status = "",
  onStatusChange,
  columnsLabel,
  columnsAriaLabel,
  columns,
  selectedColumns,
  onColumnsChange,
  showDateRange = false,
  from = "",
  to = "",
  fromAriaLabel,
  toAriaLabel,
  dateError,
  onFromChange,
  onToChange,
  resetLabel,
  onSubmit,
  onReset,
}: Props) {
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit?.();
  };

  return (
    <form className={styles.filters} onSubmit={handleSubmit} noValidate>
      <label className={styles.searchWrap}>
        <Search size={17} className={styles.searchIcon} aria-hidden="true" />
        <input
          type="search"
          className={styles.searchInput}
          aria-label={searchAriaLabel}
          placeholder={searchPlaceholder}
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
      </label>

      {statusOptions && onStatusChange && (
        <select
          className={styles.statusSelect}
          aria-label={statusAriaLabel}
          value={status}
          onChange={(event) => onStatusChange(event.target.value)}
        >
          <option value="">{allStatusesLabel}</option>
          {statusOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}

      <ColumnPicker
        label={columnsLabel}
        ariaLabel={columnsAriaLabel}
        columns={columns}
        selected={selectedColumns}
        onChange={onColumnsChange}
      />

      {showDateRange && onFromChange && onToChange && (
        <div className={styles.dates}>
          <input
            type="date"
            className={styles.dateInput}
            aria-label={fromAriaLabel}
            aria-invalid={dateError ? true : undefined}
            value={from}
            max={to || undefined}
            onChange={(event) => onFromChange(event.target.value)}
          />
          <span aria-hidden="true">–</span>
          <input
            type="date"
            className={styles.dateInput}
            aria-label={toAriaLabel}
            aria-invalid={dateError ? true : undefined}
            value={to}
            min={from || undefined}
            onChange={(event) => onToChange(event.target.value)}
          />
        </div>
      )}

      <button
        type="button"
        className={styles.reset}
        aria-label={resetLabel}
        title={resetLabel}
        onClick={onReset}
      >
        <RotateCcw size={17} aria-hidden="true" />
      </button>

      {dateError && (
        <p className={styles.error} role="alert">
          {dateError}
        </p>
      )}
    </form>
  );
}
