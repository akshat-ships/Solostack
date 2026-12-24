import { listClients } from "@/features/clients/server";
import { listProjects } from "@/features/projects/server";
import { ProposalTemplateStartView } from "@/features/proposals/components/proposal-template-start-view";
import { listTemplates } from "@/features/templates/server";

export const metadata = {
  title: "New proposal",
};

export const dynamic = "force-dynamic";

export default async function NewProposalPage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string | string[] }>;
}) {
  const { client: forClient } = await searchParams;
  const [templates, clients, projects] = await Promise.all([
    listTemplates("proposal"),
    listClients({ limit: 300 }),
    listProjects({ limit: 300 }),
  ]);

  return (
    <ProposalTemplateStartView
      templates={templates}
      // Only a client this workspace can already see is accepted.
      clientId={clients.find((c) => c.id === forClient)?.id}
      clients={clients.map((client) => ({
        id: client.id,
        name: client.businessName || client.fullName,
        email: client.email,
        currency: client.currency,
      }))}
      projects={projects.map((project) => ({
        id: project.id,
        name: project.name,
        clientId: project.clientId,
      }))}
    />
  );
}
