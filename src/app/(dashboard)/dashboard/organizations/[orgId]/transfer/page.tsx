import { redirect } from "next/navigation";
import { getOrgDetailsAction, listOrgMembersAction } from "@/features/organizations/actions";
import { TransferOrgPage } from "@/features/organizations/components/transfer-org-page";

export const metadata = { title: "Transfer Ownership" };

export default async function TransferOrgPageWrapper({
  params,
}: {
  params: Promise<{ orgId: string }>;
}) {
  const { orgId } = await params;
  const [result, membersResult] = await Promise.all([
    getOrgDetailsAction(orgId),
    listOrgMembersAction(orgId),
  ]);

  if (!result.ok || !result.data) {
    redirect("/dashboard/organizations");
  }

  const members = membersResult.ok ? membersResult.data.members : [];

  return <TransferOrgPage initialData={result.data} members={members} orgId={orgId} />;
}