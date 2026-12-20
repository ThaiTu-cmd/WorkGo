"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { availabilityApi } from "@/marketplace/api/availabilityApi";
import { catalogApi } from "@/marketplace/api/catalogApi";
import { pageItems } from "@/marketplace/api/adapters";

// Lich rang cua provider: quy tac theo tuan (available rules) + cac khung gio sinh ra (booking slots) cua dich vu ONSITE.

export type RuleStatus = "ACTIVE" | "INACTIVE";
export type SlotStatus = "AVAILABLE" | "HELD" | "BOOKED" | "BLOCKED";

/** dayOfWeek cua catalog: 2 = Thu hai ... 8 = Chu nhat. */
export const WEEK_DAYS = [2, 3, 4, 5, 6, 7, 8] as const;
export const SLOT_DURATIONS = [15, 30, 45, 60, 90, 120] as const;

export type OnsiteService = { serviceId: string; title: string; status: string };

export type Rule = {
  id: string | null;
  dayOfWeek: number;
  /** "HH:mm" gio dia phuong (UTC+7) */
  start: string;
  end: string;
  slotDurationMinute: number;
  status: RuleStatus;
};

export type Slot = {
  bookingSlotId: string;
  startedAt: string;
  endAt: string;
  status: SlotStatus;
  version: string;
  holdExpiresAt?: string | null;
};

type RawService = { serviceId: string; title?: string; executionType?: string; status?: string };
type RawRule = { availableRuleId: string; dayOfWeek: number; startTime: string; endTime: string; slotDurationMinute: number; status: RuleStatus };
type PageBody = { result?: { totalPages?: number } };

const PAGE_SIZE = 100;
const MAX_PAGES = 10;
const TZ_OFFSET_MS = 7 * 3600 * 1000;

export const availabilityKeys = {
  services: ["provider", "availability", "services"] as const,
  rules: (serviceId: string) => ["provider", "availability", "rules", serviceId] as const,
  slots: (serviceId: string) => ["provider", "availability", "slots", serviceId] as const,
};

// Backend luu gio trong ngay thanh Instant ngay 1970-01-01 theo gio Viet Nam (UTC+7): "08:00" <-> 01:00Z.
export const instantToTime = (iso: string) => {
  const d = new Date(Date.parse(iso) + TZ_OFFSET_MS);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};

export const timeToInstant = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(Date.UTC(1970, 0, 1, h, m) - TZ_OFFSET_MS).toISOString();
};

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export const emptyRule = (dayOfWeek = 2): Rule => ({ id: null, dayOfWeek, start: "08:00", end: "17:00", slotDurationMinute: 60, status: "ACTIVE" });

const fromRaw = (r: RawRule): Rule => ({
  id: r.availableRuleId,
  dayOfWeek: r.dayOfWeek,
  start: instantToTime(r.startTime),
  end: instantToTime(r.endTime),
  slotDurationMinute: r.slotDurationMinute,
  status: r.status,
});

const toBody = (rule: Rule) => ({
  dayOfWeek: rule.dayOfWeek,
  startTime: timeToInstant(rule.start),
  endTime: timeToInstant(rule.end),
  slotDurationMinute: rule.slotDurationMinute,
  status: rule.status,
});

async function fetchAll<T>(load: (page: number) => Promise<unknown>): Promise<T[]> {
  const all: T[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = (await load(page)) as PageBody;
    all.push(...(pageItems(body) as T[]));
    if (page + 1 >= (body?.result?.totalPages ?? 1)) break;
  }
  return all;
}

/** Dich vu ONSITE cua provider (chi loai nay moi co lich theo gio). */
export function useOnsiteServices(enabled = true) {
  return useQuery({
    queryKey: availabilityKeys.services,
    enabled,
    meta: { silent: true },
    queryFn: async (): Promise<{ onsite: OnsiteService[]; total: number }> => {
      const raw = await fetchAll<RawService>((p) => availabilityApi.getMyServices(p, PAGE_SIZE));
      const onsite = raw
        .filter((s) => s.executionType === "ONSITE")
        .map((s) => ({ serviceId: s.serviceId, title: s.title ?? "", status: s.status ?? "" }));
      return { onsite, total: raw.length };
    },
  });
}

export function useRules(serviceId: string | null) {
  return useQuery({
    queryKey: availabilityKeys.rules(serviceId ?? ""),
    enabled: !!serviceId,
    meta: { silent: true },
    queryFn: async () => (await fetchAll<RawRule>((p) => availabilityApi.getRules(serviceId as string, p, PAGE_SIZE))).map(fromRaw),
  });
}

/** Khung gio sap toi (backend mac dinh 28 ngay), gan nhat truoc. */
export function useSlots(serviceId: string | null) {
  return useQuery({
    queryKey: availabilityKeys.slots(serviceId ?? ""),
    enabled: !!serviceId,
    meta: { silent: true },
    queryFn: () => fetchAll<Slot>((p) => availabilityApi.getSlots(serviceId as string, p, PAGE_SIZE)),
  });
}

export function useSaveRule(serviceId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: (rule: Rule) => (rule.id ? availabilityApi.updateRule(rule.id, toBody(rule)) : availabilityApi.createRule(serviceId, toBody(rule))),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: availabilityKeys.rules(serviceId) });
      qc.invalidateQueries({ queryKey: availabilityKeys.slots(serviceId) });
    },
  });
}

export function useDeleteRule(serviceId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: (ruleId: string) => availabilityApi.deleteRule(ruleId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: availabilityKeys.rules(serviceId) });
      qc.invalidateQueries({ queryKey: availabilityKeys.slots(serviceId) });
    },
  });
}

/** Chan / mo chan mot khung gio con trong (HELD, BOOKED do don hang quan ly). */
export function useBlockSlot(serviceId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ slot, blocked }: { slot: Slot; blocked: boolean }) => catalogApi.blockSlot(slot.bookingSlotId, blocked, slot.version),
    // Loi 409 (khung gio vua doi trang thai) cung can tai lai de thay trang thai that.
    onSettled: () => qc.invalidateQueries({ queryKey: availabilityKeys.slots(serviceId) }),
  });
}
