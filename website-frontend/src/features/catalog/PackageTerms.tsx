import { Clock, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import type { PackageView } from "./types";

/** Null delivery times are optional. Only a zero revision limit means no revisions. */
export function PackageTerms({ pkg, onsite, className }: { pkg: PackageView; onsite: boolean; className: string }) {
  const t = useTranslations("serviceDetail");
  const duration = onsite ? pkg.durationMinute : pkg.deliveryDays;
  if (onsite && !duration) return null;
  return (
    <ul className={className}>
      {duration != null && duration > 0 && (
        <li>
          <Clock size={16} aria-hidden="true" />
          {onsite ? t("duration", { p0: duration }) : t("delivery", { count: duration })}
        </li>
      )}
      {!onsite && (
        <li>
          <RotateCcw size={16} aria-hidden="true" />
          {pkg.revisionLimit == null ? t("unlimitedRevisions") : t("revisions", { count: pkg.revisionLimit })}
        </li>
      )}
    </ul>
  );
}
