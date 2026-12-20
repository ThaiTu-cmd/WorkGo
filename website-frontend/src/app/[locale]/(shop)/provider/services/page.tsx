import ServicesPage from "@/features/provider-services/ServicesPage";

type Search = { [key: string]: string | string[] | undefined };
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

// /provider/services?tab=PUBLISHED|PAUSED|DRAFT|HIDDEN
export default async function ProviderServices({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  return <ServicesPage initialTab={first(sp.tab)} />;
}
