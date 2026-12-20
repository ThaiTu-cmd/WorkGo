import OrderPayPage from "@/features/payment/OrderPayPage";

type Search = { [key: string]: string | string[] | undefined };
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

// /payments/[id]?result= : cong VNPay / MoMo quay ve qua /payment/result roi toi day.
export default async function PaymentStatus({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Search> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  return <OrderPayPage paymentId={decodeURIComponent(id)} gatewayResult={first(sp.result)} />;
}
