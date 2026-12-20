"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, ChevronRight as Arrow, Package, Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { Tabs } from "@/components/ui/Tabs";
import RequireAuth from "@/components/layout/RequireAuth";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatDateTime, formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { orderLabel } from "@/marketplace/utils/orderNumber";
import { ACTIVE_STATUSES, type Order, type OrderRole, type OrderStatus, useClientName, useMyOrders, useNow, useProviderName } from "./api";
import { milestone } from "./milestone";
import OrderStatusBadge, { ExecutionBadge } from "./OrderStatusBadge";
import styles from "./OrdersPage.module.css";

const TABS = ["ACTIVE", "PENDING_PAYMENT", "IN_PROGRESS", "DELIVERED", "COMPLETED", "CANCELLED"] as const;
type Tab = (typeof TABS)[number];

const inTab = (o: Order, tab: Tab) =>
  tab === "ACTIVE" ? ACTIVE_STATUSES.includes(o.orderStatus)
    : tab === "IN_PROGRESS" ? o.orderStatus === "IN_PROGRESS" || o.orderStatus === "CONFIRMED"
      : tab === "PENDING_PAYMENT" ? o.orderStatus === "PENDING_PAYMENT" || o.orderStatus === "PENDING_PROVIDER"
        : o.orderStatus === tab;

/** /orders?role=selling&tab= : don minh mua (khach) va don minh ban (provider). */
export default function OrdersPage({ initialRole, initialTab }: { initialRole?: string; initialTab?: string }) {
  return (
    <RequireAuth>
      <OrdersList
        initialRole={initialRole === "selling" ? "PROVIDER" : "CLIENT"}
        initialTab={(TABS as readonly string[]).includes(initialTab ?? "") ? (initialTab as Tab) : "ACTIVE"}
      />
    </RequireAuth>
  );
}

