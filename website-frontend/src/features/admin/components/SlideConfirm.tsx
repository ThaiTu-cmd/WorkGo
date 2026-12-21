"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import clsx from "clsx";
import { Button } from "@/components/ui/Button";
import styles from "./SlideConfirm.module.css";

type Props = {
  triggerLabel: string;
  sliderLabel: string;
  tone?: "positive" | "danger";
  buttonVariant?: "dark" | "secondary" | "danger";
  disabled?: boolean;
  loading?: boolean;
  onConfirm: () => void | Promise<unknown>;
  onOpenChange?: (open: boolean) => void;
};

/**
 * Confirmation slider matching docs/trungtu-fe/admin-mockup/payout-confirm.png:
 * - Trigger button opens a crisp floating bubble over a blurred backdrop.
 * - Thumb renders only the `>` chevron, green (positive) or red (danger).
 * - Escape or backdrop click cancels without submitting and restores focus to trigger.
 */
export function SlideConfirm({
  triggerLabel,
  sliderLabel,
  tone = "positive",
  buttonVariant = "dark",
  disabled = false,
  loading = false,
  onConfirm,
  onOpenChange,
}: Props) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const sliderRef = useRef<HTMLInputElement>(null);
  const confirmedRef = useRef(false);

  const setOpenState = useCallback(
    (next: boolean) => {
      setOpen(next);
      onOpenChange?.(next);
    },
    [onOpenChange],
  );

  const cancel = useCallback(() => {
    setValue(0);
    setOpenState(false);
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, [setOpenState]);

  useEffect(() => {
    if (!open) return;
    confirmedRef.current = false;
    window.requestAnimationFrame(() => {
      sliderRef.current?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        cancel();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, cancel]);

  const handlePointerDown = (event: PointerEvent<HTMLInputElement>) => {
    const target = event.currentTarget;
    const bounds = target.getBoundingClientRect();
    const thumbRadius = bounds.height / 2;
    const fraction = value / 100;
    const thumbCenter = bounds.left + thumbRadius + (bounds.width - 2 * thumbRadius) * fraction;
    if (Math.abs(event.clientX - thumbCenter) > thumbRadius + 6) {
      event.preventDefault();
    }
  };

  const handleValueChange = (nextValue: number) => {
    setValue(nextValue);
    if (nextValue >= 100 && !confirmedRef.current) {
      confirmedRef.current = true;
      setValue(0);
      setOpenState(false);
      // Mutations display API errors through their onError callbacks.
      void Promise.resolve(onConfirm()).catch(() => undefined);
    }
  };

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        variant={buttonVariant}
        disabled={disabled || loading}
        loading={loading}
        aria-expanded={open}
        onClick={() => {
          setValue(0);
          setOpenState(true);
        }}
      >
        {triggerLabel}
      </Button>

      {open && (
        <div
          className={styles.veil}
          onClick={(event) => {
            if (event.target === event.currentTarget) cancel();
          }}
        >
          <div className={clsx(styles.bubble, tone === "danger" && styles.danger)}>
            <input
              ref={sliderRef}
              type="range"
              className={styles.slider}
              min={0}
              max={100}
              step={1}
              value={value}
              aria-label={sliderLabel}
              onPointerDown={handlePointerDown}
              onChange={(event) => handleValueChange(Number(event.target.value))}
              onKeyDown={(event) => {
                if (event.key === "Tab") {
                  event.preventDefault();
                } else if (event.key === "End") {
                  event.preventDefault();
                  handleValueChange(100);
                }
              }}
            />
          </div>
        </div>
      )}
    </>
  );
}
