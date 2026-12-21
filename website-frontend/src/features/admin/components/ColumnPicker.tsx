"use client";

import { useEffect, useId, useRef, useState } from "react";
import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import { toggleSearchColumn } from "../adminFilter";
import styles from "./ColumnPicker.module.css";

export type ColumnOption = {
  key: string;
  label: string;
};

type Props = {
  label: string;
  ariaLabel: string;
  columns: readonly ColumnOption[];
  selected: readonly string[];
  onChange: (next: string[]) => void;
  compact?: boolean;
};

export function ColumnPicker({ label, ariaLabel, columns, selected, onChange, compact }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const activeCount = selected.length;

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={styles.picker} data-picker-open={open ? "true" : undefined}>
      <button
        ref={triggerRef}
        type="button"
        className={clsx(styles.trigger, compact && styles.compact)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={activeCount ? `${ariaLabel} (${activeCount})` : ariaLabel}
        data-active={activeCount > 0 ? "true" : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <span>{label}</span>
        <ChevronDown size={14} className={styles.chevron} aria-hidden="true" />
      </button>

      {open && (
        <fieldset id={panelId} className={styles.panel} aria-label={ariaLabel}>
          {columns.map((column) => (
            <label key={column.key} className={styles.option}>
              <input
                type="checkbox"
                checked={selected.includes(column.key)}
                onChange={() => onChange(toggleSearchColumn(selected, column.key))}
              />
              <span>{column.label}</span>
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}
