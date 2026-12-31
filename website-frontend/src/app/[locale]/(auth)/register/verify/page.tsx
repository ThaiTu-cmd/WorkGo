import RecoveryPage from "@/features/auth/RecoveryPage";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <RecoveryPage mode="register" next={next} />;
}
