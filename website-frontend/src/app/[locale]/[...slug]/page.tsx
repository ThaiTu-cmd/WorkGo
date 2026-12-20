import MarketplaceShell from "@/components/shell/MarketplaceShell";


// Duong dan marketplace chua trung tu (/orders/..., /inbox, ...) vao chung shell; bang route o src/lib/routes.ts.
// Trang chu va cac trang da trung tu co route rieng trong app/[locale]/(shop).
export default async function MarketplacePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string[] }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { locale, slug = [] } = await params;
  const sp = await searchParams;
  const search = new URLSearchParams();
  Object.entries(sp ?? {}).forEach(([key, value]) => {
    (Array.isArray(value) ? value : [value]).forEach((v) => { if (v !== undefined) search.append(key, v); });
  });
  const path = `/${locale}${slug.length ? `/${slug.map(encodeURIComponent).join("/")}` : ""}`;
  return <MarketplaceShell initialPath={path} initialSearch={search.toString()} />;
}
