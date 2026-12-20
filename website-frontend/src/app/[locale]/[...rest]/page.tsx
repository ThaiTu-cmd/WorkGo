import { notFound } from "next/navigation";

// Triggers src/app/[locale]/not-found.tsx (with locale, header, and footer) for unmatched paths.
export default function CatchAllNotFound() {
  notFound();
}
