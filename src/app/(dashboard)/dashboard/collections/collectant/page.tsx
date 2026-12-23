import { getCurrentUser } from "@/features/auth/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { getCurrentOrganizationId, getCurrentOrgRole } from "@/features/organizations/server-context";
import { istDateOf } from "@/features/compliance/msme/claim";
import { CollectantPreview } from "@/features/collections/components/collectant-preview";
import { canAccessCollectantPreview } from "@/features/collections/pilot-access";
import { reviewerAiOrganization } from "@/features/collections/collectant-reviewer-ai-server";

export const metadata = { title: "Collectant preview" };
export const dynamic = "force-dynamic";

export default async function CollectantPreviewPage() {
  const [org, role, user] = await Promise.all([getCurrentOrganizationId(), getCurrentOrgRole(), getCurrentUser()]);
  if (!user || !org || !canAccessCollectantPreview(org, role, process.env.STACKIVO_COLLECTANT_PREVIEW_ORG_IDS)) notFound();
  const aiEnabled = Boolean(org && await reviewerAiOrganization() === org);
  const previewScope = JSON.stringify([org, user.id]);
  return <div className="space-y-6"><PageHeader title="Collectant" description="Resolve what is holding up payment, one case at a time." actions={<Button asChild size="lg" variant="outline"><Link href="/dashboard/collections">Back to collections</Link></Button>} /><CollectantPreview key={previewScope} previewScope={previewScope} today={istDateOf()} reviewerAiEnabled={aiEnabled} /></div>;
}
