import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button, Skeleton } from "@/components/ui";
import { classifyApiError } from "@/lib/api/errors";
import { orderApi } from "@/marketplace/api/orderApi";
import { orderKeys, unwrap } from "./api";
import styles from "./OrderFlow.module.css";

type Quote = {
  reference: string;
  points: number;
  remainingPairCap?: number;
  remainingProviderCap?: number;
  modelVersion?: string;
};

export default function RewardQuote({ orderId, amendmentId }: { orderId: string; amendmentId?: string }) {
  const t = useTranslations("orderTools");
  const quote = useQuery({
    queryKey: [...orderKeys.sub(orderId, "reward"), amendmentId],
    queryFn: async () => {
      try {
        const q = unwrap<Quote>(await (amendmentId
          ? orderApi.getAmendmentRewardQuote(orderId, amendmentId)
          : orderApi.getOrderRewardQuote(orderId)));
        if (!q?.reference || !Number.isInteger(q.points)) throw new Error(t("quoteError"));
        return q;
      } catch (error) {
        const { status, code } = classifyApiError(error);
        if (status === 404 || Number(code) === 3052) return null;
        throw error;
      }
    },
    meta: { silent: true },
  });

  if (quote.isPending) return <Skeleton width={72} />;
  if (quote.isError) return (
    <div className={styles.fieldGroup}>
      <span role="alert">{t("quoteError")}</span>
      <Button variant="link" size="sm" loading={quote.isFetching} onClick={() => quote.refetch()}>{t("retry")}</Button>
    </div>
  );
  if (!quote.data) return <span className={styles.muted}>{t("noQuote")}</span>;
  const q = quote.data;
  return (
    <details className={styles.disclosure}>
      <summary>{t("points", { count: q.points })}</summary>
      <div className={styles.muted}>
        {q.remainingPairCap != null && <div>{t("pairCap", { count: q.remainingPairCap })}</div>}
        {q.remainingProviderCap != null && <div>{t("providerCap", { count: q.remainingProviderCap })}</div>}
        {q.modelVersion && <div>{t("model", { version: q.modelVersion })}</div>}
      </div>
    </details>
  );
}
