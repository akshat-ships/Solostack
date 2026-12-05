import "server-only";

import { asOrgClient } from "@/lib/supabase/org-client";
import { getServerSupabase } from "@/lib/supabase/server";
import { collectionPilotOrganization } from "./pilot-server";
import { measurePilotOutcome, type OutcomeInvoice, type OutcomeLedgerRow, type PilotBaseline, type PilotOutcome } from "./pilot-outcomes";
import { summarizePilotCohort, type CurrencyCohortReport } from "./pilot-cohort";

const REPORT_LIMIT = 200;
export type PilotCohortResult = { status: "ready"; totalCases: number; reports: CurrencyCohortReport[]; asOf: string } | { status: "too_large"; totalCases: number };

/** Read the full retained prospective cohort, never just the recent case list.
 * Missing or incomplete evidence remains in the denominator, never zero cash. */
export async function loadPilotCohortReport(): Promise<PilotCohortResult> {
  const orgId = await collectionPilotOrganization();
  if (!orgId) throw new Error("Collection pilot unavailable");
  const db = asOrgClient(await getServerSupabase());
  const cohort = await db.from("collection_pilot_cohort").select("id, organization_id, invoice_id, enrolled_at, currency, initial_cash", { count: "exact" }).eq("organization_id", orgId).order("id").limit(REPORT_LIMIT);
  if (cohort.error || cohort.count === null || !cohort.data) throw new Error("Could not load pilot cohort");
  if (cohort.count > REPORT_LIMIT) return { status: "too_large", totalCases: cohort.count };
  if (cohort.count !== cohort.data.length) throw new Error("Incomplete pilot cohort");
  const ids = cohort.data.flatMap((r) => r.invoice_id ? [r.invoice_id] : []);
  const evidence: { baseline: PilotBaseline; invoice: OutcomeInvoice; ledger: OutcomeLedgerRow[] }[] = [];
  for (let i = 0; i < ids.length; i += 20) {
    const batch = ids.slice(i, i + 20);
    const [baselines, invoices] = await Promise.all([
      db.from("collection_pilot_baselines").select("*").eq("organization_id", orgId).in("invoice_id", batch),
      db.from("invoices").select("id, currency, status, total_amount, credited_amount, payment_amount, tds_deducted_amount, tds_applicable, tds_expected_amount").eq("organization_id", orgId).in("id", batch),
    ]);
    if (baselines.error || invoices.error) continue;
    const byInvoice = new Map((invoices.data ?? []).map((r) => [r.id, r]));
    const eligible = (baselines.data ?? []).filter((b) => byInvoice.has(b.invoice_id));
    if (!eligible.length) continue;
    const ledger = await db.from("invoice_payments").select("id, invoice_id, amount, tds_amount, currency, paid_at, created_at", { count: "exact" }).in("invoice_id", eligible.map((b) => b.invoice_id)).limit(1000);
    if (ledger.error || !ledger.data || ledger.count !== ledger.data.length) continue;
    const byLedger = new Map<string, OutcomeLedgerRow[]>();
    for (const row of ledger.data) {
      const list = byLedger.get(row.invoice_id) ?? [];
      list.push(row);
      byLedger.set(row.invoice_id, list);
    }
    for (const baseline of eligible) evidence.push({ baseline, invoice: byInvoice.get(baseline.invoice_id)!, ledger: byLedger.get(baseline.invoice_id) ?? [] });
  }
  const asOf = new Date().toISOString();
  const outcomes = new Map<string, PilotOutcome>();
  for (const item of evidence) outcomes.set(item.baseline.invoice_id, measurePilotOutcome(item.baseline, item.invoice, item.ledger, asOf));
  return { status: "ready", totalCases: cohort.count, reports: summarizePilotCohort(cohort.data, outcomes, orgId, asOf), asOf };
}
