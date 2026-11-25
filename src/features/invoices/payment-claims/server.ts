import "server-only";

import { getServerSupabase } from "@/lib/supabase/server";
import { asOrgClient } from "@/lib/supabase/org-client";
import type { PaymentClaimRow } from "@/lib/supabase/types";

/** Claims for one invoice, newest first (RLS = active org). */
export async function listClaimsForInvoice(invoiceId: string): Promise<PaymentClaimRow[]> {
  const supabase = asOrgClient(await getServerSupabase());
  const { data } = await supabase
    .from("payment_claims")
    .select("*")
    .eq("invoice_id", invoiceId)
    .order("created_at", { ascending: false })
    .limit(20);
  return (data as PaymentClaimRow[] | null) ?? [];
}

/** Pending claims across the active org, for the invoices list banner. */
export async function listPendingClaims(): Promise<Array<Pick<PaymentClaimRow, "id" | "invoice_id" | "amount" | "currency" | "created_at">>> {
  const supabase = asOrgClient(await getServerSupabase());
  const { data } = await supabase
    .from("payment_claims")
    .select("id, invoice_id, amount, currency, created_at")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(100);
  return (data as Array<Pick<PaymentClaimRow, "id" | "invoice_id" | "amount" | "currency" | "created_at">> | null) ?? [];
}
