import { localizedPagePath } from "@/lib/routes";

// /checkout/[serviceId]?addons=id1,id2 — goi + add-on doc lai tu server khi mo (F5 khong mat lua chon).
export function checkoutHref(locale: string, serviceId: string, addonIds: string[] = []): string {
  const base = localizedPagePath(locale, "checkout", { serviceId });
  return addonIds.length ? `${base}?addons=${addonIds.map(encodeURIComponent).join(",")}` : base;
}

export function parseAddonIds(raw: string | null): string[] {
  return (raw ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}
