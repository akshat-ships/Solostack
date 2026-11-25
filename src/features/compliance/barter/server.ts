import "server-only";

/** Barter log reads (Track 1.7). Request client → RLS = caller's active org. */

import { getServerSupabase } from "@/lib/supabase/server";
import { asOrgClient } from "@/lib/supabase/org-client";
import type { BarterDealRow } from "@/lib/supabase/types";
import type { BarterEntry } from "./summary";

export interface BarterRecord extends BarterEntry {
  deliverables: string | null;
  returnedOn: string | null;
  notes: string | null;
}

export function mapBarter(r: BarterDealRow): BarterRecord {
  return {
    id: r.id,
    brandName: r.brand_name,
    clientId: r.client_id,
    receivedOn: r.received_on,
    kind: r.kind,
    description: r.description,
    deliverables: r.deliverables,
    fairValue: Number(r.fair_value),
    kept: r.kept,
    returnedOn: r.returned_on,
    tdsAmount: Number(r.tds_amount),
    invoiceId: r.invoice_id,
    notes: r.notes,
  };
}

export async function listBarter(range: { start: string; end: string }): Promise<BarterRecord[]> {
  const supabase = asOrgClient(await getServerSupabase());
  const { data } = await supabase
    .from("barter_deals")
    .select("*")
    .gte("received_on", range.start)
    .lte("received_on", range.end)
    .order("received_on", { ascending: false })
    .limit(2000);
  return ((data as BarterDealRow[] | null) ?? []).map(mapBarter);
}

export async function getBarter(id: string): Promise<BarterRecord | null> {
  const supabase = asOrgClient(await getServerSupabase());
  const { data } = await supabase.from("barter_deals").select("*").eq("id", id).maybeSingle();
  return data ? mapBarter(data as BarterDealRow) : null;
}

/** Invoice numbers for linked invoices (for display / CSV). */
export async function invoiceNumbersFor(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const supabase = asOrgClient(await getServerSupabase());
  const { data } = await supabase.from("invoices").select("id, invoice_number").in("id", ids);
  return new Map(((data as Array<{ id: string; invoice_number: string }> | null) ?? []).map((r) => [r.id, r.invoice_number]));
}
