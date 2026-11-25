import "server-only";

import { getAdminSupabase } from "@/lib/supabase/admin";

/**
 * Invoices among `invoiceIds` with a client-reported payment awaiting the
 * freelancer's decision. Reminders skip these (Track 2.1): chasing someone
 * who has just said they paid is the fastest way to annoy a client.
 */
export async function invoicesWithPendingClaims(invoiceIds: string[]): Promise<Set<string>> {
  if (invoiceIds.length === 0) return new Set();
  const out = new Set<string>();
  const admin = getAdminSupabase();
  for (let i = 0; i < invoiceIds.length; i += 500) {
    const { data } = await admin
      .from("payment_claims")
      .select("invoice_id")
      .eq("status", "pending")
      .in("invoice_id", invoiceIds.slice(i, i + 500));
    for (const r of (data as Array<{ invoice_id: string }> | null) ?? []) out.add(r.invoice_id);
  }
  return out;
}
