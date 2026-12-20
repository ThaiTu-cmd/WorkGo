"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/Button";
import styles from "./FilterDropdown.module.css";

export interface FilterDropdownProps {
  label: ReactNode;
  /** Co gia tri dang loc: nut to dam + vien dam. */
  active?: boolean;
  /** Noi dung o trong khung; nhan `close` de dong khi chon xong. */
  children: (close: () => void) => ReactNode;
  /** Co thi hien hang nut "Xoa" / "Ap dung" o duoi (bo loc nhap tay nhu khoang gia). */
  onApply?: () => void;
  onClear?: () => void;
  /** Goi moi lan mo, de nap lai gia tri nhap tam tu URL. */
  onOpen?: () => void;
  align?: "start" | "end";
}

/** Nut bo loc kieu Fiverr: bam mo khung nho ngay duoi; dien thoai thi hien thanh khung truot tu duoi len. */
export function FilterDropdown({ label, active, children, onApply, onClear, onOpen, align = "start" }: FilterDropdownProps) {
  const t = useTranslations("catalog");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    rootRef.current?.querySelector<HTMLElement>(`[id="${panelId}"] input, [id="${panelId}"] button`)?.focus();
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, panelId]);

  const close = () => setOpen(false);

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        ref={buttonRef}
        type="button"
        className={clsx(styles.trigger, active && styles.active, open && styles.open)}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          if (!open) onOpen?.();
          setOpen((v) => !v);
        }}
      >
        {label}
        <ChevronDown size={16} className={styles.chevron} aria-hidden="true" />
      </button>
      {open && (
        <>
          <button type="button" className={styles.backdrop} aria-label={t("closeFilter")} tabIndex={-1} onClick={close} />
          <div id={panelId} className={clsx(styles.panel, align === "end" && styles.alignEnd)} role="group">
            <div className={styles.body}>{children(close)}</div>
            {onApply && (
              <div className={styles.footer}>
                <Button variant="ghost" size="sm" onClick={() => { onClear?.(); close(); }}>{t("clear")}</Button>
                <Button variant="dark" size="sm" onClick={() => { onApply(); close(); }}>{t("apply")}</Button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Mot dong lua chon (radio) trong khung bo loc. */
export function FilterOption({ checked, onSelect, children }: { checked: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={checked} className={clsx(styles.option, checked && styles.optionChecked)} onClick={onSelect}>
      <span className={styles.radio} aria-hidden="true" />
      <span>{children}</span>
    </button>
  );
}
