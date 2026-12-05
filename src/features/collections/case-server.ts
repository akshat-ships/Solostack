import "server-only";

import { getServerSupabase } from "@/lib/supabase/server";
import { asOrgClient } from "@/lib/supabase/org-client";
import { getCurrentOrganizationId, getCurrentOrgRole } from "@/features/organizations/server-context";
import { istDateOf } from "@/features/compliance/msme/claim";
import { settlementFromSummary } from "@/features/invoices/settlement";
import { decideCollection } from "./case-policy";
import { replayCase } from "./case-replay";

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
    db.from("invoices").select("id, user_id, client_id, status, due_date, total_amount, payment_amount, tds_applicable, tds_expected_amount, tds_deducted_amount, credited_amount, reminders_paused").eq("id", invoiceId).eq("organization_id", orgId).maybeSingle(),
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
  const decision = decideCollection(state, {
    invoiceId,
    dueDate: invoice.due_date,
    payableNow: settlement.payableNow,
    cashReceived: settlement.cashReceived,
    settled: settlement.settled,
    cancelled: invoice.status === "cancelled",
    pendingClaim: (claims.data?.length ?? 0) > 0,
    remindersPaused: Boolean(invoice.reminders_paused || !client?.data || client.data.reminders_paused || !seller.data || seller.data.invoice_send_reminders === false),
  }, istDateOf());
  return { revision: row.revision, state, decision };
}
