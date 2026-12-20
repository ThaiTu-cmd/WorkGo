import OrderPayPage from "@/features/payment/OrderPayPage";

type Search = { [key: string]: string | string[] | undefined };
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

// /orders/[id]/pay?topUpId=&paymentId= : co paymentId thi theo doi giao dich, khong thi tra bang vi.
export default async function PayOrder({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Search> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  return <OrderPayPage orderId={decodeURIComponent(id)} paymentId={first(sp.paymentId)} topUpId={first(sp.topUpId)} gatewayResult={first(sp.result)} />;
}
