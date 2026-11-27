import "server-only";

import { applyMergeFieldsForReader, resolveMergeContext } from "@/features/templates/merge-fields";
import { getAdminSupabase } from "@/lib/supabase/admin";
import type {
  ClientRow,
  ProposalItemRow,
  ProposalRow,
  ProjectRow,
  UserProfileRow,
} from "@/lib/supabase/types";
import { createSignedStorageUrl } from "@/features/profile/storage";
import { isValidPublicShareToken } from "@/features/share/server";
import { loadSchedule, scheduleAddsUp } from "./schedule/server";

/** What the client sees of the payment schedule (Track 2.4). */
export interface PublicMilestone {
  label: string;
  amount: number;
  share: number;
  onAcceptance: boolean;
  isBalance: boolean;
  invoice: { token: string | null; status: string; total: number } | null;
}

export interface PublicProposalData {
  proposal: ProposalRow;
  items: ProposalItemRow[];
  seller: UserProfileRow | null;
  client: ClientRow | null;
  project: ProjectRow | null;
  logoUrl: string | null;
  schedule: PublicMilestone[];
}

export async function getPublicProposal(
  token: string,
): Promise<PublicProposalData | null> {
  if (!isValidPublicShareToken(token)) return null;
  const admin = getAdminSupabase();
  const { data: proposalData } = await admin
    .from("proposals")
    .select("*")
    .eq("public_token", token)
    .maybeSingle();
  if (!proposalData) return null;

  const proposal = proposalData as unknown as ProposalRow;
  const [{ data: items }, { data: seller }, { data: client }, { data: project }] =
    await Promise.all([
      admin
        .from("proposal_items")
        .select("*")
        .eq("proposal_id", proposal.id)
        .order("sort_order", { ascending: true }),
      admin
        .from("user_profiles")
        .select("*")
        .eq("id", proposal.user_id)
        .maybeSingle(),
      proposal.client_id
        ? admin.from("clients").select("*").eq("id", proposal.client_id).maybeSingle()
        : Promise.resolve({ data: null }),
      proposal.project_id
        ? admin.from("projects").select("*").eq("id", proposal.project_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  const sellerRow = (seller as unknown as UserProfileRow | null) ?? null;
  const views = await loadSchedule(admin, proposal.id, Number(proposal.subtotal) || 0);
  // A schedule broken by later edits is not shown (or agreed to).
  const schedule = (scheduleAddsUp(views) ? views : []).map((m) => ({
    label: m.label,
    amount: m.amount,
    share: m.share,
    onAcceptance: m.onAcceptance,
    isBalance: m.kind === "balance",
    invoice: m.invoice && m.invoice.status !== "cancelled" && m.invoice.status !== "draft"
      ? { token: m.invoice.token, status: m.invoice.status, total: m.invoice.total }
      : null,
  }));
  const logoUrl =
    (await createSignedStorageUrl("branding-assets", sellerRow?.logo_url, admin)) ??
    (await createSignedStorageUrl("branding-assets", sellerRow?.brand_icon_url, admin));

  const clientRow = (client as unknown as ClientRow | null) ?? null;
  const projectRow = (project as unknown as ProjectRow | null) ?? null;
  // Fill {{client_name}}-style tokens for the reader; a proposal created
  // from a template before its client was chosen still carries them.
  const ctx = resolveMergeContext({
    client: clientRow ? { fullName: clientRow.full_name, businessName: clientRow.business_name, email: clientRow.email } : null,
    project: projectRow ? { name: projectRow.name } : null,
    seller: sellerRow ? { businessName: sellerRow.business_name, companyName: sellerRow.company_name, fullName: sellerRow.full_name } : null,
    currency: proposal.currency,
  });
  return {
    proposal: applyMergeFieldsForReader(proposal, ctx),
    items: applyMergeFieldsForReader((items as unknown as ProposalItemRow[]) ?? [], ctx),
    seller: sellerRow,
    client: clientRow,
    project: projectRow,
    logoUrl,
    schedule,
  };
}

export async function recordProposalView(token: string): Promise<void> {
  if (!isValidPublicShareToken(token)) return;
  const admin = getAdminSupabase();
  const { data } = await admin
    .from("proposals")
    .select("id, user_id, organization_id, title, status, viewed_at")
    .eq("public_token", token)
    .maybeSingle();
  if (!data) return;
  const proposal = data as {
    id: string;
    user_id: string;
    organization_id: string;
    title: string;
    status: string;
    viewed_at: string | null;
  };
  if (
    proposal.viewed_at &&
    Date.now() - new Date(proposal.viewed_at).getTime() < 60 * 60 * 1000
  ) {
    return;
  }

  const patch: Record<string, unknown> = {
    viewed_at: new Date().toISOString(),
  };
  if (proposal.status === "sent") patch.status = "viewed";
  await admin.from("proposals").update(patch as never).eq("id", proposal.id);

  await admin.from("activity_events").insert({
    user_id: proposal.user_id,
    organization_id: proposal.organization_id,
    kind: "proposal_viewed",
    entity_type: "proposal",
    entity_id: proposal.id,
    title: `"${proposal.title}" viewed`,
    metadata: { via: "public_link" },
  } as never);

  await admin.from("notifications").insert({
    user_id: proposal.user_id,
    type: "proposal_viewed",
    title: `"${proposal.title}" viewed`,
    message: "Your client just opened this proposal.",
  } as never);
}
