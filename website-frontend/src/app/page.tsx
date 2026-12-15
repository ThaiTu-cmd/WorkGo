import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "WorkGo" };

export default function RootPage() {
  redirect("/vi");
}
