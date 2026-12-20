import ClientProfile from "@/features/user-profile/ClientProfile";

export default async function PublicClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ClientProfile key={id} userId={id} />;
}