function OrdersList({ initialRole, initialTab }: { initialRole: OrderRole; initialTab: Tab }) {
  const t = useTranslations("orders");
  const locale = useLocale();
  const router = useRouter();
  const session = useSession();
  const [role, setRole] = useState<OrderRole>(initialRole);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState("");
  const now = useNow();
  const effectiveRole: OrderRole = session.isProvider ? role : "CLIENT";
  const list = useMyOrders(effectiveRole, page);

  const syncUrl = (nextRole: OrderRole, nextTab: Tab) => {
    const q = new URLSearchParams();
    if (nextRole === "PROVIDER") q.set("role", "selling");
    if (nextTab !== "ACTIVE") q.set("tab", nextTab);
    const qs = q.toString();
    router.replace(`${localizedPagePath(locale, "orders")}${qs ? `?${qs}` : ""}`, { scroll: false });
  };
  const switchRole = (next: OrderRole) => {
    if (next === role) return;
    setRole(next);
    setPage(0);
    syncUrl(next, tab);
  };
  const switchTab = (next: string) => {
    setTab(next as Tab);
    syncUrl(effectiveRole, next as Tab);
  };

  const orders = useMemo(() => list.data?.orders ?? [], [list.data]);
  const counts = useMemo(() => Object.fromEntries(TABS.map((k) => [k, orders.filter((o) => inTab(o, k)).length])), [orders]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => inTab(o, tab) && (!q
      || orderLabel(o).toLowerCase().includes(q)
      || o.orderNumber?.toLowerCase().includes(q)
      || o.title?.toLowerCase().includes(q)));
  }, [orders, tab, query]);

  const changePage = (next: number) => {
    setPage(next);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className={clsx("wg-container", styles.page)}>
      <header className={styles.head}>
        <div>
          <h1 className={styles.title}>{t("title")}</h1>
          <p className={styles.subtitle}>{t(effectiveRole === "CLIENT" ? "subtitleBuying" : "subtitleSelling")}</p>
        </div>
        {session.isProvider && (
          <div className={styles.roleSwitch} role="group" aria-label={t("roleLabel")}>
            {(["CLIENT", "PROVIDER"] as const).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={effectiveRole === r}
                className={clsx(styles.roleBtn, effectiveRole === r && styles.roleOn)}
                onClick={() => switchRole(r)}
              >
                {t(r === "CLIENT" ? "buying" : "selling")}
              </button>
            ))}
          </div>
        )}
      </header>

      <div className={styles.toolbar}>
        <Tabs
          ariaLabel={t("statusTabs")}
          value={tab}
          onValueChange={switchTab}
          items={TABS.map((k) => ({ value: k, label: t(`tab.${k}`), count: list.data ? counts[k] : undefined }))}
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
          icon={<Package size={28} strokeWidth={1.75} />}
          title={orders.length === 0 ? t(effectiveRole === "CLIENT" ? "emptyBuying" : "emptySelling") : t("emptyFiltered")}
          description={orders.length === 0 ? t(effectiveRole === "CLIENT" ? "emptyBuyingText" : "emptySellingText") : undefined}
          action={orders.length === 0 && effectiveRole === "CLIENT"
            ? <Button asChild><Link href={localizedPagePath(locale, "catalog")}>{t("browse")}</Link></Button>
            : undefined}
        />
      ) : (
        <>
          <Card padding="none" className={clsx(styles.table, list.isFetching && styles.busy)} aria-busy={list.isFetching}>
            <div className={styles.rowHead} aria-hidden="true">
              <span>{t("colService")}</span>
              <span>{t(effectiveRole === "CLIENT" ? "colSeller" : "colBuyer")}</span>
              <span>{t("colNext")}</span>
              <span className={styles.right}>{t(effectiveRole === "CLIENT" ? "colTotal" : "colEarning")}</span>
              <span>{t("colStatus")}</span>
            </div>
            <ul className={styles.rows}>
              {visible.map((o) => <OrderRow key={o.orderId} order={o} role={effectiveRole} now={now} />)}
            </ul>
          </Card>
          {list.data.totalPages > 1 && (
            <nav className={styles.pager} aria-label={t("pagination")}>
              <Button variant="secondary" size="sm" leftIcon={<ChevronLeft size={16} />} disabled={page === 0} onClick={() => changePage(page - 1)}>
                {t("previous")}
              </Button>
              <span className={styles.pageInfo}>{t("pageOf", { p0: page + 1, p1: list.data.totalPages })}</span>
              <Button variant="secondary" size="sm" rightIcon={<ChevronRight size={16} />} disabled={page + 1 >= list.data.totalPages} onClick={() => changePage(page + 1)}>
                {t("next")}
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

function Counterpart({ order, role }: { order: Order; role: OrderRole }) {
  const t = useTranslations("orders");
  const provider = useProviderName(role === "CLIENT" ? order.providerId : undefined);
  const client = useClientName(role === "PROVIDER" ? order.clientId : undefined);
  const q = role === "CLIENT" ? provider : client;
  if (q.isPending && q.fetchStatus !== "idle") return <Skeleton width={90} height={14} />;
  return <>{q.data || t(role === "CLIENT" ? "unknownSeller" : "unknownBuyer")}</>;
}

export function NextStep({ order, role, now }: { order: Order; role: OrderRole; now: number }) {
  const t = useTranslations("orders.next");
  const locale = useLocale();
  const m = milestone(order, role, now);
  return (
    <span className={clsx(styles.next, m.warn && styles.nextWarn)}>
      {t(m.key, { at: m.at ? formatDateTime(m.at, locale) : "—", hours: m.hours ?? 0, known: m.hours === undefined ? "no" : "yes" })}
    </span>
  );
}

function OrderRow({ order, role, now }: { order: Order; role: OrderRole; now: number }) {
  const t = useTranslations("orders");
  const locale = useLocale();
  const href = localizedPagePath(locale, "orders", { orderId: order.orderId });
  const amount = role === "CLIENT" ? order.totalAmount : order.providerNetAmount;
  return (
    <li className={styles.row}>
      <Link href={href} className={styles.rowLink} aria-label={t("openOrder", { p0: orderLabel(order) })} />
      <div className={styles.cellService}>
        <span className={styles.svcTitle}>{order.title || t("untitled")}</span>
        <span className={styles.meta}>
          <span title={order.orderNumber}>{orderLabel(order)}</span>
          <ExecutionBadge type={order.executionType} />
          <span>{formatDateTime(order.placedAt || order.createdAt, locale)}</span>
        </span>
      </div>
      <div className={styles.cell} data-label={t(role === "CLIENT" ? "colSeller" : "colBuyer")}>
        <Counterpart order={order} role={role} />
      </div>
      <div className={styles.cell} data-label={t("colNext")}>
        <NextStep order={order} role={role} now={now} />
      </div>
      <div className={clsx(styles.cell, styles.right, styles.amount)} data-label={t(role === "CLIENT" ? "colTotal" : "colEarning")}>
        {formatVnd(amount, locale)}
      </div>
      <div className={clsx(styles.cell, styles.statusCell)}>
        <OrderStatusBadge status={order.orderStatus as OrderStatus} cash={order.paymentMethod === "CASH"} />
        <Arrow size={16} className={styles.chev} aria-hidden="true" />
      </div>
    </li>
  );
}

function ListSkeleton() {
  return (
    <Card padding="none" className={styles.table} aria-busy="true">
      <ul className={styles.rows}>
        {Array.from({ length: 5 }, (_, i) => (
          <li key={i} className={styles.row}>
            <div className={styles.cellService}><Skeleton width="70%" height={16} /><Skeleton width={160} height={12} /></div>
            <div className={styles.cell}><Skeleton width={90} height={14} /></div>
            <div className={styles.cell}><Skeleton width={140} height={14} /></div>
            <div className={clsx(styles.cell, styles.right)}><Skeleton width={80} height={14} /></div>
            <div className={styles.cell}><Skeleton width={90} height={20} /></div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
