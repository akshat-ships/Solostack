import type { OrgSupabaseClient } from "@/lib/supabase/org-client";
import { nativeOverview } from "./native";
import { pagesById } from "./paging";
import { payerKey } from "./model";

// Keep only reference keys and the five earliest payable invoices. A reference
// outside that preview must still prevent a duplicate follow-up in Deals.
export async function readInvoiceIndex(db: OrgSupabaseClient, org: string) {
  const pages = pagesById(async (after) => {
    let query = db
      .from("invoices")
      .select(
        "id,invoice_number,due_date,currency,total_amount,payment_amount,credited_amount,tds_applicable,tds_expected_amount,tds_deducted_amount,status",
        after ? {} : { count: "exact" },
      )
      .eq("organization_id", org)
      .eq("currency", "INR")
      .in("status", ["sent", "viewed", "overdue", "partially_paid"])
      .order("id")
      .limit(200);
    if (after) query = query.gt("id", after);
    return await query;
  });
  const keys = new Set<string>();
  let preview: ReturnType<typeof nativeOverview> = [];
  for await (const page of pages) {
    const open = nativeOverview(page, []);
    for (const invoice of open) keys.add(payerKey(invoice.reference));
    preview = [...preview, ...open]
      .sort((a, b) =>
        a.due === b.due
          ? a.id.localeCompare(b.id)
          : !a.due
            ? 1
            : !b.due
              ? -1
              : a.due.localeCompare(b.due),
      )
      .slice(0, 5);
  }
  return { preview, references: [...keys] };
}
export type InvoiceIndex = Awaited<ReturnType<typeof readInvoiceIndex>>;
