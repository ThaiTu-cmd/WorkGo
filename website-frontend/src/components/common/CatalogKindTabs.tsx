"use client";

import { BriefcaseBusiness, LayoutGrid } from "lucide-react";
import { useTranslations } from "next-intl";
import styles from "./CatalogKindTabs.module.css";

type Kind = "services" | "jobs";

// Thanh chuyển "Dịch vụ | Việc làm" dùng chung cho trang Danh mục và trang Tìm việc (mục 10 góp ý lần 1).
export default function CatalogKindTabs({ active, onChange }: { active: Kind; onChange: (kind: Kind) => void }) {
  const t = useTranslations("header");
  const items: Array<{ id: Kind; label: string; Icon: typeof LayoutGrid }> = [
    { id: "services", label: t("catalogServices"), Icon: LayoutGrid },
    { id: "jobs", label: t("catalogJobs"), Icon: BriefcaseBusiness },
  ];
  return (
    <div className={styles.tabs} role="tablist" aria-label={t("navCatalog")}>
      {items.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={active === id}
          className={`${styles.tab} ${active === id ? styles.active : ""}`}
          onClick={() => active !== id && onChange(id)}
        >
          <Icon size={16} aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
