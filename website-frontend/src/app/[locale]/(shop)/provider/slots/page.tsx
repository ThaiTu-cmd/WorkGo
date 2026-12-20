import { redirect } from "next/navigation";

// Khung gio dat lich nam trong tab "Upcoming slots" cua trang lich rang.
export default async function ProviderSlots({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect(`/${locale}/provider/availability`);
}
