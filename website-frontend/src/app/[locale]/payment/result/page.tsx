import { redirect } from "next/navigation";
import { localizedPagePath } from "@/lib/routes";

// payment-service sends the browser back here after VNPay / MoMo
// (app.frontend-result-url = http://localhost:3000/payment/result?paymentId=…&result=success|failed|invalid;
// next-intl adds the locale prefix). The redirect itself changes nothing: the
// in-app payment page polls GET /payments/{id} until the gateway's IPN lands.
export default async function PaymentResultPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || "";

  const paymentId = first(sp.paymentId);
  const topUpId = first(sp.topUpId);
  const result = first(sp.result);
  const target = topUpId
    ? localizedPagePath(locale, "finance", { tab: "deposit", topUpId })
    : paymentId
      ? localizedPagePath(locale, "order-payment", { paymentId })
      : localizedPagePath(locale, "orders");
  const withResult = result && !topUpId && paymentId ? `${target}${target.includes("?") ? "&" : "?"}result=${encodeURIComponent(result)}` : target;

  redirect(withResult);
}
