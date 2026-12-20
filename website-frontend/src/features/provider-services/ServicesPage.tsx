"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { CalendarClock, Eye, ImageOff, MoreHorizontal, Pause, Pencil, Play, Plus, Search, Send, Star, Store, Trash2 } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import RequireAuth from "@/components/layout/RequireAuth";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDate, formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { catalogErrorMessage, isNotProvider } from "@/marketplace/api/catalogApi";
import ConfirmModal from "@/features/orders/ConfirmModal";
import { type MyService, type ServiceStatus, owesFee, useDeleteService, useMyServices, useSetServiceStatus, useWalletRestriction } from "./api";
import styles from "./ServicesPage.module.css";

const TABS = ["ALL", "PUBLISHED", "PAUSED", "DRAFT", "HIDDEN"] as const;
type Tab = (typeof TABS)[number];

const inTab = (s: MyService, tab: Tab) =>
  tab === "ALL" ? true : tab === "HIDDEN" ? s.moderationHidden : s.status === tab && !s.moderationHidden;

const STATUS_TONE: Record<ServiceStatus, BadgeTone> = { PUBLISHED: "success", PAUSED: "warning", DRAFT: "neutral", ARCHIVED: "neutral" };

type Pending = { kind: "delete" | "pause"; service: MyService };

/** /provider/services: provider quan ly dich vu (dang ban, tam dung, nhap, bi an). */
export default function ServicesPage({ initialTab }: { initialTab?: string }) {
  return (
    <RequireAuth>
      <ServicesView initialTab={(TABS as readonly string[]).includes(initialTab ?? "") ? (initialTab as Tab) : "ALL"} />
    </RequireAuth>
  );
}

