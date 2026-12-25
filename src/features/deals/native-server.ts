import "server-only";

import { getServerSupabase } from "@/lib/supabase/server";
import { asOrgClient } from "@/lib/supabase/org-client";

import { readInvoiceIndex } from "./invoice-index";

// Read through the same session and RLS used in Invoices you sent. This overview owns
// no settlement, matching or contact actions and never totals the two sources.
export async function upcoming(organizationId: string) {
  return readInvoiceIndex(asOrgClient(await getServerSupabase()), organizationId);
}

import { getClientDisplayName } from "../clients/utils";
import type { LinkedClient } from "./connections";

// Only fetch clients explicitly referenced in this actor's deals or selected
// in the current workspace. Never send the address book to the browser.
export async function clientLinks(org: string, ids: string[]): Promise<LinkedClient[]> {
  if (!ids.length) return [];
  return readClients(asOrgClient(await getServerSupabase()), org, ids);
}
export async function readClients(
  db: ReturnType<typeof asOrgClient>,
  org: string,
  ids: string[],
): Promise<LinkedClient[]> {
  const requested = [...new Set(ids)];
  const clients: LinkedClient[] = [];
  for (let i = 0; i < requested.length; i += 50) {
    const { data, error } = await db
      .from("clients")
      .select("id,full_name,business_name,company_name,reminders_paused,needs_review")
      .eq("organization_id", org)
      .in("id", requested.slice(i, i + 50));
    if (error || !data) throw Error("Could not confirm client access.");
    for (const c of data)
      clients.push({
        id: c.id,
        name: getClientDisplayName({
          fullName: c.full_name,
          businessName: c.business_name ?? c.company_name,
        }).trim(),
        paused: !!c.reminders_paused,
        needsReview: !!c.needs_review,
      });
  }
  return clients;
}
