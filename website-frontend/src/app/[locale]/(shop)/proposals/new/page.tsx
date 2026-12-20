import { redirect } from "next/navigation";

// Gui de xuat can chon mot viec truoc: ve danh sach viec.
export default async function ProposalsNew({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect(`/${locale}/jobs`);
}