function ServicesView({ initialTab }: { initialTab: Tab }) {
  const t = useTranslations("myServices");
  const locale = useLocale();
  const toast = useToast();
  const session = useSession();
  const list = useMyServices(session.ready);
  const wallet = useWalletRestriction(session.isProvider);
  const setStatus = useSetServiceStatus();
  const remove = useDeleteService();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);

  const services = useMemo(() => list.data ?? [], [list.data]);
  const counts = useMemo(() => Object.fromEntries(TABS.map((k) => [k, services.filter((s) => inTab(s, k)).length])), [services]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services.filter((s) => inTab(s, tab) && (!q || s.title.toLowerCase().includes(q) || s.categoryName.toLowerCase().includes(q)));
  }, [services, tab, query]);

  const notProvider = list.isError && isNotProvider(list.error);
  const debt = owesFee(wallet.data);
  const createHref = localizedPagePath(locale, "service-form");

  const changeStatus = (service: MyService, status: ServiceStatus) =>
    setStatus.mutate({ serviceId: service.serviceId, status }, {
      onSuccess: () => {
        setPending(null);
        toast.show({ tone: "success", message: t(`done.${status}`, { p0: service.title }) });
      },
      onError: (err) => {
        const code = Number((err as { code?: number })?.code);
        toast.show({ tone: "danger", message: code === 1058 ? t("publishRestricted") : catalogErrorMessage(err) });
      },
    });

  const confirm = () => {
    if (!pending) return;
    if (pending.kind === "pause") return changeStatus(pending.service, "PAUSED");
    remove.mutate(pending.service.serviceId, {
      onSuccess: () => {
        setPending(null);
        toast.show({ tone: "success", message: t("deleted", { p0: pending.service.title }) });
      },
    });
  };

  if (notProvider) {
    return (
      <div className={clsx("wg-container", styles.page)}>
        <EmptyState
          icon={<Store size={28} strokeWidth={1.75} />}
          title={t("notProviderTitle")}
          description={t("notProviderText")}
          action={<Button asChild><Link href={localizedPagePath(locale, "provider-onboarding")}>{t("becomeProvider")}</Link></Button>}
        />
      </div>
    );
  }

  return (
    <div className={clsx("wg-container", styles.page)}>
      <header className={styles.head}>
        <div>
          <h1 className={styles.title}>{t("title")}</h1>
          <p className={styles.subtitle}>{t("subtitle")}</p>
        </div>
        <div className={styles.headActions}>
          <Button variant="secondary" asChild>
            <Link href={localizedPagePath(locale, "availability")}><CalendarClock size={16} aria-hidden="true" />{t("availability")}</Link>
          </Button>
          <Button asChild>
            <Link href={createHref}><Plus size={16} aria-hidden="true" />{t("create")}</Link>
          </Button>
        </div>
      </header>

      {debt && (
        <div className={styles.debt} role="alert">
          <p>{t("debt", { p0: formatVnd(Number(wallet.data?.outstandingFee ?? 0), locale) })}</p>
          <Button variant="dark" size="sm" asChild>
            <Link href={localizedPagePath(locale, "finance", { tab: "deposit", amount: String(Number(wallet.data?.outstandingFee ?? 0) || "") })}>{t("payFee")}</Link>
          </Button>
        </div>
      )}

      <div className={styles.toolbar}>
        <Tabs
          ariaLabel={t("statusTabs")}
          value={tab}
          onValueChange={(v) => setTab(v as Tab)}
          items={TABS.filter((k) => k !== "HIDDEN" || counts.HIDDEN > 0).map((k) => ({ value: k, label: t(`tab.${k}`), count: list.data ? counts[k] : undefined }))}
          className={styles.tabs}
        />
        <Input
          type="search"
          className={styles.search}
          leftIcon={<Search size={16} />}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchPlaceholder")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {list.isPending ? (
        <ListSkeleton />
      ) : list.isError ? (
        <ApiErrorState error={list.error} onRetry={() => list.refetch()} retrying={list.isFetching} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Store size={28} strokeWidth={1.75} />}
          title={services.length === 0 ? t("emptyTitle") : t("emptyFiltered")}
          description={services.length === 0 ? t("emptyText") : undefined}
          action={services.length === 0 ? <Button asChild><Link href={createHref}><Plus size={16} aria-hidden="true" />{t("create")}</Link></Button> : undefined}
        />
      ) : (
        <Card padding="none" className={clsx(styles.table, list.isFetching && styles.busy)} aria-busy={list.isFetching}>
          <div className={styles.rowHead} aria-hidden="true">
            <span>{t("colService")}</span>
            <span className={styles.right}>{t("colPrice")}</span>
            <span className={styles.right}>{t("colOrders")}</span>
            <span>{t("colRating")}</span>
            <span>{t("colStatus")}</span>
            <span />
          </div>
          <ul className={styles.rows}>
            {visible.map((s) => (
              <ServiceRow
                key={s.serviceId}
                service={s}
                busy={setStatus.isPending && setStatus.variables?.serviceId === s.serviceId}
                onPublish={() => changeStatus(s, "PUBLISHED")}
                onPause={() => setPending({ kind: "pause", service: s })}
                onDelete={() => setPending({ kind: "delete", service: s })}
              />
            ))}
          </ul>
        </Card>
      )}

      <ConfirmModal
        open={!!pending}
        onOpenChange={(v) => !v && setPending(null)}
        title={pending ? t(pending.kind === "delete" ? "deleteTitle" : "pauseTitle") : ""}
        description={pending ? t(pending.kind === "delete" ? "deleteText" : "pauseText", { p0: pending.service.title }) : undefined}
        confirmLabel={t(pending?.kind === "delete" ? "delete" : "pause")}
        variant={pending?.kind === "delete" ? "danger" : "primary"}
        busy={remove.isPending || setStatus.isPending}
        error={remove.isError ? catalogErrorMessage(remove.error) : undefined}
        onConfirm={confirm}
      />
    </div>
  );
}

