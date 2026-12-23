import { notFound } from "next/navigation";
import { PreviewDesk } from "./preview-desk";

export const metadata = { title: "Collectant workspace preview", robots: { index: false } };

export default async function DealPreview({
  searchParams,
}: {
  searchParams: Promise<{ empty?: string; mode?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { empty, mode } = await searchParams;
  return (
    <PreviewDesk
      empty={empty === "1"}
      start={mode === "negotiator" || mode === "reviewer" ? mode : "collectant"}
    />
  );
}
