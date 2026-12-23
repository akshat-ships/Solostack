import { notFound } from "next/navigation";
import { PreviewDesk } from "./preview-desk";

export const metadata = { title: "Collectant workspace preview", robots: { index: false } };

export default async function DealPreview({
  searchParams,
}: {
  searchParams: Promise<{ empty?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  return <PreviewDesk empty={(await searchParams).empty === "1"} />;
}
