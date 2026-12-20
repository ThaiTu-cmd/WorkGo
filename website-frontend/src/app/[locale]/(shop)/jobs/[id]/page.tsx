import JobDetailPage from "@/features/jobs/JobDetailPage";

export default async function Job({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <JobDetailPage key={id} jobId={decodeURIComponent(id)} />;
}
