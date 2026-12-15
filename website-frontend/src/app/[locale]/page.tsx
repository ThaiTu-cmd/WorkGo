import MarketplaceShell from "@/components/shell/MarketplaceShell";


export default async function LocaleRootPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await params;
  const sp = await searchParams;
  const pageParam = typeof sp?.page === "string" ? sp.page : undefined;
  const serviceId = typeof sp?.serviceId === "string" ? sp.serviceId : undefined;
  return <MarketplaceShell initialPage={pageParam} initialServiceId={serviceId} />;
}
