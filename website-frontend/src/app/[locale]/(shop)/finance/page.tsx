import FinancePage from "@/features/finance/FinancePage";

type Search = Record<string, string | string[] | undefined>;
const first = (value: Search[string]) => (Array.isArray(value) ? value[0] : value) || undefined;

export default async function Finance({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams;
  return <FinancePage tab={first(query.tab)} amount={first(query.amount)} topUpId={first(query.topUpId)} />;
}
