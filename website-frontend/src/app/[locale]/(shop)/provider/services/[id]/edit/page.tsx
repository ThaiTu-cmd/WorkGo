import ServiceFormPage from "@/features/service-form/ServiceFormPage";

export default async function EditService({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ServiceFormPage serviceId={id} />;
}
