import { notFound } from "next/navigation";
import UiKitShowcase from "./UiKitShowcase";

// Internal design-system sample page: available in `next dev` only.
export default function DevUiPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <UiKitShowcase />;
}
