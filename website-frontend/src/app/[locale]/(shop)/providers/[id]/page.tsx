import ProviderProfilePage from "@/features/provider-profile/ProviderProfilePage";

export default async function PublicProvider({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProviderProfilePage providerId={id} />;
}
