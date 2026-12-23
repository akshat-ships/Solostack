import "server-only";

/**
 * The daily reminder run (Track 2.2). Called by both reminder cron routes;
 * the per-step idempotency key makes a double run harmless.
 *
 * For every open invoice due within the next 15 days or already past due:
 *   1. flip sent/viewed → overdue once it's past due (and tell the freelancer);
 *   2. work out today's reminder step from the seller's schedule;
 *   3. send it, unless reminders are off for the seller, the client or the
 *      invoice, the client has reported a payment, or nothing is owed in cash.
 */

import { getAdminSupabase } from "@/lib/supabase/admin";
import { log } from "@/lib/logger";
import { dispatchDelivery } from "@/features/email/send";
import { getEmailSender } from "@/features/email/senders";
import { renderInvoiceReminderEmail } from "@/features/email/templates";
import { getInvoiceShareUrl } from "@/features/documents/urls";
import { formatCurrencyAmount } from "@/lib/format";
import { settlementFromSummary } from "@/features/invoices/settlement";
import { checkReminderContact } from "./contact-server";
import { invoicesWithPendingClaims } from "@/features/invoices/payment-claims/paused";
import { msmeReminderLine } from "@/features/compliance/msme/server";
import { istDateOf } from "@/features/compliance/msme/claim";
import { DEFAULT_REMINDER_OFFSETS, daysFromDue, nextReminderOffset, reminderBlocker, toneFor, type SkipReason } from "./engine";

export const REMINDER_INVOICE_COLUMNS =
  "id, user_id, organization_id, client_id, invoice_number, currency, total_amount, due_date, public_token, status, payment_amount, tds_applicable, tds_expected_amount, tds_deducted_amount, credited_amount, msme_applicable, msme_udyam_number, msme_due_date, reminders_paused, reminder_last_offset, reminder_count";

export interface ReminderInvoice {
  id: string;
  user_id: string;
  organization_id: string | null;
  client_id: string | null;
  invoice_number: string;
  currency: string;
  total_amount: number;
  due_date: string | null;
  public_token: string | null;
  status: string;
  payment_amount: number | null;
  tds_applicable: boolean | null;
  tds_expected_amount: number | null;
  tds_deducted_amount: number | null;
  credited_amount: number | null;
  msme_applicable: boolean | null;
  msme_udyam_number: string | null;
  msme_due_date: string | null;
  reminders_paused: boolean | null;
  reminder_last_offset: number | null;
  reminder_count: number | null;
}

interface Seller {
  id: string;
  business_name: string | null;
  legal_name: string | null;
  full_name: string | null;
  email: string | null;
  invoice_send_reminders: boolean | null;
  reminder_offsets: number[] | null;
  msme_interest_in_reminders: boolean | null;
}
interface Client {
  needs_review: boolean | null;
  id: string;
  email: string | null;
  full_name: string | null;
  reminders_paused: boolean | null;
}

const SELLER_COLS = "id, business_name, legal_name, full_name, email, invoice_send_reminders, reminder_offsets, msme_interest_in_reminders";
const CLIENT_COLS = "id, email, full_name, reminders_paused, needs_review";

