"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { providerApi } from "@/marketplace/api/providerApi";
import { verificationApi } from "@/marketplace/api/verificationApi";
import { toProvider } from "@/marketplace/api/adapters";

// Dang ky ban hang: tao ho so provider (PENDING, cho admin duyet) + gui giay to dinh danh (KYC) tuy chon.

export type ProviderType = "INDIVIDUAL" | "COMPANY";
export type DocumentType = "CCCD" | "PASSPORT";
export type ProfileStatus = "PENDING" | "VERIFIED" | "REJECTED" | "SUSPENDED";

export type MyProfile = {
  name: string;
  bio: string;
  providerType: ProviderType | null;
  status: ProfileStatus;
};

export type Verification = {
  id: string;
  documentType: string;
  status: "PENDING" | "VERIFIED" | "REJECTED";
  submittedAt?: string;
};

type RawVerification = {
  providerVerificationId?: string;
  id?: string;
  documentType?: string;
  verificationStatus?: string;
  status?: string;
  submittedAt?: string;
  createdAt?: string;
};

export const onboardingKeys = {
  profile: ["provider", "onboarding", "profile"] as const,
  verifications: ["provider", "onboarding", "verifications"] as const,
};

export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const ID_NUMBER = /^\d{9,12}$/;

/** Ho so provider cua toi; null = chua co (backend tra 400/404). */
export function useMyProfile(enabled = true) {
  return useQuery({
    queryKey: onboardingKeys.profile,
    enabled,
    retry: false,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => (query.state.data?.status === "PENDING" ? 10_000 : false),
    meta: { silent: true },
    queryFn: async (): Promise<MyProfile | null> => {
      try {
        const res = (await providerApi.getMyProfile()) as { result?: unknown };
        if (!res?.result) return null;
        const p = toProvider(res.result);
        return {
          name: p.name,
          bio: p.bio,
          providerType: (p.providerType as ProviderType | null) ?? null,
          status: (p.verificationStatus as ProfileStatus | null) ?? "PENDING",
        };
      } catch (err) {
        const status = (err as { status?: number })?.status;
        if (status === 404 || status === 400) return null;
        throw err;
      }
    },
  });
}

export function useMyVerifications(enabled = true) {
  return useQuery({
    queryKey: onboardingKeys.verifications,
    enabled,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => (query.state.data?.some((v) => v.status === "PENDING") ? 10_000 : false),
    meta: { silent: true },
    queryFn: async (): Promise<Verification[]> => {
      const res = (await verificationApi.getMy(0, 20)) as { result?: { data?: RawVerification[] } | RawVerification[] };
      const r = res?.result;
      const list = (Array.isArray(r) ? r : r?.data) ?? [];
      return list.map((v) => ({
        id: v.providerVerificationId || v.id || "",
        documentType: v.documentType || "",
        status: ((v.verificationStatus || v.status) as Verification["status"]) || "PENDING",
        submittedAt: v.submittedAt || v.createdAt,
      }));
    },
  });
}

export type KycInput = { documentType: DocumentType; idNumber: string; files: File[] };

/** Gui ho so dinh danh roi tai anh len; tra ve true neu moi anh deu len duoc. */
async function submitKyc({ documentType, idNumber, files }: KycInput): Promise<boolean> {
  const res = (await verificationApi.submit({
    verificationType: "IDENTITY_CARD",
    documentType: idNumber ? `${documentType}: ${idNumber}` : documentType,
  })) as { result?: { providerVerificationId?: string } };
  const id = res?.result?.providerVerificationId;
  if (!id) return files.length === 0;
  let ok = true;
  for (const file of files) {
    try {
      await verificationApi.uploadDocument(id, file);
    } catch {
      ok = false;
      break;
    }
  }
  return ok;
}

export function useSubmitVerification() {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: submitKyc,
    onSettled: () => {
      qc.invalidateQueries({ queryKey: onboardingKeys.verifications });
      qc.invalidateQueries({ queryKey: onboardingKeys.profile });
    },
  });
}

/** Tao ho so; neu co giay to thi gui kem. `kycFailed` = ho so da tao nhung giay to chua gui/len het. */
export function useCreateProfile() {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: async ({ profile, kyc }: { profile: { providerType: ProviderType; businessName: string; bio: string }; kyc: KycInput | null }) => {
      await providerApi.createProfile(profile);
      let kycFailed = false;
      if (kyc) {
        try {
          kycFailed = !(await submitKyc(kyc));
        } catch {
          kycFailed = true;
        }
      }
      return { kycFailed };
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: onboardingKeys.profile });
      qc.invalidateQueries({ queryKey: onboardingKeys.verifications });
    },
  });
}

export function useWithdrawVerification() {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: (id: string) => verificationApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: onboardingKeys.verifications }),
  });
}
