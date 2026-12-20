import ProposalsPage from "@/features/proposals/ProposalsPage";

export default async function Proposals({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProposalsPage key={id} jobId={decodeURIComponent(id)} />;
}
