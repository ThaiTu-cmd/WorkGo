"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authApi, identityMediaUrl } from "@/marketplace/api/authApi";
import { providerApi } from "@/marketplace/api/providerApi";
import { trustApi } from "@/marketplace/api/trustApi";
import { toProvider } from "@/marketplace/api/adapters";
import { publicReviews } from "@/marketplace/api/profileOverview";
import { certificationNames, portfolioMediaUrls } from "@/marketplace/api/providerShowcase";

// Ho so nguoi ban: cong khai (/providers/[id]) va cua chinh minh (/provider/profile).

export type ProviderProfile = ReturnType<typeof toProvider> & { certifications: string[] };
export type Skill = { skillId: string; name: string; level?: string };
export type PortfolioItem = { portfolioItemId: string; title: string; description?: string | null; coverUrl?: string | null; mediaUrls: string[]; projectUrl?: string | null; completedDate?: string | null; status: string };
export type Review = { reviewId: string; reviewerId: string; reviewerName: string; rating: number; comment: string };

export const providerKeys = {
  profile: (id: string | null) => ["provider", "profile", id ?? "me"] as const,
  skills: (id: string) => ["provider", "skills", id] as const,
  portfolio: (id: string) => ["provider", "portfolio", id] as const,
  reputation: (id: string) => ["provider", "reputation", id] as const,
  reviews: (id: string, page: number) => ["provider", "reviews", id, page] as const,
};

const status = (err: unknown) => (err as { status?: number })?.status;
export const isMissing = (err: unknown) => status(err) === 404 || status(err) === 400;

/** id = null: ho so cua toi (can dang nhap). */
export function useProviderProfile(id: string | null, enabled = true) {
  return useQuery({
    queryKey: providerKeys.profile(id),
    enabled,
    retry: false,
    meta: { silent: true },
    queryFn: async (): Promise<ProviderProfile> => {
      const res = (await (id ? providerApi.getProvider(id) : providerApi.getMyProfile())) as { result?: Record<string, unknown> };
      if (!res?.result) throw Object.assign(new Error("not found"), { status: 404 });
      const p = toProvider(res.result);
      return { ...p, certifications: certificationNames(p.certificationsJson) };
    },
  });
}

export function useProviderSkills(providerId: string | undefined) {
  return useQuery({
    queryKey: providerKeys.skills(providerId ?? ""),
    enabled: !!providerId,
    meta: { silent: true },
    queryFn: async (): Promise<Skill[]> => {
      const res = (await providerApi.getProviderSkills(providerId as string)) as { result?: Skill[] };
      return Array.isArray(res?.result) ? res.result : [];
    },
  });
}

export function useProviderPortfolio(providerId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: providerKeys.portfolio(providerId ?? ""),
    enabled: !!providerId && enabled,
    meta: { silent: true },
    queryFn: async (): Promise<PortfolioItem[]> => {
      const res = (await providerApi.getPortfolio(providerId as string)) as { result?: (PortfolioItem & { mediaUrlsJson?: string | null })[] };
      const list = Array.isArray(res?.result) ? res.result : [];
      return list.filter((i) => i.status !== "DRAFT").map((i) => ({ ...i, mediaUrls: portfolioMediaUrls(i.mediaUrlsJson) as string[] }));
    },
  });
}

export function useReputation(providerId: string | undefined) {
  return useQuery({
    queryKey: providerKeys.reputation(providerId ?? ""),
    enabled: !!providerId,
    meta: { silent: true },
    retry: false,
    queryFn: async () => ((await trustApi.getReputation(providerId as string)) as { result?: { score?: number } })?.result?.score ?? null,
  });
}

export function useProviderReviews(providerId: string | undefined, page: number, enabled: boolean) {
  return useQuery({
    queryKey: providerKeys.reviews(providerId ?? "", page),
    enabled: !!providerId && enabled,
    meta: { silent: true },
    queryFn: async () => {
      const parsed = publicReviews(await trustApi.getProviderReviews(providerId as string, { page, size: 10 }));
      const raw = parsed.items as { reviewId: string; reviewerId: string; rating: number; comment?: string }[];
      const names = new Map<string, string>();
      await Promise.all([...new Set(raw.map((r) => r.reviewerId).filter(Boolean))].map(async (uid) => {
        try {
          const person = ((await authApi.getPublicUserProfile(uid)) as { result?: { firstName?: string; lastName?: string; userName?: string } })?.result;
          const name = [person?.firstName, person?.lastName].filter(Boolean).join(" ") || person?.userName;
          if (name) names.set(uid, name);
        } catch { /* review van hien khi khong tai duoc nguoi viet */ }
      }));
      const items: Review[] = raw.map((r) => ({
        reviewId: r.reviewId,
        reviewerId: r.reviewerId,
        reviewerName: names.get(r.reviewerId) ?? "",
        rating: Math.min(5, Math.max(1, Number(r.rating) || 1)),
        comment: r.comment ?? "",
      }));
      return { items, totalPages: parsed.totalPages as number };
    },
  });
}

export type ProfileEdit = {
  businessName: string;
  bio: string;
  headline: string;
  serviceArea: string;
  yearsOfExperience: number | null;
  languages: string;
  workingHours: string;
  isAcceptingOrders: boolean;
  cover?: File | null;
};

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: async ({ cover, ...body }: Partial<ProfileEdit> & { coverUrl?: string | null }) => {
      let coverUrl = body.coverUrl;
      if (cover) {
        const upload = (await authApi.uploadProfileMedia(cover, "PROVIDER_COVER")) as { result?: { url?: string } };
        coverUrl = identityMediaUrl(upload?.result?.url);
        if (!coverUrl) throw new Error("cover upload failed");
      }
      const res = (await providerApi.updateMyProfile({ ...body, ...(coverUrl !== undefined && { coverUrl }) })) as { result?: { providerProfileId?: string } };
      if (!res?.result?.providerProfileId) throw new Error("update failed");
      return res.result;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["provider", "profile"] }),
  });
}

export function useReportProvider() {
  return useMutation({
    meta: { silent: true },
    mutationFn: async ({ userId, reason }: { userId: string; reason: string }) => {
      const res = (await trustApi.submitReport({ targetType: "USER", targetId: userId, reason })) as { code?: number; result?: unknown };
      if (res?.code !== 1000 || !res?.result) throw new Error("report failed");
    },
  });
}
