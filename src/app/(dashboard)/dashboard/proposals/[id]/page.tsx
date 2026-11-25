import { notFound } from "next/navigation";

import { listClients } from "@/features/clients/server";
import { listProjects } from "@/features/projects/server";
import { ProposalBuilderView } from "@/features/proposals/components/proposal-builder-view";
import { getProposalWithItems } from "@/features/proposals/server";
import { getServerSupabase } from "@/lib/supabase/server";
import type { UserProfileRow } from "@/lib/supabase/types";
import { getCurrentOrgRole, isReadOnlyRole } from "@/features/organizations/server-context";
import { loadSchedule } from "@/features/proposals/schedule/server";
import { PaymentScheduleCard } from "@/features/proposals/schedule/components/payment-schedule-card";

export const metadata = {
  title: "Proposal Builder | Stackivo",
};

interface Props {
  params: Promise<{ id: string }>;
}

export default async function ProposalBuilderPage({ params }: Props) {
  const { id } = await params;
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [record, clients, projects, role] = await Promise.all([
    getProposalWithItems(id),
    listClients({ limit: 300 }),
    listProjects({ limit: 300 }),
    getCurrentOrgRole(),
  ]);
  if (!record) notFound();
  const p = record.proposal;
  const subtotal = Number(p.subtotal) || 0;
  // RLS-scoped (request client): only this org's schedule.
  const milestones = await loadSchedule(supabase, p.id, subtotal);
  const { data: profile } = user
    ? await supabase
        .from("user_profiles")
        .select("gst_registered, state_code, invoice_default_gst_rate, lut_number")
        .eq("id", user.id)
        .maybeSingle()
    : { data: null };
  const seller = profile as Pick<
    UserProfileRow,
    "gst_registered" | "state_code" | "invoice_default_gst_rate" | "lut_number"
  > | null;

  return (
    <div className="space-y-6">
    <ProposalBuilderView
      proposal={record.proposal}
      items={record.items}
      seller={{
        gstRegistered: seller?.gst_registered ?? false,
        stateCode: seller?.state_code ?? null,
        defaultGstRate: seller?.invoice_default_gst_rate ?? 18,
        lutNumber: seller?.lut_number ?? null,
      }}
      clients={clients.map((client) => ({
        id: client.id,
        name: client.businessName || client.fullName,
        email: client.email,
        country: client.country,
        currency: client.currency,
        isForeign: client.isForeign,
        gstRegistered: client.gstRegistered,
        stateCode: client.stateCode,
      }))}
      projects={projects.map((project) => ({
        id: project.id,
        name: project.name,
        clientId: project.clientId,
      }))}
    />
    <PaymentScheduleCard
      proposalId={p.id}
      editable={["draft", "sent", "viewed"].includes(p.status) && milestones.every((m) => !m.invoice)}
      billable={["accepted", "converted"].includes(p.status)}
      hasClient={Boolean(p.clientId)}
      readOnly={isReadOnlyRole(role)}
      subtotal={subtotal}
      currency={p.currency}
      plusGst={p.taxAmount > 0}
      milestones={milestones}
    />
    </div>
  );
}
