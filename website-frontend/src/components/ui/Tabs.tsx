"use client";

import type { ReactNode } from "react";
import * as RadixTabs from "@radix-ui/react-tabs";
import clsx from "clsx";
import styles from "./Tabs.module.css";

export interface TabItem {
  value: string;
  label: ReactNode;
  /** Small count after the label, e.g. number of orders. */
  count?: number;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Panels keyed by tab value. Omit to use Tabs as a pure switcher. */
  panels?: Record<string, ReactNode>;
  className?: string;
  ariaLabel?: string;
}

/** Underlined tabs (Radix: arrow keys, roles and focus handled). */
export function Tabs({ items, value, defaultValue, onValueChange, panels, className, ariaLabel }: TabsProps) {
  return (
    <RadixTabs.Root
      value={value}
      defaultValue={defaultValue ?? items[0]?.value}
      onValueChange={onValueChange}
      className={clsx(styles.root, className)}
    >
      <RadixTabs.List className={styles.list} aria-label={ariaLabel}>
        {items.map((item) => (
          <RadixTabs.Trigger key={item.value} value={item.value} disabled={item.disabled} className={styles.trigger}>
            {item.label}
            {item.count !== undefined && <span className={styles.count}>{item.count}</span>}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {panels &&
        items.map((item) => (
          <RadixTabs.Content key={item.value} value={item.value} className={styles.panel}>
            {panels[item.value]}
          </RadixTabs.Content>
        ))}
    </RadixTabs.Root>
  );
}
