import ReviewPage from "@/features/orders/ReviewPage";

export default async function OrderReview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReviewPage orderId={decodeURIComponent(id)} />;
}
