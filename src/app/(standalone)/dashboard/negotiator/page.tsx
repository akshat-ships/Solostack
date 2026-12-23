import { DealWorkspace } from "@/features/deals/deal-workspace";

export const metadata = { title: "Negotiator" };
export const dynamic = "force-dynamic";

export default function Page({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  return <DealWorkspace mode="negotiator" searchParams={searchParams} />;
}
