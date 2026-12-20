"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { CalendarClock, MapPin, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { addressApi } from "@/marketplace/api/addressApi";
import { availabilityApi } from "@/marketplace/api/availabilityApi";
import { pageItems, toAddress } from "@/marketplace/api/adapters";
import styles from "./CheckoutPage.module.css";

export type BookingSlot = { bookingSlotId: string; startedAt: string; endAt: string; status: string; holdExpiresAt?: string | null };
export type Address = { id: string; label: string; receiver: string; phone: string; detail: string };
export type Booking = { slot: BookingSlot | null; address: Address | null };

// Dat duoc khi con trong, hoac giu cho cua don khac (30 phut) da het han.
const isBookable = (s: BookingSlot, now: number) =>
  Date.parse(s.startedAt) > now &&
  (s.status === "AVAILABLE" || (s.status === "HELD" && !!s.holdExpiresAt && Date.parse(s.holdExpiresAt) <= now));

/** Dia chi mot dong ma order-service luu vao don. */
export const formatOrderAddress = (a: Address) =>
  [a.detail, [a.receiver, a.phone].filter(Boolean).join(" - ")].filter(Boolean).join(" | ");

/** Don tai nha can 1 khung gio + 1 dia chi (order-service tu giu cho). */
export function OnsiteBooking({ serviceId, value, onChange, onAddAddress }: {
  serviceId: string;
  value: Booking;
  onChange: (b: Booking) => void;
  onAddAddress: () => void;
}) {
  const t = useTranslations("checkout");
  const locale = useLocale();
  const intl = locale === "en" ? "en-US" : "vi-VN";

  const slots = useQuery({
    queryKey: ["checkout", "slots", serviceId],
    queryFn: async () => {
      const now = Date.now();
      return (pageItems(await availabilityApi.getSlots(serviceId, 0, 100)) as BookingSlot[])
        .filter((s) => isBookable(s, now))
        .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
    },
  });
  const addresses = useQuery({
    queryKey: ["identity", "addresses"],
    queryFn: async () => (pageItems(await addressApi.getMy()) as unknown[]).map(toAddress) as Address[],
    staleTime: 0, // vua them dia chi o So dia chi roi quay lai thi phai thay ngay
  });

  const days = useMemo(() => {
    const dayFmt = new Intl.DateTimeFormat(intl, { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });
    const groups = new Map<string, BookingSlot[]>();
    for (const s of slots.data ?? []) {
      const day = dayFmt.format(new Date(s.startedAt));
      groups.set(day, [...(groups.get(day) ?? []), s]);
    }
    return [...groups.entries()];
  }, [slots.data, intl]);
  const timeFmt = new Intl.DateTimeFormat(intl, { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });

  return (
    <Card padding="lg" as="section" className={styles.card}>
      <h2 className={styles.cardTitle}>{t("bookingTitle")}</h2>
      <p className={styles.muted}>{t("bookingHint")}</p>

      <h3 className={styles.subTitle}><CalendarClock size={18} aria-hidden="true" />{t("pickSlot")}</h3>
      {slots.isPending ? (
        <div className={styles.slotGrid}>{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} height={40} radius="var(--radius-md-ui)" />)}</div>
      ) : slots.isError ? (
        <ApiErrorState size="inline" error={slots.error} onRetry={() => slots.refetch()} retrying={slots.isFetching} />
      ) : days.length === 0 ? (
        <p className={styles.warn}>{t("noSlots")}</p>
      ) : (
        days.map(([day, list]) => (
          <div key={day} className={styles.day}>
            <p className={styles.dayLabel}>{day}</p>
            <div className={styles.slotGrid} role="radiogroup" aria-label={day}>
              {list.map((s) => {
                const selected = value.slot?.bookingSlotId === s.bookingSlotId;
                return (
                  <button
                    key={s.bookingSlotId}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={clsx(styles.slot, selected && styles.selected)}
                    onClick={() => onChange({ ...value, slot: s })}
                  >
                    {timeFmt.format(new Date(s.startedAt))} – {timeFmt.format(new Date(s.endAt))}
                  </button>
                );
              })}
            </div>
          </div>
        ))
      )}

      <h3 className={styles.subTitle}><MapPin size={18} aria-hidden="true" />{t("pickAddress")}</h3>
      {addresses.isPending ? (
        <Skeleton height={64} radius="var(--radius-md-ui)" />
      ) : addresses.isError ? (
        <ApiErrorState size="inline" error={addresses.error} onRetry={() => addresses.refetch()} retrying={addresses.isFetching} />
      ) : (
        <div className={styles.addressList} role="radiogroup" aria-label={t("pickAddress")}>
          {addresses.data.map((a) => {
            const selected = value.address?.id === a.id;
            return (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={clsx(styles.address, selected && styles.selected)}
                onClick={() => onChange({ ...value, address: a })}
              >
                <strong>{a.label || a.receiver || t("address")}</strong>
                <span>{a.detail}</span>
                {(a.receiver || a.phone) && <small className={styles.muted}>{[a.receiver, a.phone].filter(Boolean).join(" · ")}</small>}
              </button>
            );
          })}
          {addresses.data.length === 0 && <p className={styles.muted}>{t("noAddress")}</p>}
          <Button variant="secondary" size="sm" leftIcon={<Plus size={16} />} onClick={onAddAddress} className={styles.addAddress}>
            {t("addAddress")}
          </Button>
        </div>
      )}
    </Card>
  );
}