async function sendOne(args: {
  invoice: ReminderInvoice;
  seller: Seller | null;
  client: Client;
  offset: number;
  offsets: number[];
  today: string;
  idempotencyKey: string;
  manual: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  const { invoice: inv, seller: p, client: c } = args;
  const due = settlementFromSummary(inv);
  const senderName = p?.business_name ?? p?.legal_name ?? p?.full_name ?? "Stackivo";
  const daysOverdue = inv.due_date ? daysFromDue(inv.due_date, args.today) : 0;
  const tone = toneFor(args.offset, args.offsets);
  const msmeLine =
    daysOverdue > 0 && p?.msme_interest_in_reminders && inv.msme_applicable
      ? await msmeReminderLine({
          invoiceId: inv.id,
          msmeDueDate: inv.msme_due_date,
          udyamNumber: inv.msme_udyam_number,
          balance: due.balance,
          currency: inv.currency,
        }).catch(() => null)
      : null;
  const received = due.cashReceived + due.tdsRecorded;

  const rendered = renderInvoiceReminderEmail({
    invoiceNumber: inv.invoice_number,
    amountFormatted: formatCurrencyAmount(due.payableNow, inv.currency),
    dueDate: inv.due_date ?? args.today,
    clientName: c.full_name ?? "there",
    senderName,
    senderEmail: getEmailSender("billing").email,
    message: null,
    publicUrl: getInvoiceShareUrl(inv.public_token!),
    daysOverdue,
    finalNotice: tone === "final",
    firm: tone === "firm",
    msmeLine,
    receivedFormatted: received > 0 ? formatCurrencyAmount(received, inv.currency) : null,
  });

  const dispatch = await dispatchDelivery({
    userId: inv.user_id,
    kind: "invoice_reminder",
    entityType: "invoice",
    senderType: "billing",
    entityId: inv.id,
    to: { email: c.email!, name: c.full_name ?? undefined },
    replyTo: p?.email ? { email: p.email, name: senderName } : undefined,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    metadata: { invoiceId: inv.id, daysOverdue, offset: args.offset, tone, manual: args.manual },
    tags: ["invoice_reminder", "billing"],
    idempotencyKey: args.idempotencyKey,
  });
  if (!dispatch.ok) return { ok: false, error: dispatch.error };

  const admin = getAdminSupabase();
  await admin
    .from("invoices")
    .update({
      ...(args.manual ? {} : { reminder_last_offset: args.offset }),
      reminder_last_sent_at: new Date().toISOString(),
      reminder_count: (inv.reminder_count ?? 0) + 1,
    } as never)
    .eq("id", inv.id);
  return { ok: true };
}

export async function runInvoiceReminders(): Promise<{
  scanned: number;
  flipped: number;
  sent: number;
  failed: number;
  skipped: Partial<Record<SkipReason, number>>;
}> {
  const admin = getAdminSupabase();
  const today = istDateOf();
  const horizon = new Date(`${today}T00:00:00Z`);
  horizon.setUTCDate(horizon.getUTCDate() + 15);

  const { data, error } = await admin
    .from("invoices")
    .select(REMINDER_INVOICE_COLUMNS)
    .in("status", ["sent", "viewed", "overdue", "partially_paid"])
    .not("due_date", "is", null)
    .lte("due_date", horizon.toISOString().slice(0, 10))
    .limit(5000);
  if (error) throw new Error(error.message);
  const invoices = (data as ReminderInvoice[] | null) ?? [];

  const sellerIds = [...new Set(invoices.map((i) => i.user_id))];
  const clientIds = [...new Set(invoices.map((i) => i.client_id).filter((v): v is string => Boolean(v)))];
  const sellers = new Map<string, Seller>();
  const clients = new Map<string, Client>();
  for (let i = 0; i < sellerIds.length; i += 500) {
    const { data: rows } = await admin.from("user_profiles").select(SELLER_COLS).in("id", sellerIds.slice(i, i + 500));
    for (const r of (rows as Seller[] | null) ?? []) sellers.set(r.id, r);
  }
  for (let i = 0; i < clientIds.length; i += 500) {
    const { data: rows } = await admin.from("clients").select(CLIENT_COLS).in("id", clientIds.slice(i, i + 500));
    for (const r of (rows as Client[] | null) ?? []) clients.set(r.id, r);
  }
  const claimed = await invoicesWithPendingClaims(invoices.map((i) => i.id));

  let flipped = 0;
  let sent = 0;
  let failed = 0;
  const skipped: Partial<Record<SkipReason, number>> = {};
  const skip = (r: SkipReason) => (skipped[r] = (skipped[r] ?? 0) + 1);

  for (const inv of invoices) {
    const due = settlementFromSummary(inv);
    if (due.balance <= 0) {
      skip("nothing_due");
      continue;
    }
    const past = daysFromDue(inv.due_date!, today) > 0;

    // 1. Status flip (independent of reminders).
    if (past && (inv.status === "sent" || inv.status === "viewed")) {
      const { error: upErr } = await admin.from("invoices").update({ status: "overdue" } as never).eq("id", inv.id).in("status", ["sent", "viewed"]);
      if (!upErr) {
        flipped += 1;
        await admin.from("notifications").insert({
          user_id: inv.user_id,
          ...(inv.organization_id ? { organization_id: inv.organization_id } : {}),
          type: "invoice_overdue",
          title: `Invoice ${inv.invoice_number} is overdue`,
          message: `Due ${inv.due_date} · ${formatCurrencyAmount(due.balance, inv.currency)} outstanding`,
          entity_type: "invoice",
          entity_id: inv.id,
        } as never);
        await admin.from("activity_events").insert({
          user_id: inv.user_id,
          kind: "invoice_overdue",
          entity_type: "invoice",
          entity_id: inv.id,
          title: `Invoice ${inv.invoice_number} marked overdue`,
          metadata: { due_date: inv.due_date, balance: due.balance, currency: inv.currency },
        } as never);
      }
    }

    // 2. Reminder.
    const seller = sellers.get(inv.user_id) ?? null;
    const client = inv.client_id ? (clients.get(inv.client_id) ?? null) : null;
    const blocker = reminderBlocker({
      invoice: inv,
      client,
      seller,
      paymentReported: claimed.has(inv.id),
      payableNow: due.payableNow,
    });
    if (blocker) {
      skip(blocker);
      continue;
    }
    const offsets = Array.isArray(seller?.reminder_offsets) ? seller.reminder_offsets : [...DEFAULT_REMINDER_OFFSETS];
    const offset = nextReminderOffset({ offsets, dueDate: inv.due_date!, today, lastOffset: inv.reminder_last_offset });
    if (offset === null) {
      skip("not_today");
      continue;
    }
    const res = await sendOne({
      invoice: inv,
      seller,
      client: client!,
      offset,
      offsets,
      today,
      idempotencyKey: `invoice-reminder:${inv.id}:o${offset}`,
      manual: false,
    });
    if (res.ok) sent += 1;
    else {
      failed += 1;
      log.warn("cron.invoice_reminders.send_failed", { invoiceId: inv.id, error: res.error });
    }
  }

  return { scanned: invoices.length, flipped, sent, failed, skipped };
}

/**
 * "Send a reminder now" from the invoice page. The caller must already have
 * checked the user may act on this invoice. At most one manual reminder per
 * invoice per day.
 */
export async function sendReminderNow(invoiceId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const admin = getAdminSupabase();
  const today = istDateOf();
  const { data } = await admin.from("invoices").select(REMINDER_INVOICE_COLUMNS).eq("id", invoiceId).maybeSingle();
  const inv = data as ReminderInvoice | null;
  if (!inv || !inv.due_date) return { ok: false, error: "Invoice not found." };
  if (!["sent", "viewed", "overdue", "partially_paid"].includes(inv.status)) {
    return { ok: false, error: "Only sent, unpaid invoices can be reminded." };
  }
  const [{ data: sellerRow }, { data: clientRow }] = await Promise.all([
    admin.from("user_profiles").select(SELLER_COLS).eq("id", inv.user_id).maybeSingle(),
    inv.client_id ? admin.from("clients").select(CLIENT_COLS).eq("id", inv.client_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const seller = sellerRow as Seller | null;
  const client = clientRow as Client | null;
  const due = settlementFromSummary(inv);
  if (due.payableNow <= 0) return { ok: false, error: "Nothing is due in cash on this invoice." };
  if (!inv.public_token) return { ok: false, error: "This invoice has no share link yet — send it first." };
  if (!client?.email) return { ok: false, error: "This client has no email address." };

  const hold = await checkReminderContact(inv);
  if (hold) return { ok: false, error: hold };
  const idempotencyKey = `invoice-reminder-manual:${inv.id}:${today}`;
  const { data: already, error: lookupError } = await admin
    .from("delivery_logs")
    .select("id")
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();
  if (lookupError) return { ok: false, error: "Couldn’t check previous reminders. Try again." };
  if (already) return { ok: false, error: "You've already sent a reminder for this invoice today." };

  const offsets = Array.isArray(seller?.reminder_offsets) ? seller.reminder_offsets : [...DEFAULT_REMINDER_OFFSETS];
  const d = daysFromDue(inv.due_date, today);
  const res = await sendOne({
    invoice: inv,
    seller,
    client,
    offset: d,
    offsets,
    today,
    idempotencyKey,
    manual: true,
  });
  if (!res.ok) return { ok: false, error: "Couldn't send the reminder. Try again later." };
  return { ok: true };
}
