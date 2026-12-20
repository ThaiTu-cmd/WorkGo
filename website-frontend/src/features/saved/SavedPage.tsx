"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { Bookmark, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import RequireAuth from "@/components/layout/RequireAuth";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { localizedPagePath } from "@/lib/routes";
import { useSavedServices, useToggleSaved } from "@/features/catalog/saved";
import { ServiceCard, ServiceCardSkeleton, ServiceGrid } from "@/features/catalog/ServiceCard";
import styles from "./SavedPage.module.css";

const PAGE_SIZE = 12;

export default function SavedPage() {
  return (
    <RequireAuth>
      <SavedList />
    </RequireAuth>
  );
}

function SavedList() {
  const t = useTranslations("savedServices");
  const locale = useLocale();
  const toast = useToast();
  const [page, setPage] = useState(0);
  // Bo luu van giu the tren trang (tim rong) de bam lai neu lo tay.
  const [unsaved, setUnsaved] = useState<Set<string>>(() => new Set());
  const { data, isPending, isError, error, refetch, isFetching } = useSavedServices(page, PAGE_SIZE);
  const toggle = useToggleSaved();

  const onToggle = (serviceId: string) => {
    const saveAgain = unsaved.has(serviceId);
    toggle.mutate(
      { serviceId, saved: saveAgain },
      {
        onSuccess: () => {
          setUnsaved((prev) => {
            const next = new Set(prev);
            if (saveAgain) next.delete(serviceId); else next.add(serviceId);
            return next;
          });
          toast.show({ tone: "success", message: t(saveAgain ? "savedAgain" : "removed") });
        },
      },
    );
  };

  const total = data ? Math.max(0, data.totalElements - unsaved.size) : 0;
  const changePage = (next: number) => {
    setPage(next);
    setUnsaved(new Set());
    window.scrollTo({ top: 0 });
  };

  return (
    <div className={clsx("wg-container", styles.page)}>
      <header className={styles.head}>
        <h1 className={styles.title}>{t("title")}</h1>
        {data && <p className={styles.count}>{t("count", { count: total })}</p>}
      </header>

      {isPending ? (
        <ServiceGrid busy>
          {Array.from({ length: 4 }, (_, i) => <ServiceCardSkeleton key={i} />)}
        </ServiceGrid>
      ) : isError ? (
        <ApiErrorState error={error} onRetry={() => refetch()} retrying={isFetching} />
      ) : data.services.length === 0 ? (
        <EmptyState
          icon={<Bookmark size={28} strokeWidth={1.75} />}
          title={t("emptyTitle")}
          description={t("emptyText")}
          action={<Button asChild><Link href={localizedPagePath(locale, "catalog")}>{t("browse")}</Link></Button>}
        />
      ) : (
        <>
          <ServiceGrid busy={isFetching}>
            {data.services.map((service) => (
              <ServiceCard
                key={service.serviceId}
                service={service}
                saved={!unsaved.has(service.serviceId)}
                savePending={toggle.isPending && toggle.variables?.serviceId === service.serviceId}
                onToggleSave={(s) => onToggle(s.serviceId)}
              />
            ))}
          </ServiceGrid>
          {data.totalPages > 1 && (
            <nav className={styles.pager} aria-label={t("pagination")}>
              <Button variant="secondary" size="sm" leftIcon={<ChevronLeft size={16} />} disabled={page === 0} onClick={() => changePage(page - 1)}>
                {t("previous")}
              </Button>
              <span className={styles.pageInfo}>{t("pageOf", { p0: page + 1, p1: data.totalPages })}</span>
              <Button variant="secondary" size="sm" rightIcon={<ChevronRight size={16} />} disabled={page + 1 >= data.totalPages} onClick={() => changePage(page + 1)}>
                {t("next")}
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
