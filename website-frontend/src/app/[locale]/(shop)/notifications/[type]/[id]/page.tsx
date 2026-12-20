import NotificationDetailPage from "@/features/notifications/NotificationDetailPage";

export default async function NotificationDetail({ params }: { params: Promise<{ type: string; id: string }> }) {
  const { type, id } = await params;
  return <NotificationDetailPage referenceType={decodeURIComponent(type)} referenceId={decodeURIComponent(id)} />;
}
