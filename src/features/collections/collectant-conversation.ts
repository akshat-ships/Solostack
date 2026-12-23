import { z } from "zod";

export const historyLabels = {
  reminder: "Prior reminder from us",
  objection: "Contact objection",
  refusal: "Payment refusal",
  claim: "Transfer awaiting verification",
  dispute: "Open dispute",
  promise: "Current payment commitment",
  approval_pending: "Waiting for approval",
  missing_document: "Missing document",
  agency_dependency: "Waiting for agency funding",
  cash_shortfall: "Cash shortfall",
  note: "Historical context only",
};
type Kind = keyof typeof historyLabels;
const datePrefix = /^\[?(\d{4}-\d\d-\d\d)\]?(?:\s|$)/;
const outgoing = /^(?:me|us|seller|operator):/i;
const incoming = /^(?:payer|client|customer):/i;
const base = {
  on: z.string().date(),
  quote: z.string().trim().min(1).max(400).refine(s => !/[\p{Cc}\p{Cf}]|@|https?:\/\/|www\.|\b(?:otp|password|ifsc|utr|account number)\b|\d{10}/iu.test(s)),
};
const amountMinor = z.number().int().positive().max(100_000_000_000);
export const historyEntries = z.array(z.discriminatedUnion("kind", [
  z.object({ ...base, kind: z.literal("promise"), amountMinor, date: z.string().date() }).strict(),
  z.object({ ...base, kind: z.literal("refusal"), amountMinor }).strict(),
  z.object({ ...base, kind: z.enum(["reminder", "objection", "claim", "dispute", "approval_pending",
    "missing_document", "agency_dependency", "cash_shortfall", "note"]) }).strict(),
])).min(1).max(30).refine(entries => entries.every(item => {
  const date = item.quote.match(datePrefix)?.[1];
  if (date && date !== item.on) return false;
  const body = item.quote.replace(datePrefix, "").trim();
  if (item.kind === "note") return true;
  return item.kind === "reminder" ? !incoming.test(body) : !outgoing.test(body);
}), "Check that message dates and speaker labels match the selected meanings.");
export type HistoryEntry = z.infer<typeof historyEntries>[number];
export type HistoryRow = { on: string; quote: string; choice: Kind | "skip" | ""; amount: string; date: string };

// Hints are local and disposable. Unrecognised lines require an explicit decision.
function hints(text: string): Kind[] {
  const found: Kind[] = [];
  if (/\b(?:stop (?:contacting|calling|emailing|messaging)|do not contact|don['’]t contact|no more reminders|unsubscribe)\b/i.test(text)) found.push("objection");
  if (/\b(?:won['’]t pay|will not pay|refuse to pay|not going to pay)\b/i.test(text)) found.push("refusal");
  if (/\b(?:dispute|disputed|work was incomplete|deliverables? (?:were |was )?rejected)\b/i.test(text)) found.push("dispute");
  if (/\b(?:we|i)(?:['’]ve| have)? (?:already )?(?:paid|transferred|sent the payment)\b|\bpayment (?:has been |was )?(?:sent|transferred)\b/i.test(text)) found.push("claim");
  if (/\b(?:waiting for|pending|awaiting) (?:finance |internal )?approval\b/i.test(text)) found.push("approval_pending");
  if (/\b(?:missing (?:invoice|document)|resend the invoice)\b/i.test(text)) found.push("missing_document");
  if (/\b(?:brand|client) (?:hasn['’]t|has not) paid us\b/i.test(text)) found.push("agency_dependency");
  if (/\b(?:cash flow|cash shortfall)\b/i.test(text)) found.push("cash_shortfall");
  if (!found.length && /\b(?:will|shall|['’]ll) pay\b/i.test(text) && !/\b(?:if|might|maybe|once|unless|when)\b/i.test(text)) found.push("promise");
  return found;
}

export function suggestHistory(text: string): HistoryRow[] {
  const rows: HistoryRow[] = [];
  for (const line of text.split(/\r\n?|\n/).map(s => s.trim()).filter(Boolean)) {
    const on = line.match(datePrefix)?.[1] ?? "";
    const speaker = line.replace(datePrefix, "").trim();
    const kinds = outgoing.test(speaker)
      ? (/\b(?:reminder|following up|follow up|payment update)\b/i.test(speaker) ? ["reminder" as const] : [])
      : incoming.test(speaker) ? hints(speaker) : [];
    for (const choice of kinds.length ? kinds : ["" as const]) rows.push({ on, quote: line, choice, amount: "", date: "" });
  }
  if (!rows.length || rows.length > 30 || rows.some(r => r.quote.length > 400))
    throw new Error("Use 1–30 items with up to 400 characters each. Split longer messages into excerpts.");
  return rows;
}
