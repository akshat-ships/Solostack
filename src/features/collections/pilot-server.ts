import "server-only";

import { getCurrentOrganizationId, getCurrentOrgRole } from "@/features/organizations/server-context";
import { asOrgClient } from "@/lib/supabase/org-client";
import { getServerSupabase } from "@/lib/supabase/server";
import { settlementFromSummary } from "@/features/invoices/settlement";
import { istDateOf } from "@/features/compliance/msme/claim";
import { canAccessPilot, canEnrollPilotInvoice } from "./pilot-access";

export async function collectionPilotOrganization() {
  const [orgId, role] = await Promise.all([getCurrentOrganizationId(), getCurrentOrgRole()]);
  return canAccessPilot(orgId, role, process.env.STACKIVO_COLLECTIONS_PILOT_ORG_IDS) ? orgId : null;
}

export async function loadPilotInvoice(invoiceId: string) {
  const orgId = await collectionPilotOrganization();
  if (!orgId) return null;
  const db = asOrgClient(await getServerSupabase());
  const { data, error } = await db.from("invoices").select("id, invoice_number, client_id, currency, status, due_date, total_amount, payment_amount, tds_applicable, tds_expected_amount, tds_deducted_amount, credited_amount").eq("organization_id", orgId).eq("id", invoiceId).maybeSingle();
  if (error) throw new Error("Could not load pilot invoice");
  if (!data || data.status === "draft" || !data.due_date) return null;
  const settlement = settlementFromSummary(data);
  return { ...data, currency: data.currency || "INR", settlement, eligible: canEnrollPilotInvoice({ clientId: data.client_id, dueDate: data.due_date, status: data.status, payableNow: settlement.payableNow }, istDateOf()) };
}

/** Includes closed cases, unlike the receivables dashboard. Bounded for pilot. */
export async function loadRecentPilotCases() {
  const orgId = await collectionPilotOrganization();
  if (!orgId) throw new Error("Collection pilot unavailable");
  const db = asOrgClient(await getServerSupabase());
  const cases = await db.from("collection_cases").select("invoice_id, revision").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(20);
  if (cases.error) throw new Error("Could not load pilot cases");
  if (!cases.data?.length) return [];
  const invoices = await db.from("invoices").select("id, invoice_number, status").eq("organization_id", orgId).in("id", cases.data.map((c) => c.invoice_id));
  if (invoices.error) throw new Error("Could not load pilot invoices");
  const byId = new Map((invoices.data ?? []).map((i) => [i.id, i]));
  return cases.data.flatMap((c) => {
    const invoice = byId.get(c.invoice_id);
    return invoice ? [{ ...invoice, revision: c.revision }] : [];
  });
}

/** Explicit workspace scoping; never rely on legacy invoice visibility fallbacks. */
export async function loadPilotOverdue() {
  const orgId = await collectionPilotOrganization();
  if (!orgId) throw new Error("Collection pilot unavailable");
  const db = asOrgClient(await getServerSupabase());
  const { data, error } = await db.from("invoices").select("id, invoice_number, client_id, currency, due_date, total_amount, payment_amount, tds_applicable, tds_expected_amount, tds_deducted_amount, credited_amount").eq("organization_id", orgId).in("status", ["sent", "viewed", "overdue", "partially_paid"]).lt("due_date", istDateOf()).not("client_id", "is", null).order("due_date").limit(100);
  if (error) throw new Error("Could not load overdue invoices");
  const eligible = (data ?? []).map((i) => ({ ...i, outstanding: settlementFromSummary(i).payableNow })).filter((i) => i.outstanding > 0);
  const ids = [...new Set(eligible.flatMap((i) => i.client_id ? [i.client_id] : []))];
  const clients = ids.length ? await db.from("clients").select("id, full_name, company_name, business_name").eq("organization_id", orgId).in("id", ids) : null;
  if (clients?.error) throw new Error("Could not load invoice clients");
  const names = new Map((clients?.data ?? []).map((c) => [c.id, c.company_name || c.business_name || c.full_name]));
  return eligible.map((i) => ({ id: i.id, invoiceNumber: i.invoice_number, dueDate: i.due_date, outstanding: i.outstanding, currency: i.currency || "INR", clientName: (i.client_id && names.get(i.client_id)) || "Client" }));
}
