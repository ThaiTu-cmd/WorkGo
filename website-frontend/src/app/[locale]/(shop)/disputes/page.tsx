import DisputesPage from "@/features/disputes/DisputesPage";

type Search = { [key: string]: string | string[] | undefined };
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

// /disputes?orderId=…&tab=reputation|sanctions
export default async function Disputes({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  return <DisputesPage orderId={first(sp.orderId)} initialTab={first(sp.tab)} />;
}
