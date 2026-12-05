import "server-only";

import { getServerSupabase } from "@/lib/supabase/server";
import { asOrgClient } from "@/lib/supabase/org-client";
import { getCurrentOrganizationId, getCurrentOrgRole } from "@/features/organizations/server-context";
import { istDateOf } from "@/features/compliance/msme/claim";
import { settlementFromSummary } from "@/features/invoices/settlement";
import { decideCollection } from "./case-policy";
import { replayCase } from "./case-replay";
import { collectionEvidenceRpcArgs, collectionEvidenceSchema } from "./evidence-intake";
import { buildReviewQueue, projectReviewItem, recordReviewIntent, type ReviewDisposition, type ReviewSnapshot } from "./review-queue";

/** Manual operator intake only. No API route, action, or scheduled job calls this yet. */
export async function recordCollectionEvidence(input: unknown) {
  const parsed = collectionEvidenceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid collection evidence" } as const;
  const [orgId, role] = await Promise.all([getCurrentOrganizationId(), getCurrentOrgRole()]);
  if (!orgId || (role !== "owner" && role !== "admin" && role !== "member")) return { ok: false, error: "Collection case unavailable" } as const;
  const db = asOrgClient(await getServerSupabase());
  const { data, error } = await db.rpc("append_collection_case_event", collectionEvidenceRpcArgs(parsed.data));
  if (error || typeof data !== "number") return { ok: false, error: error?.code === "40001" ? "Collection case changed; reload the history" : "Could not record collection evidence" } as const;
  return { ok: true, revision: data } as const;
}

/** Shadow-only recommendation. This is not an authorization to execute it.
 * Re-read all relevant rows transactionally before any future execution. */
export async function loadCollectionCaseDecision(invoiceId: string) {
  const [orgId, role] = await Promise.all([getCurrentOrganizationId(), getCurrentOrgRole()]);
  if (!orgId || (role !== "owner" && role !== "admin" && role !== "member")) throw new Error("Collection case unavailable");
  const db = asOrgClient(await getServerSupabase());
  const { data: row, error: caseError } = await db.from("collection_cases").select("*").eq("invoice_id", invoiceId).eq("organization_id", orgId).maybeSingle();
  if (caseError) throw new Error("Could not load collection case");
  if (!row) return null;
  const [history, invoiceRead, claims] = await Promise.all([
    db.from("collection_case_events").select("*").eq("invoice_id", invoiceId).order("revision").limit(1000),
    db.from("invoices").select("id, user_id, client_id, currency, status, due_date, total_amount, payment_amount, tds_applicable, tds_expected_amount, tds_deducted_amount, credited_amount, reminders_paused").eq("id", invoiceId).eq("organization_id", orgId).maybeSingle(),
    db.from("payment_claims").select("id").eq("invoice_id", invoiceId).eq("organization_id", orgId).eq("status", "pending").limit(1),
  ]);
  if (history.error || invoiceRead.error || claims.error || !invoiceRead.data) throw new Error("Could not load complete collection evidence");
  const invoice = invoiceRead.data;
  if (!invoice.due_date || invoice.status === "draft") throw new Error("Invoice not eligible for collections");
  const [client, seller] = await Promise.all([
    invoice.client_id ? db.from("clients").select("reminders_paused").eq("id", invoice.client_id).eq("organization_id", orgId).maybeSingle() : Promise.resolve(null),
    db.from("user_profiles").select("invoice_send_reminders").eq("id", invoice.user_id).maybeSingle(),
  ]);
  if (client?.error || seller.error) throw new Error("Could not check collection preferences");
  const state = replayCase(row, history.data ?? []);
  const settlement = settlementFromSummary(invoice);
  const observation = {
    invoiceId,
    dueDate: invoice.due_date,
    payableNow: settlement.payableNow,
    cashReceived: settlement.cashReceived,
    settled: settlement.settled,
    cancelled: invoice.status === "cancelled",
    pendingClaim: (claims.data?.length ?? 0) > 0,
    remindersPaused: Boolean(invoice.reminders_paused || !client?.data || client.data.reminders_paused || !seller.data || seller.data.invoice_send_reminders === false),
  };
  const today = istDateOf();
  const snapshot: ReviewSnapshot = { organizationId: orgId, revision: row.revision, state, observation, today, clientId: invoice.client_id, currency: invoice.currency || "INR" };
  const decision = decideCollection(state, observation, today);
  return { revision: row.revision, state, decision, snapshot, reviewItem: projectReviewItem(snapshot) };
}

/** Bounded read-only operator queue page. No approval state is persisted yet. */
export async function loadCollectionReviewQueue(afterInvoiceId?: string) {
  const [orgId, role] = await Promise.all([getCurrentOrganizationId(), getCurrentOrgRole()]);
  if (!orgId || (role !== "owner" && role !== "admin" && role !== "member")) throw new Error("Collection queue unavailable");
  const db = asOrgClient(await getServerSupabase());
  let query = db.from("collection_cases").select("invoice_id").eq("organization_id", orgId).order("invoice_id").limit(21);
  if (afterInvoiceId) query = query.gt("invoice_id", afterInvoiceId);
  const { data, error } = await query;
  if (error || !data) throw new Error("Could not load collection queue");
  const page = data.slice(0, 20);
  const snapshots: ReviewSnapshot[] = [];
  for (let i = 0; i < page.length; i += 4) {
    const batch = await Promise.all(page.slice(i, i + 4).map((row) => loadCollectionCaseDecision(row.invoice_id)));
    for (const entry of batch) if (entry) snapshots.push(entry.snapshot);
  }
  return { items: buildReviewQueue(snapshots, orgId), nextCursor: data.length > 20 ? page[page.length - 1]!.invoice_id : null };
}

/** Preview a manual review receipt against fresh authenticated evidence. The
 * receipt is not durable yet and cannot be passed to a message executor. */
export async function previewCollectionReview(invoiceId: string, itemKey: string, disposition: ReviewDisposition) {
  const fresh = await loadCollectionCaseDecision(invoiceId);
  if (!fresh) throw new Error("Collection case unavailable");
  return recordReviewIntent(itemKey, fresh.snapshot, disposition);
}
