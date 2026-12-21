"use client";

import { Eye } from "lucide-react";
import { useTranslations } from "next-intl";
import shared from "./AdminShared.module.css";

export function ReadOnlyNotice() {
  const t = useTranslations("admin");
  return (
    <div className={shared.readOnlyNotice}>
      <Eye size={16} aria-hidden="true" />
      <span>{t("common.readOnlyNotice")}</span>
    </div>
  );
}
