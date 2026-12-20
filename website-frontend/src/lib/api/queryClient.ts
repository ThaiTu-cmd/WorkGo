import { QueryClient } from "@tanstack/react-query";
import { shouldRetryQuery } from "./errors";

export type ApiErrorSource = "query" | "mutation";

/**
 * meta cua query/mutation:
 * - errorToast: true  -> query loi cung hien toast (mac dinh query chi hien ApiErrorState trong trang)
 * - silent: true      -> khong hien toast nao (trang tu xu ly)
 */
export type ApiMeta = { errorToast?: boolean; silent?: boolean };

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: shouldRetryQuery,
        refetchOnWindowFocus: false,
      },
      mutations: { retry: false },
    },
  });
}

// Goi onError moi khi mot query (sau khi het luot thu lai) hoac mutation that bai.
export function subscribeApiErrors(
  client: QueryClient,
  onError: (error: unknown, source: ApiErrorSource, meta?: ApiMeta) => void,
) {
  const offQueries = client.getQueryCache().subscribe((event) => {
    if (event.type === "updated" && event.action.type === "error") {
      onError(event.action.error, "query", event.query.meta as ApiMeta | undefined);
    }
  });
  const offMutations = client.getMutationCache().subscribe((event) => {
    if (event.type === "updated" && event.action.type === "error") {
      onError(event.action.error, "mutation", event.mutation.meta as ApiMeta | undefined);
    }
  });
  return () => {
    offQueries();
    offMutations();
  };
}
