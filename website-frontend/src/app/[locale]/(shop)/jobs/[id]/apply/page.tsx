import ApplyPage from "@/features/proposals/ApplyPage";

export default async function Apply({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ApplyPage key={id} jobId={decodeURIComponent(id)} />;
}
