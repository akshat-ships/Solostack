import { DealWorkspace } from "@/features/deals/deal-workspace";

export const metadata = { title: "Collectant" };
export const dynamic = "force-dynamic";

export default function Page({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  return <DealWorkspace mode="collectant" searchParams={searchParams} />;
}
