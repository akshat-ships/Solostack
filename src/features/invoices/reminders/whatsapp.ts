import "server-only";
import { checkReminderContact } from "./contact-server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { asOrgClient } from "@/lib/supabase/org-client";
import { getServerSupabase } from "@/lib/supabase/server";
import { ensureInvoicePublicToken } from "@/features/share/server";
import { daysFromDue, whatsappLink, whatsappReminderText } from "@/features/invoices/reminders/engine";
import { settlementFromSummary } from "@/features/invoices/settlement";
import { istDateOf } from "@/features/compliance/msme/claim";
import { formatCurrencyAmount } from "@/lib/format";
import { getInvoiceShareUrl } from "@/features/documents/urls";

export async function whatsappReminderUrl(invoiceId: string): Promise<string | null> {
  const db = asOrgClient(await getServerSupabase());
  const { data } = await db
    .from("invoices")
    .select(
      "id, user_id, client_id, invoice_number, status, currency, due_date, reminders_paused, total_amount, payment_amount, tds_applicable, tds_expected_amount, tds_deducted_amount, credited_amount",
    )
    .eq("id", invoiceId)
    .maybeSingle();
  const inv = data as
    | (Record<string, unknown> & {
        id: string;
        user_id: string;
        client_id: string | null;
        invoice_number: string;
        status: string;
        currency: string;
        due_date: string | null;
        reminders_paused: boolean | null;
      })
    | null;
  if (!inv || !inv.due_date || !["sent", "viewed", "overdue", "partially_paid"].includes(inv.status))
    return null;
  const payable = settlementFromSummary(inv as never).payableNow;
  if (payable <= 0) return null;
  if (await checkReminderContact(inv)) return null;
  const token = await ensureInvoicePublicToken(inv.id);
  if (!token) return null;
  const admin = getAdminSupabase();
  const [{ data: client }, { data: seller }] = await Promise.all([
    inv.client_id
      ? db.from("clients").select("full_name, phone").eq("id", inv.client_id).maybeSingle()
      : Promise.resolve({ data: null }),
    admin.from("user_profiles").select("business_name, full_name").eq("id", inv.user_id).maybeSingle(),
  ]);
  const c = client as { full_name?: string | null; phone?: string | null } | null;
  const s = seller as { business_name?: string | null; full_name?: string | null } | null;
  const today = istDateOf();
  return whatsappLink(
    c?.phone ?? null,
    whatsappReminderText({
      clientName: c?.full_name ?? "there",
      senderName: s?.business_name || s?.full_name || "",
      invoiceNumber: inv.invoice_number,
      amountFormatted: formatCurrencyAmount(payable, inv.currency),
      dueDate: inv.due_date,
      daysFromDue: daysFromDue(inv.due_date, today),
      payUrl: getInvoiceShareUrl(token),
    }),
  );
}
