"use client";

import { useState, type FormEvent } from "react";
import { Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { adminApi } from "@/components/shell/backend";
import { ActorBadge, Notice, StatusBadge, errorMessage, shortId } from "./ui";
import { UUID_PATTERN } from "./identityWorkspaceModel";
import styles from "./admin.module.css";

export type PickedProvider = {
  providerProfileId: string;
  businessName?: string;
  providerType?: string;
  verificationStatus?: string;
  userId?: string;
};

export default function ProviderPicker({
  value,
  onChange,
  label,
  disabled = false,
}: {
  value: PickedProvider | null;
  onChange: (provider: PickedProvider | null) => void;
  label?: string;
  disabled?: boolean;
}) {
  const t = useTranslations("adminOperations");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PickedProvider[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSearch = async (event?: FormEvent) => {
    event?.preventDefault();
    const term = query.trim();
    if (!term || searching || disabled) return;
    setSearching(true);
    setError(null);
    try {
      const listRes = await adminApi.listProviders({ status: "ALL", query: term, page: 0, size: 8 });
      const rows = (listRes?.result?.data ?? []) as PickedProvider[];
      if (rows.length === 0 && UUID_PATTERN.test(term)) {
        try {
          const singleRes = await adminApi.getProvider(term);
          const single = singleRes?.result as PickedProvider | undefined;
          setResults(single?.providerProfileId ? [single] : []);
          return;
        } catch {
          setResults([]);
          return;
        }
      }
      setResults(rows);
    } catch (err) {
      setError(errorMessage(err, t));
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className={styles.stack} style={{ gap: 8 }}>
      <div className={styles.field}>
        <span>{label ?? t("pickerLabel")}</span>
        <div className={styles.pickerRow}>
          <input
            type="text"
            aria-label={label ?? t("pickerLabel")}
            placeholder={t("pickerPlaceholder")}
            value={query}
            disabled={disabled}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void runSearch();
              }
            }}
          />
          <button
            type="button"
            className={styles.btn}
            disabled={disabled || searching || !query.trim()}
            onClick={() => void runSearch()}
          >
            <Search size={14} aria-hidden="true" />
            {searching ? t("loading") : t("pickerSearch")}
          </button>
        </div>
      </div>

      {value && (
        <div className={styles.pickerSelected}>
          <div className={styles.pickerSelectedInfo}>
            <span className={styles.cellSub}>{t("pickerSelected")}</span>
            <strong>{value.businessName || t("providerUnnamed")}</strong>
            <span className={styles.mono} title={value.providerProfileId}>{shortId(value.providerProfileId)}</span>
            {value.userId && <ActorBadge id={value.userId} />}
            {value.verificationStatus && <StatusBadge status={value.verificationStatus} />}
          </div>
          <button
            type="button"
            className={styles.btn}
            disabled={disabled}
            onClick={() => {
              onChange(null);
            }}
            aria-label={t("pickerClear")}
          >
            <X size={14} aria-hidden="true" /> {t("pickerClear")}
          </button>
        </div>
      )}

      {error && <Notice tone="error">{error}</Notice>}

      {results && (
        results.length === 0 ? (
          <p className={styles.cellSub}>{t("pickerEmpty")}</p>
        ) : (
          <ul className={styles.pickerResults} role="listbox" aria-label={label ?? t("pickerLabel")}>
            {results.map((item) => {
              const selected = value?.providerProfileId === item.providerProfileId;
              return (
                <li key={item.providerProfileId}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={styles.pickerResultBtn}
                    disabled={disabled}
                    onClick={() => {
                      onChange(item);
                      setResults(null);
                      setQuery("");
                    }}
                  >
                    <div className={styles.pickerResultMain}>
                      <span className={styles.cellMain}>{item.businessName || t("providerUnnamed")}</span>
                      <span className={styles.mono}>{shortId(item.providerProfileId)}</span>
                    </div>
                    <div className={styles.badgeRow}>
                      {item.userId && <ActorBadge id={item.userId} copyable={false} />}
                      {item.verificationStatus && <StatusBadge status={item.verificationStatus} />}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )
      )}
    </div>
  );
}
