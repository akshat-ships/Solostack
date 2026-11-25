import "server-only";

import { getAdminSupabase } from "@/lib/supabase/admin";
import { getInvoiceShareUrl } from "@/features/documents/urls";
import { formatCurrencyAmount } from "@/lib/format";
import { istDateOf } from "@/features/compliance/msme/claim";
import type { InvoiceRecord } from "@/features/invoices/server";
import { DEFAULT_REMINDER_OFFSETS, daysFromDue, nextScheduledReminderDate, whatsappLink, whatsappReminderText } from "./engine";
import type { ReminderHistoryItem } from "./components/invoice-reminders-card";

/**
 * Everything the invoice page's reminder card needs (Track 2.2). Call only
 * after the invoice has been read through RLS.
 */
export async function getReminderView(args: {
  invoice: InvoiceRecord;
  client: { id: string; email: string | null; phone: string | null; remindersPaused: boolean; name: string } | null;
  payableNow: number;
  paymentReported: boolean;
}) {
  const { invoice, client } = args;
  const admin = getAdminSupabase();
  const today = istDateOf();
  const [{ data: seller }, { data: logs }, { data: wa }] = await Promise.all([
    admin
      .from("user_profiles")
      .select("business_name, full_name, invoice_send_reminders, reminder_offsets")
      .eq("id", invoice.userId)
      .maybeSingle(),
    admin
      .from("delivery_logs")
      .select("created_at, status, metadata")
      .eq("entity_id", invoice.id)
      .eq("kind", "invoice_reminder")
      .order("created_at", { ascending: false })
      .limit(10),
    admin
      .from("activity_events")
      .select("created_at")
      .eq("entity_id", invoice.id)
      .eq("kind", "invoice_reminder_whatsapp")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);
  const s = seller as { business_name?: string | null; full_name?: string | null; invoice_send_reminders?: boolean | null; reminder_offsets?: number[] | null } | null;
  const offsets = Array.isArray(s?.reminder_offsets) ? s!.reminder_offsets! : [...DEFAULT_REMINDER_OFFSETS];

  const history: ReminderHistoryItem[] = [
    ...((logs as Array<{ created_at: string; status: string; metadata: { manual?: boolean; tone?: string } | null }> | null) ?? []).map((l) => ({
      at: l.created_at,
      channel: "email" as const,
      label: `Email ${l.metadata?.manual ? "sent by you" : "sent automatically"}${l.status === "failed" || l.status === "bounced" ? ` (${l.status})` : ""}`,
    })),
    ...((wa as Array<{ created_at: string }> | null) ?? []).map((w) => ({ at: w.created_at, channel: "whatsapp" as const, label: "" })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const open = ["sent", "viewed", "overdue", "partially_paid"].includes(invoice.status);
  const nextReminder =
    open && invoice.dueDate && args.payableNow > 0
      ? nextScheduledReminderDate({
          offsets,
          dueDate: invoice.dueDate,
          today,
          lastOffset: invoice.reminderLastOffset,
        })
      : null;

  const whatsappHref =
    open && invoice.publicToken && args.payableNow > 0 && invoice.dueDate
      ? whatsappLink(
          client?.phone ?? null,
          whatsappReminderText({
            clientName: client?.name ?? "there",
            senderName: s?.business_name || s?.full_name || "",
            invoiceNumber: invoice.invoiceNumber,
            amountFormatted: formatCurrencyAmount(args.payableNow, invoice.currency),
            dueDate: invoice.dueDate,
            daysFromDue: daysFromDue(invoice.dueDate, today),
            payUrl: getInvoiceShareUrl(invoice.publicToken),
          }),
        )
      : null;

  return {
    open,
    sellerOff: s?.invoice_send_reminders === false,
    clientPaused: client?.remindersPaused ?? false,
    nextReminder: nextReminder
      ? new Date(`${nextReminder}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })
      : null,
    history,
    whatsappHref,
  };
}
