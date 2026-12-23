import "server-only";

import { asOrgClient } from "@/lib/supabase/org-client";
import { pagesById } from "@/features/deals/paging";
import { getAdminSupabase } from "@/lib/supabase/admin";

/**
 * Invoices among `invoiceIds` with a client-reported payment awaiting the
 * freelancer's decision. Reminders skip these (Track 2.1): chasing someone
 * who has just said they paid is the fastest way to annoy a client.
 */
export async function invoicesWithPendingClaims(invoiceIds: string[]): Promise<Set<string>> {
  if (invoiceIds.length === 0) return new Set();
  const out = new Set<string>();
  const admin = asOrgClient(getAdminSupabase());
  // Do not interpret a failed or partial payment lookup as permission to send.
  for (let i = 0; i < invoiceIds.length; i += 100) {
    const pages = pagesById(async (after) => {
      let query = admin
        .from("payment_claims")
        .select("id, invoice_id", after ? {} : { count: "exact" })
        .eq("status", "pending")
        .in("invoice_id", invoiceIds.slice(i, i + 100))
        .order("id")
        .limit(200);
      if (after) query = query.gt("id", after);
      return await query;
    });
    for await (const page of pages) {
      for (const claim of page) out.add(claim.invoice_id);
    }
  }
  return out;
}
