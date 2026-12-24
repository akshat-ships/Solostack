import { redirect } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { getCurrentOrgRole, isReadOnlyRole } from "@/features/organizations/server-context";
import { StatementImport } from "@/features/collections/components/statement-import";

export const metadata = { title: "Match bank statement" };
export const dynamic = "force-dynamic";

export default async function StatementImportPage() {
  if (isReadOnlyRole(await getCurrentOrgRole())) redirect("/dashboard/collectant/invoices");
  return (
    <div className="space-y-6">
      <PageHeader
        title="Match your bank to your invoices"
        description="Upload your statement and Stackivo matches the money that came in to your open invoices. Review, then record them all in one go."
      />
      <StatementImport />
    </div>
  );
}
