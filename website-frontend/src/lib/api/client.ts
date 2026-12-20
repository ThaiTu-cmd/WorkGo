import axiosClient from "@/marketplace/api/axiosClient";

// Goi API qua axiosClient (da lo refresh token khi 401) va tra thang `result` cua ApiResponse.

type Envelope<T> = { code?: number; message?: string; result?: T } | null;
type Params = Record<string, string | number | boolean | undefined>;

const unwrap = <T>(body: Envelope<T>): T => (body?.result ?? null) as T;

const cleanParams = (params?: Params) =>
  params
    ? Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)]))
    : undefined;

export const api = {
  get: <T>(url: string, params?: Params) => axiosClient.get(url, { params: cleanParams(params) }).then(unwrap<T>),
  post: <T>(url: string, data?: unknown) => axiosClient.post(url, data).then(unwrap<T>),
  put: <T>(url: string, data?: unknown) => axiosClient.put(url, data).then(unwrap<T>),
  patch: <T>(url: string, data?: unknown) => axiosClient.patch(url, data).then(unwrap<T>),
  delete: <T>(url: string) => axiosClient.delete(url).then(unwrap<T>),
};
