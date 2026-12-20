import { useQuery } from "@tanstack/react-query";
import { addressApi } from "@/marketplace/api/addressApi";
import { authApi, identityMediaUrl, splitFullName } from "@/marketplace/api/authApi";
import { orderApi } from "@/marketplace/api/orderApi";
import { paymentApi } from "@/marketplace/api/paymentApi";
import { profileOverview } from "@/marketplace/api/profileOverview";
import { trustApi } from "@/marketplace/api/trustApi";

export type Page<T> = { data: T[]; totalPages: number; totalElements: number };
export function result<T>(response: unknown): T {
  const data = (response as { result?: T })?.result;
  if (data == null) throw new Error("Missing API result");
  return data;
}

export function addressPage(response: unknown): Page<unknown> {
  const page = ((response as { result?: unknown })?.result ?? response) as Page<unknown>;
  if (!Array.isArray(page?.data)) throw new Error("Invalid address page");
  return page;
}

export type PublicUser = {
  userId: string;
  userName: string;
  firstName?: string | null;
  lastName?: string | null;
  avatarUrl?: string | null;
  city?: string | null;
  languages?: string | null;
  bio?: string | null;
  createdAt?: string | null;
};
export type MyInfo = PublicUser & {
  phone?: string | null;
  email?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
};

export const profileKey = ["identity", "my-info"] as const;
export const publicKey = (id: string) => ["identity", "public-profile", id] as const;
export const overviewKey = ["identity", "overview"] as const;

export function useOverview(userId: string) {
  return useQuery({
    queryKey: [...overviewKey, userId],
    staleTime: 0,
    queryFn: async () => {
      const responses = await Promise.allSettled([
        orderApi.getMyOrders("CLIENT", 0, 1), paymentApi.getWallet(), addressApi.getMy(0, 1),
        trustApi.getClientReviews(userId, { page: 0, size: 1 }), trustApi.getMyReviews({ page: 0, size: 1 }),
      ]);
      const [orders, wallet, addresses, received, written] = responses.map(r => r.status === "fulfilled" ? r.value : null);
      return profileOverview(orders, wallet, addresses && { result: addresses.result ?? addresses }, { result: { totalElements: received?.result?.ratingCount } }, written);
    },
  });
}

export async function updateProfile(data: FormData, photo: File | null) {
  let avatarUrl;
  if (photo) {
    const upload = result<{ url: string }>(await authApi.uploadProfileMedia(photo));
    avatarUrl = identityMediaUrl(upload.url);
    if (!avatarUrl) throw new Error("Invalid profile media");
  }
  const field = (name: string) => String(data.get(name) ?? "").trim();
  return result<MyInfo>(await authApi.updateMyInfo({
    ...splitFullName(field("name")), phone: field("phone"), email: field("email"), avatarUrl,
    dateOfBirth: field("dateOfBirth") || null, gender: field("gender"), city: field("city"),
    languages: field("languages"), bio: field("bio"),
  }));
}
