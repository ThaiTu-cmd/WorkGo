"use client";

import styles from "./AdminTabs.module.css";

export type AdminTabOption<K extends string = string> = {
  key: K;
  label: string;
  count?: number;
};

type Props<K extends string> = {
  tabs: readonly AdminTabOption<K>[];
  active: K;
  onChange: (key: K) => void;
  ariaLabel?: string;
};

export function AdminTabs<K extends string>({ tabs, active, onChange, ariaLabel }: Props<K>) {
  return (
    <div className={styles.tabs} role="tablist" aria-label={ariaLabel}>
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          role="tab"
          aria-selected={tab.key === active}
          className={styles.tab}
          onClick={() => onChange(tab.key)}
        >
          {tab.label}
          {tab.count !== undefined ? ` (${tab.count})` : ""}
        </button>
      ))}
    </div>
  );
}
