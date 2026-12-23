import { PageHeader } from "@/components/shared/page-header";
import { IvoEntryPoint } from "@/features/ai-workflows/components/ivo-entry-point";
import { listContracts } from "@/features/contracts/server";
import { CONTRACT_STATUS_LABEL } from "@/features/contracts/status";
import { DocumentStageBoard, type DocumentStage } from "@/features/documents/stage-board";
import { isLate } from "@/features/invoices/balance";
import { listInvoices } from "@/features/invoices/server";
import { INVOICE_STATUS_LABEL } from "@/features/invoices/status";
import { listProposals } from "@/features/proposals/server";
import { PROPOSAL_STATUS_LABEL } from "@/features/proposals/status";
import { listSendsForOwner } from "@/features/questionnaires/server";
import { listWelcomeDocuments } from "@/features/welcome-documents/server";

export const metadata = { title: "Documents" };
export const dynamic = "force-dynamic";

const PER_STAGE = 3;

export default async function DocumentsPage() {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const [briefs, proposals, contracts, guides, invoices] = await Promise.all([
    listSendsForOwner(),
    listProposals({ limit: PER_STAGE }),
    listContracts({ limit: PER_STAGE }),
    listWelcomeDocuments(),
    listInvoices({ limit: 200 }),
  ]);
  const stages: DocumentStage[] = [
    {
      title: "Learn the brief",
      slug: "questionnaires",
      items: briefs.slice(0, PER_STAGE).map((b) => ({
        id: b.id,
        title: b.title,
        note: b.submittedAt ? "Answered" : "Waiting for answers",
        href: "/dashboard/questionnaires",
      })),
    },
    {
      title: "Make the offer",
      slug: "proposals",
      items: proposals.map((p) => ({
        id: p.id,
        title: p.title,
        note: PROPOSAL_STATUS_LABEL[p.status],
        href: `/dashboard/proposals/${p.id}`,
      })),
    },
    {
      title: "Agree the terms",
      slug: "contracts",
      items: contracts.map((c) => ({
        id: c.id,
        title: c.title,
        note: CONTRACT_STATUS_LABEL[c.status],
        href: `/dashboard/contracts/${c.id}`,
      })),
    },
    {
      title: "Welcome them",
      slug: "welcome",
      items: guides.slice(0, PER_STAGE).map((g) => ({
        id: g.id,
        title: g.title,
        note: g.clientName ?? "No client",
        href: `/dashboard/welcome/${g.id}`,
      })),
    },
    {
      title: "Send the bill",
      slug: "invoices",
      items: invoices.slice(0, PER_STAGE).map((i) => ({
        id: i.id,
        title: i.invoiceNumber,
        note: INVOICE_STATUS_LABEL[i.status],
        href: `/dashboard/invoices/${i.id}`,
      })),
    },
    {
      title: "Get it paid",
      slug: "collections",
      items: invoices
        .filter((i) => isLate(i, today))
        .slice(0, PER_STAGE)
        .map((i) => ({
          id: i.id,
          title: i.invoiceNumber,
          note: "Late",
          href: `/dashboard/invoices/${i.id}`,
        })),
    },
  ];
  return (
    <div className="space-y-6">
      <PageHeader
        title="Every document, in the order you’ll need it"
        description="From the first hello to the last payment. Open a stage to make the next one."
        actions={
          <IvoEntryPoint
            prompt="What documents should I send a new client, and in what order?"
            variant="secondary"
          />
        }
      />
      <DocumentStageBoard stages={stages} />
    </div>
  );
}
