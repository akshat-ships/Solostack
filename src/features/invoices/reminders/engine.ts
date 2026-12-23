/**
 * Payment reminder schedule (Track 2.2). Pure — tested in engine.test.ts.
 *
 * A schedule is a list of day offsets from the due date: -3 = three days
 * before, 0 = on the day, 7 = a week late. Each invoice remembers the last
 * offset it was reminded at, so:
 *   - a step is sent once;
 *   - if the daily run is missed, the next run still sends the step (within
 *     a 2-day grace), instead of silently skipping it;
 *   - after a long gap only the latest due step goes out, not a burst.
 */

export const DEFAULT_REMINDER_OFFSETS = [-3, -1, 1, 7, 14] as const;
export const MAX_OFFSETS = 8;
export const OFFSET_RANGE = { min: -15, max: 90 } as const;
const GRACE_DAYS = 2;

export type ReminderTone = "upcoming" | "due_today" | "friendly" | "firm" | "final";

export function daysFromDue(dueDate: string, today: string): number {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dueDate}T00:00:00Z`)) / 86_400_000);
}

export function normalizeOffsets(offsets: ReadonlyArray<number>): number[] {
  return [...new Set(offsets.map((n) => Math.trunc(n)))]
    .filter((n) => n >= OFFSET_RANGE.min && n <= OFFSET_RANGE.max)
    .sort((a, b) => a - b)
    .slice(0, MAX_OFFSETS);
}

/** The step to send today, or null. */
export function nextReminderOffset(args: {
  offsets: ReadonlyArray<number>;
  dueDate: string;
  today: string;
  lastOffset: number | null;
}): number | null {
  const d = daysFromDue(args.dueDate, args.today);
  const eligible = normalizeOffsets(args.offsets).filter(
    (o) => o <= d && o >= d - GRACE_DAYS && (args.lastOffset === null || o > args.lastOffset),
  );
  return eligible.length ? eligible[eligible.length - 1] : null;
}

/** How the message reads at this step. Gets firmer as the invoice ages. */
export function toneFor(offset: number, offsets: ReadonlyArray<number>): ReminderTone {
  if (offset < 0) return "upcoming";
  if (offset === 0) return "due_today";
  const after = normalizeOffsets(offsets).filter((o) => o > 0);
  if (after.length > 1 && offset === after[after.length - 1]) return "final";
  return offset >= 7 ? "firm" : "friendly";
}

/** Short WhatsApp/SMS text for a one-tap send from the freelancer's phone. */
export function whatsappReminderText(args: {
  clientName: string;
  senderName: string;
  invoiceNumber: string;
  amountFormatted: string;
  dueDate: string;
  daysFromDue: number;
  payUrl: string;
}): string {
  const d = args.daysFromDue;
  const when =
    d < 0 ? `due on ${args.dueDate}` : d === 0 ? "due today" : `${d} day${d === 1 ? "" : "s"} overdue (was due ${args.dueDate})`;
  const ask = d > 7 ? "Could you please clear it this week?" : d > 0 ? "Could you please take a look when you get a moment?" : "Just a friendly heads-up.";
  return [
    `Hi ${args.clientName},`,
    `Invoice ${args.invoiceNumber} for ${args.amountFormatted} is ${when}. ${ask}`,
    `You can view and pay it here: ${args.payUrl}`,
    `Thanks,\n${args.senderName}`,
  ].join("\n\n");
}

/** wa.me link; phone is reduced to digits and defaults to India (+91) for 10-digit numbers. */
export function whatsappLink(phone: string | null, text: string): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  const intl = digits.length === 10 ? `91${digits}` : digits.replace(/^0+/, "");
  const base = intl.length >= 11 ? `https://wa.me/${intl}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}

export type SkipReason =
  | "paused_invoice"
  | "paused_client"
  | "off_for_seller"
  | "payment_reported"
  | "nothing_due"
  | "no_client_email"
  | "no_link"
  | "not_today";

/** Why an invoice won't get a reminder right now (null = it can). Pure. */
export function reminderBlocker(args: {
  invoice: { reminders_paused: boolean | null; public_token: string | null; client_id: string | null };
  client: { email: string | null; reminders_paused: boolean | null; needs_review?: boolean | null } | null;
  seller: { invoice_send_reminders: boolean | null } | null;
  paymentReported: boolean;
  payableNow: number;
}): SkipReason | null {
  if (args.invoice.reminders_paused) return "paused_invoice";
  if (args.client?.reminders_paused || args.client?.needs_review) return "paused_client";
  if (!args.seller || args.seller.invoice_send_reminders === false) return "off_for_seller";
  if (args.paymentReported) return "payment_reported";
  if (args.payableNow <= 0) return "nothing_due";
  if (!args.invoice.public_token) return "no_link";
  if (!args.client?.email) return "no_client_email";
  return null;
}


/** Date (YYYY-MM-DD) of the next scheduled reminder, or null. Pure. */
export function nextScheduledReminderDate(args: {
  offsets: ReadonlyArray<number>;
  dueDate: string;
  today: string;
  lastOffset: number | null;
}): string | null {
  const d = daysFromDue(args.dueDate, args.today);
  const next = normalizeOffsets(args.offsets).find(
    (o) => (args.lastOffset === null || o > args.lastOffset) && o >= d - GRACE_DAYS,
  );
  if (next === undefined) return null;
  const at = new Date(`${args.dueDate}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + next);
  const iso = at.toISOString().slice(0, 10);
  return iso < args.today ? args.today : iso;
}
