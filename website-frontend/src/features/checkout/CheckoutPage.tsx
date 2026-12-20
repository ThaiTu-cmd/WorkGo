"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { BadgeCheck, Check, Clock, Gift, Lock, RotateCcw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton, SkeletonText } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import RequireAuth from "@/components/layout/RequireAuth";
import { useSiteNav } from "@/components/layout/SiteNav";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { classifyApiError } from "@/lib/api/errors";
import { formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { isOrderable, orderApi, orderErrorMessage } from "@/marketplace/api/orderApi";
import { newIdempotencyKey, paymentApi } from "@/marketplace/api/paymentApi";
import { useServiceDetail } from "@/features/catalog/queries";
import type { ServiceDetailData } from "@/features/catalog/types";
import { checkoutHref, parseAddonIds } from "./checkoutLink";
import { OnsiteBooking, formatOrderAddress, type Booking } from "./OnsiteBooking";
import styles from "./CheckoutPage.module.css";

type RewardQuote = { reference: string; points: number; inputHash: string; expiresAt: string };
type Method = "WALLET" | "CASH";

// Ma loi cua order-service co cau rieng trong tu dien orderWallet.
const WALLET_ERROR_KEYS: Record<number, string> = {
  2006: "cashNotAllowed", 2007: "cashLimit", 2008: "cashBusy", 2009: "providerRestricted", 3049: "creationKeyInvalid", 3050: "creationKeyConflict",
};

const isExpired = (q: RewardQuote) => Date.parse(q.expiresAt) <= Date.now();

export default function CheckoutPage({ serviceId }: { serviceId?: string }) {
  const t = useTranslations("checkout");
  const locale = useLocale();
  if (!serviceId) {
    return (
      <div className="wg-container">
        <EmptyState
          title={t("noServiceTitle")}
          description={t("noServiceText")}
          action={<Button asChild><Link href={localizedPagePath(locale, "catalog")}>{t("browse")}</Link></Button>}
        />
      </div>
    );
  }
  return (
    <RequireAuth>
      <CheckoutLoader serviceId={serviceId} />
    </RequireAuth>
  );
}

function CheckoutLoader({ serviceId }: { serviceId: string }) {
  const t = useTranslations("checkout");
  const locale = useLocale();
  const { data: service, isPending, isError, error, refetch, isFetching } = useServiceDetail(serviceId);

  if (isPending) return <CheckoutSkeleton />;
  if (isError) {
    return (
      <div className="wg-container">
        {classifyApiError(error).kind === "notFound" ? (
          <EmptyState
            title={t("serviceGoneTitle")}
            description={t("serviceGoneText")}
            action={<Button asChild variant="secondary"><Link href={localizedPagePath(locale, "catalog")}>{t("browse")}</Link></Button>}
          />
        ) : (
          <ApiErrorState error={error} onRetry={() => refetch()} retrying={isFetching} />
        )}
      </div>
    );
  }
  return <CheckoutForm service={service} />;
}

function CheckoutForm({ service }: { service: ServiceDetailData }) {
  const t = useTranslations("checkout");
  const walletT = useTranslations("orderWallet");
  const locale = useLocale();
  const router = useRouter();
  const sp = useSearchParams();
  const toast = useToast();
  const { navigate } = useSiteNav();

  const pkg = service.packages[0];
  const isOnsite = service.executionType === "ONSITE";
  const orderable = isOrderable(service.executionType) && !!pkg;
  // Add-on tren URL; id la/da bi go thi bo qua.
  const addonIds = parseAddonIds(sp.get("addons")).filter((id) => service.addons.some((a) => a.id === id));
  const addons = service.addons.filter((a) => addonIds.includes(a.id));
  const subtotal = (pkg?.price ?? 0) + addons.reduce((sum, a) => sum + a.price, 0);

  const [booking, setBooking] = useState<Booking>({ slot: null, address: null });
  const [chosenMethod, setMethod] = useState<Method>("WALLET");
  const method: Method = isOnsite ? chosenMethod : "WALLET";
  const [agreed, setAgreed] = useState(false);
  const [formError, setFormError] = useState("");
  // Cung mot lan bam (cung noi dung) thi gui lai cung Idempotency-Key, tranh tao 2 don.
  const attempt = useRef<{ base: string; key: string; payload: Record<string, unknown> } | null>(null);

  const toggleAddon = (id: string) => {
    const next = addonIds.includes(id) ? addonIds.filter((x) => x !== id) : [...addonIds, id];
    router.replace(checkoutHref(locale, service.serviceId, next), { scroll: false });
  };

  const quoteBody = { serviceId: service.serviceId, packageId: pkg?.id, addonIds };
  const quote = useQuery({
    queryKey: ["order", "rewardQuote", quoteBody],
    queryFn: async () => {
      const q = (await orderApi.getRewardQuote(quoteBody))?.result as RewardQuote | undefined;
      if (!q?.reference || !Number.isInteger(q.points) || !q.expiresAt) throw new Error("invalid reward quote");
      return q;
    },
    enabled: !!pkg,
    staleTime: 60_000,
    meta: { silent: true },
  });
  const fee = useQuery({
    queryKey: ["payment", "feePolicy"],
    queryFn: async () => (await paymentApi.getCurrentFeePolicy())?.result as { successFeeRate?: number | string } | null,
    staleTime: 5 * 60_000,
    meta: { silent: true },
  });
  const feeRate = fee.data?.successFeeRate;
  const providerFee = feeRate == null ? null : Math.round(subtotal * Number(feeRate));

  const bookingReady = !isOnsite || (!!booking.slot && !!booking.address);

  const create = useMutation({
    meta: { silent: true },
    mutationFn: async () => {
      const body: Record<string, unknown> = {
        serviceId: service.serviceId,
        packageId: pkg!.id,
        addonIds,
        paymentMethod: method,
        ...(isOnsite && booking.slot && booking.address
          ? { bookingSlotId: booking.slot.bookingSlotId, address: formatOrderAddress(booking.address) }
          : {}),
      };
      const base = JSON.stringify(body);
      if (attempt.current?.base !== base) {
        // Bao gia thuong het han thi lay lai truoc khi gui.
        let q = quote.data;
        if (!q || isExpired(q)) q = (await quote.refetch()).data;
        if (!q) throw Object.assign(new Error("quote"), { quoteMissing: true });
        attempt.current = { base, key: newIdempotencyKey(), payload: { ...body, rewardQuoteRef: q.reference } };
      }
      const res = await orderApi.createOrder(attempt.current.payload, attempt.current.key);
      const orderId = res?.result?.orderId as string | undefined;
      if (!orderId) throw new Error("no order id");
      return orderId;
    },
    onSuccess: (orderId) => {
      attempt.current = null;
      window.dispatchEvent(new Event("workgo-orders-changed"));
      if (method === "WALLET") {
        router.push(localizedPagePath(locale, "order-payment", { orderId }));
      } else {
        toast.show({ tone: "success", message: t("cashPlaced") });
        navigate("orders", { orderId });
      }
    },
    onError: (err: unknown) => {
      const e = err as { code?: number | string; status?: number; quoteMissing?: boolean };
      const walletKey = WALLET_ERROR_KEYS[Number(e.code)];
      const message = e.quoteMissing
        ? t("quoteMissing")
        : walletKey
          ? walletT(walletKey)
          : e.status
            ? orderErrorMessage(err)
            : t("createFailed");
      setFormError(message);
      toast.show({ tone: "danger", title: t("createFailedTitle"), message });
    },
  });

  const submit = () => {
    setFormError("");
    if (!agreed) return setFormError(t("mustAgree"));
    if (!bookingReady) return setFormError(t("needBooking"));
    create.mutate();
  };

  return (
    <div className={clsx("wg-container", styles.page)}>
      <ol className={styles.stepper} aria-label={t("steps")}>
        <li className={styles.stepDone}><span className={styles.stepDot}><Check size={14} /></span>{t("stepDetails")}</li>
        <li className={styles.stepLine} aria-hidden="true" />
        <li className={styles.stepActive} aria-current="step"><span className={styles.stepDot}>2</span>{t("stepConfirm")}</li>
        <li className={styles.stepLine} aria-hidden="true" />
        <li><span className={styles.stepDot}>3</span>{t("stepPay")}</li>
      </ol>

      <h1 className={styles.title}>{t("title")}</h1>

      <div className={styles.layout}>
        <div className={styles.main}>
          <Card padding="lg" as="section" className={styles.card}>
            <div className={styles.serviceRow}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={service.coverImage} alt="" className={styles.thumb} />
              <div className={styles.serviceInfo}>
                <Link href={localizedPagePath(locale, "detail", { serviceId: service.serviceId })} className={styles.serviceTitle}>{service.title}</Link>
                <p className={styles.seller}>
                  {service.provider.name}
                  {service.provider.isVerified && <BadgeCheck size={15} className={styles.verified} aria-label={t("verified")} />}
                </p>
              </div>
            </div>
            {pkg && (
              <ul className={styles.meta}>
                <li><Clock size={16} aria-hidden="true" />{pkg.durationMinute ? t("duration", { p0: pkg.durationMinute }) : t("delivery", { count: pkg.deliveryDays ?? 0 })}</li>
                {!isOnsite && <li><RotateCcw size={16} aria-hidden="true" />{t("revisions", { count: pkg.revisionLimit })}</li>}
              </ul>
            )}
            {pkg?.description && <p className={styles.muted}>{pkg.description}</p>}
          </Card>

          {service.addons.length > 0 && (
            <Card padding="lg" as="section" className={styles.card}>
              <h2 className={styles.cardTitle}>{t("addons")}</h2>
              <div className={styles.addonList}>
                {service.addons.map((a) => {
                  const checked = addonIds.includes(a.id);
                  return (
                    <label key={a.id} className={clsx(styles.option, checked && styles.selected)}>
                      <input type="checkbox" checked={checked} onChange={() => toggleAddon(a.id)} disabled={create.isPending} className={styles.srInput} />
                      <span className={styles.check} aria-hidden="true">{checked && <Check size={14} />}</span>
                      <span className={styles.optionText}>
                        <strong>{a.name}</strong>
                        {a.description && <small className={styles.muted}>{a.description}</small>}
                      </span>
                      <span className={styles.optionPrice}>+{formatVnd(a.price, locale)}</span>
                    </label>
                  );
                })}
              </div>
            </Card>
          )}

          {isOnsite && (
            <OnsiteBooking serviceId={service.serviceId} value={booking} onChange={setBooking} onAddAddress={() => navigate("address-book")} />
          )}

          <Card padding="lg" as="section" className={styles.card}>
            <h2 className={styles.cardTitle}>{walletT("method")}</h2>
            <div className={styles.methodList} role="radiogroup" aria-label={walletT("method")}>
              {(isOnsite ? (["WALLET", "CASH"] as const) : (["WALLET"] as const)).map((m) => (
                <label key={m} className={clsx(styles.option, method === m && styles.selected)}>
                  <input type="radio" name="method" value={m} checked={method === m} onChange={() => setMethod(m)} disabled={create.isPending} className={styles.srInput} />
                  <span className={styles.radio} aria-hidden="true" />
                  <span className={styles.optionText}>
                    <strong>{walletT(m)}</strong>
                    <small className={styles.muted}>{walletT(`${m}Detail`)}</small>
                  </span>
                </label>
              ))}
            </div>
          </Card>
        </div>

        <aside className={styles.aside} aria-label={t("summary")}>
          <Card padding="lg" className={styles.summary}>
            <div className={styles.summaryHead}>
              <h2 className={styles.cardTitle}>{t("summary")}</h2>
              <span className={styles.lock}><Lock size={13} aria-hidden="true" />{t("priceLocked")}</span>
            </div>
            <dl className={styles.rows}>
              <div><dt>{t("basePrice")}</dt><dd>{formatVnd(pkg?.price ?? 0, locale)}</dd></div>
              {addons.map((a) => (
                <div key={a.id} className={styles.rowMuted}><dt>+ {a.name}</dt><dd>{formatVnd(a.price, locale)}</dd></div>
              ))}
              {providerFee !== null && (
                <div className={styles.rowMuted}><dt>{walletT("estimatedFee")}</dt><dd>{formatVnd(providerFee, locale)}</dd></div>
              )}
            </dl>
            {providerFee !== null && <p className={styles.small}>{t("feeNote")}</p>}
            <div className={styles.total}>
              <span>{t("total")}</span>
              <strong>{formatVnd(subtotal, locale)}</strong>
            </div>

            {quote.data && quote.data.points > 0 && (
              <p className={styles.reward}><Gift size={16} aria-hidden="true" />{t("reward", { count: quote.data.points })}</p>
            )}

            <label className={styles.agree}>
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>{t("agree")}</span>
            </label>

            {!orderable && <p className={styles.warn} role="alert">{t("notOrderable")}</p>}
            {formError && <p className={styles.error} role="alert">{formError}</p>}

            <Button size="lg" fullWidth onClick={submit} loading={create.isPending} disabled={!orderable}>
              {walletT(method === "CASH" ? "bookCash" : "continueWallet")}
            </Button>
            {method === "WALLET" && (
              <p className={styles.escrow}><ShieldCheck size={18} aria-hidden="true" /><span>{t("escrowNote")}</span></p>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}

function CheckoutSkeleton() {
  return (
    <div className={clsx("wg-container", styles.page)} aria-busy="true">
      <Skeleton width={320} height={20} />
      <Skeleton width={240} height={32} />
      <div className={styles.layout}>
        <div className={styles.main}>
          <Skeleton height={140} radius="var(--radius-lg-ui)" />
          <SkeletonText lines={4} />
        </div>
        <Skeleton height={320} radius="var(--radius-lg-ui)" />
      </div>
    </div>
  );
}
