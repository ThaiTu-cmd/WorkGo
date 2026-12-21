"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import clsx from "clsx";
import { ChevronDown, Search } from "lucide-react";
import { Button, EmptyState, Input } from "@/components/ui";
import type { HelpFaqGroup } from "./content";
import styles from "./HelpPage.module.css";

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export default function FaqSection({ groups }: { groups: HelpFaqGroup[] }) {
  const t = useTranslations("help");
  const [query, setQuery] = useState("");
  const [activeGroup, setActiveGroup] = useState<string>("all");

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return groups
      .filter((group) => activeGroup === "all" || group.heading === activeGroup)
      .map((group) => ({
        heading: group.heading,
        items: q
          ? group.items.filter((item) => normalize(`${item.q} ${item.a}`).includes(q))
          : group.items,
      }))
      .filter((group) => group.items.length > 0);
  }, [groups, query, activeGroup]);

  const totalCount = filtered.reduce((sum, group) => sum + group.items.length, 0);

  return (
    <div className={styles.faqGroups}>
      <div className={styles.faqControls}>
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchLabel")}
          leftIcon={<Search size={18} aria-hidden="true" />}
        />

        <div className={styles.chipRow} role="group" aria-label={t("searchLabel")}>
          <button
            type="button"
            className={clsx(styles.chip, activeGroup === "all" && styles.chipActive)}
            aria-pressed={activeGroup === "all"}
            onClick={() => setActiveGroup("all")}
          >
            {t("allGroups")}
          </button>
          {groups.map((group) => (
            <button
              key={group.heading}
              type="button"
              className={clsx(styles.chip, activeGroup === group.heading && styles.chipActive)}
              aria-pressed={activeGroup === group.heading}
              onClick={() => setActiveGroup(group.heading)}
            >
              {group.heading}
            </button>
          ))}
        </div>

        <p className={styles.resultCount} aria-live="polite">
          {t("resultCount", { count: totalCount })}
        </p>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={t("noFaqMatches")}
          description={t("noFaqMatchesDesc")}
          action={
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setQuery("");
                setActiveGroup("all");
              }}
            >
              {t("clearSearch")}
            </Button>
          }
        />
      ) : (
        filtered.map((group) => (
          <section key={group.heading} className={styles.faqGroup}>
            <h2 className={styles.faqGroupHeading}>{group.heading}</h2>
            <div className={styles.accordionList}>
              {group.items.map((item) => (
                <details key={item.q} className={styles.faqDetails}>
                  <summary className={styles.faqSummary}>
                    <span>{item.q}</span>
                    <ChevronDown size={18} className={styles.faqChevron} aria-hidden="true" />
                  </summary>
                  <div className={styles.faqAnswer}>
                    <p>{item.a}</p>
                  </div>
                </details>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