function ServiceRow({ service: s, busy, onPublish, onPause, onDelete }: {
  service: MyService;
  busy: boolean;
  onPublish: () => void;
  onPause: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("myServices");
  const locale = useLocale();
  const editHref = localizedPagePath(locale, "service-form", { serviceId: s.serviceId });
  const viewHref = localizedPagePath(locale, "detail", { serviceId: s.serviceId });
  const live = s.status === "PUBLISHED" && !s.moderationHidden;

  return (
    <li className={clsx(styles.row, busy && styles.busy)}>
      <div className={styles.cellService}>
        <span className={styles.thumb}>
          {/* eslint-disable-next-line @next/next/no-img-element -- anh tu catalog-service */}
          {s.cover ? <img src={s.cover} alt="" loading="lazy" /> : <ImageOff size={18} aria-hidden="true" />}
        </span>
        <div className={styles.svcText}>
          <Link href={editHref} className={styles.svcTitle}>{s.title || t("untitled")}</Link>
          <span className={styles.meta}>
            {s.categoryName && <span>{s.categoryName}</span>}
            <Badge tone="neutral" size="sm">{t(s.executionType === "ONSITE" ? "typeOnsite" : "typeDigital")}</Badge>
            {s.updatedAt && <span>{t("updated", { p0: formatDate(s.updatedAt, locale) })}</span>}
          </span>
          {s.moderationHidden && <span className={styles.modNote}>{t("hiddenNote", { p0: s.moderationReason || t("noReason") })}</span>}
        </div>
      </div>
      <div className={clsx(styles.cell, styles.right, styles.price)} data-label={t("colPrice")}>{formatVnd(s.basePrice, locale)}</div>
      <div className={clsx(styles.cell, styles.right)} data-label={t("colOrders")}>{s.orderCount}</div>
      <div className={styles.cell} data-label={t("colRating")}>
        {s.reviewCount > 0 ? (
          <span className={styles.rating}><Star size={14} aria-hidden="true" />{s.avgRating.toFixed(1)}<span className={styles.muted}>({s.reviewCount})</span></span>
        ) : <span className={styles.muted}>{t("noReviews")}</span>}
      </div>
      <div className={styles.cell}>
        {s.moderationHidden
          ? <Badge tone="danger" size="sm">{t("status.HIDDEN")}</Badge>
          : <Badge tone={STATUS_TONE[s.status]} size="sm" dot>{t(`status.${s.status}`)}</Badge>}
      </div>
      <div className={styles.actions}>
        <Button variant="ghost" size="sm" asChild>
          <Link href={editHref}><Pencil size={14} aria-hidden="true" />{t("edit")}</Link>
        </Button>
        <Menu.Root modal={false}>
          <Menu.Trigger asChild>
            <button type="button" className={styles.more} aria-label={t("moreFor", { p0: s.title })} disabled={busy}>
              <MoreHorizontal size={18} />
            </button>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content align="end" sideOffset={4} className={styles.menu}>
              {live && (
                <Menu.Item asChild className={styles.menuItem}>
                  <Link href={viewHref}><Eye size={15} />{t("view")}</Link>
                </Menu.Item>
              )}
              {s.status === "PUBLISHED" && (
                <Menu.Item className={styles.menuItem} onSelect={onPause}><Pause size={15} />{t("pause")}</Menu.Item>
              )}
              {s.status === "PAUSED" && (
                <Menu.Item className={styles.menuItem} onSelect={onPublish}><Play size={15} />{t("resume")}</Menu.Item>
              )}
              {s.status === "DRAFT" && (
                <Menu.Item className={styles.menuItem} onSelect={onPublish}><Send size={15} />{t("publish")}</Menu.Item>
              )}
              <Menu.Separator className={styles.menuSep} />
              <Menu.Item className={clsx(styles.menuItem, styles.menuDanger)} onSelect={onDelete}><Trash2 size={15} />{t("delete")}</Menu.Item>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </div>
    </li>
  );
}

function ListSkeleton() {
  return (
    <Card padding="none" className={styles.table} aria-busy="true">
      <ul className={styles.rows}>
        {Array.from({ length: 4 }, (_, i) => (
          <li key={i} className={styles.row}>
            <div className={styles.cellService}>
              <Skeleton width={88} height={56} />
              <div className={styles.svcText}><Skeleton width="80%" height={16} /><Skeleton width={150} height={12} /></div>
            </div>
            <div className={styles.cell}><Skeleton width={80} height={14} /></div>
            <div className={styles.cell}><Skeleton width={30} height={14} /></div>
            <div className={styles.cell}><Skeleton width={60} height={14} /></div>
            <div className={styles.cell}><Skeleton width={80} height={20} /></div>
            <div className={styles.cell} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
