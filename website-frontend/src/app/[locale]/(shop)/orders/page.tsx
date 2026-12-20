import OrdersPage from "@/features/orders/OrdersPage";

type Search = { [key: string]: string | string[] | undefined };
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

// /orders?role=selling&tab=DELIVERED
export default async function Orders({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  return <OrdersPage initialRole={first(sp.role)} initialTab={first(sp.tab)} />;
}
