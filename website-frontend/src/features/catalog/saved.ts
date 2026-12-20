"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { catalogApi } from "@/marketplace/api/catalogApi";
import { hydrateServiceCards } from "@/marketplace/hooks/useServiceList";
import { useSession } from "@/lib/session";
import { catalogKeys } from "./queries";
import type { ServiceCardData } from "./types";

export type SavedPage = { services: ServiceCardData[]; totalPages: number; totalElements: number };

/** Danh sach da luu: /saved chi tra ServiceResponse nen lay them nguoi ban + anh bia nhu trang tim kiem. */
async function fetchSavedPage(page: number, size: number): Promise<SavedPage> {
  const res = await catalogApi.getSavedServices(page, size);
  const rows = res?.result?.data ?? [];
  const services = rows.length ? ((await hydrateServiceCards(rows)) as ServiceCardData[]) : [];
  return { services, totalPages: res?.result?.totalPages ?? 0, totalElements: res?.result?.totalElements ?? services.length };
}

export function useSavedServices(page: number, size = 12) {
  const { signedIn } = useSession();
  return useQuery({
    queryKey: catalogKeys.saved(page),
    queryFn: () => fetchSavedPage(page, size),
    enabled: signedIn,
  });
}

/** Trang thai luu cua 1 dich vu (chi hoi server khi da dang nhap). */
export function useIsSaved(serviceId: string | undefined) {
  const { signedIn } = useSession();
  return useQuery({
    queryKey: catalogKeys.isSaved(serviceId ?? ""),
    queryFn: async () => (await catalogApi.isSaved(serviceId!))?.result === true,
    enabled: signedIn && !!serviceId,
    meta: { silent: true },
  });
}

/** Luu / bo luu; cap nhat ngay o moi noi dang hien trang thai cua dich vu do. */
export function useToggleSaved() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ serviceId, saved }: { serviceId: string; saved: boolean }) => {
      const res = await catalogApi.saveService(serviceId, saved);
      if (res?.result !== saved) throw new Error("save state mismatch");
      return saved;
    },
    onSuccess: (saved, { serviceId }) => {
      qc.setQueryData(catalogKeys.isSaved(serviceId), saved);
      // Trang Da luu tu tai lai lan sau mo (khong xoa the ngay de bam lai neu lo tay).
      void qc.invalidateQueries({ queryKey: ["catalog", "saved"], refetchType: "none" });
    },
  });
}
