import ServiceDetailPage from "@/features/service/ServiceDetailPage";

export default async function ServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ServiceDetailPage key={id} serviceId={decodeURIComponent(id)} />;
}
