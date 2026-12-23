import "server-only";
import { getCurrentOrgRole } from "@/features/organizations/server-context";
import { asOrgClient } from "@/lib/supabase/org-client";
import { getServerSupabase } from "@/lib/supabase/server";
import { contactHold } from "./contact";

// Called at preparation and again at execution. Never reuse a claim or pause
// decision from the browser or from a previous approval card.
export async function checkReminderContact(invoice: {
  id: string;
  client_id: string | null;
  reminders_paused: boolean | null;
}) {
  const role = await getCurrentOrgRole();
  if (role !== "owner" && role !== "admin" && role !== "member")
    return "You can’t send reminders in this workspace.";
  const db = asOrgClient(await getServerSupabase());
  const [claim, client] = await Promise.all([
    db
      .from("payment_claims")
      .select("id")
      .eq("invoice_id", invoice.id)
      .eq("status", "pending")
      .limit(1),
    invoice.client_id
      ? db
          .from("clients")
          .select("reminders_paused, needs_review")
          .eq("id", invoice.client_id)
          .maybeSingle()
      : null,
  ]);
  if (claim.error || !claim.data || (client && (client.error || !client.data)))
    return "Couldn’t verify payment and contact details. Try again.";
  return contactHold({
    invoicePaused: Boolean(invoice.reminders_paused),
    clientPaused: Boolean(client?.data?.reminders_paused),
    clientNeedsReview: Boolean(client?.data?.needs_review),
    paymentReported: claim.data.length > 0,
  });
}
