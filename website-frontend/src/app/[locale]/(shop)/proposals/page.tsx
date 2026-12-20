import { redirect } from "next/navigation";

// De xuat luon gan voi mot viec: khong co ma viec thi ve "Viec cua toi".
export default async function ProposalsIndex({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect(`/${locale}/jobs?view=mine`);
}
