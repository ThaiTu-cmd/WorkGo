// Phan loai loi API ve vai nhom co dinh de moi trang bao loi giong nhau.

export type ApiErrorKind =
  | "network"
  | "unauthorized"
  | "forbidden"
  | "notFound"
  | "conflict"
  | "validation"
  | "server"
  | "unknown";

export interface NormalizedApiError {
  kind: ApiErrorKind;
  status: number | null;
  code?: number | string;
  /** Message the backend sent, if any (business rule errors). */
  serverMessage?: string;
}

type ApiErrorLike = { status?: unknown; code?: unknown; serverMessage?: unknown };

function kindOf(status: number): ApiErrorKind {
  if (status === 0) return "network";
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "notFound";
  if (status === 409) return "conflict";
  if (status === 400 || status === 422) return "validation";
  if (status >= 500) return "server";
  return "unknown";
}

export function classifyApiError(error: unknown): NormalizedApiError {
  if (error && typeof error === "object" && typeof (error as ApiErrorLike).status === "number") {
    const e = error as ApiErrorLike;
    const status = e.status as number;
    return {
      kind: kindOf(status),
      status,
      code: typeof e.code === "number" || typeof e.code === "string" ? e.code : undefined,
      serverMessage: typeof e.serverMessage === "string" && e.serverMessage ? e.serverMessage : undefined,
    };
  }
  if (error instanceof TypeError || (error instanceof DOMException && error.name === "TimeoutError")) {
    return { kind: "network", status: 0 };
  }
  return { kind: "unknown", status: null };
}

// Loi nghiep vu thi dung message cua backend; loi he thong dung cau chung trong tu dien.
const SERVER_MESSAGE_KINDS: ApiErrorKind[] = ["validation", "conflict", "forbidden", "notFound", "unknown"];

export function apiErrorMessage(error: unknown, translate: (key: ApiErrorKind) => string): string {
  const info = classifyApiError(error);
  if (info.serverMessage && SERVER_MESSAGE_KINDS.includes(info.kind)) return info.serverMessage;
  return translate(info.kind);
}

/** Tu thu lai chi khi loi tam thoi (mat mang, server loi), toi da 2 lan. */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  const { kind } = classifyApiError(error);
  return failureCount < 2 && (kind === "network" || kind === "server");
}
