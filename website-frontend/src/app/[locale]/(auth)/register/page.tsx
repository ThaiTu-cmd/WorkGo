import AuthPage from "@/features/auth/AuthPage";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; registered?: string }> }) {
  const { next, registered } = await searchParams;
  return <AuthPage mode="register" next={next} registered={registered} />;
}
