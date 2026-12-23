import { parseMinor } from "../collections/collectant-workflow";
import { money } from "./model";
import { z } from "zod";

const labels = {
  payer: ["payer", "bill to", "billed to", "agency", "client"],
  name: ["project", "campaign", "reference", "invoice no", "invoice number", "invoice #", "invoice"],
  scope: ["scope", "deliverables", "work"],
  due: ["due date", "payment due date", "payment due", "due on", "due"],
  balance: [
    "balance due",
    "balance outstanding",
    "amount due",
    "amount outstanding",
    "outstanding",
    "unpaid balance",
    "remaining balance",
  ],
  fee: ["cash fee", "fee", "offered fee", "project fee"],
  usage: ["usage", "usage rights", "usage and exclusivity"],
  terms: ["payment terms", "payment trigger", "terms"],
};
type Key = keyof typeof labels;
export const titles = {
  payer: "Payer",
  name: "Project or invoice",
  scope: "Deliverables",
  due: "Due date",
  balance: "Outstanding",
  fee: "Fee",
  usage: "Usage",
  terms: "Terms",
};
export type Suggestion = { key: Key; value: string; display: string; line: number };
const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export function calendarDate(raw: string) {
  const named =
    /^(\d{1,2})[ -](jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[ ,\-]+(\d{4})$/i.exec(
      raw,
    );
  const date = named
    ? [
        named[3],
        String(months.indexOf(named[2].slice(0, 3).toLowerCase()) + 1).padStart(2, "0"),
        named[1].padStart(2, "0"),
      ].join("-")
    : raw;
  return z.string().date().safeParse(date).success ? date : null;
}
export function amountInRupees(raw: string) {
  const digits = "(?:\\d+|\\d{1,3}(?:,\\d{3})+|\\d{1,2}(?:,\\d{2})+,\\d{3})(?:\\.\\d{1,2})?";
  const match = new RegExp(
    "^(?:(?:₹|INR|Rs\\.?)\\s*(" + digits + ")|(" + digits + ")\\s*INR)$",
    "i",
  ).exec(raw);
  if (!match) return null;
  try {
    return parseMinor((match[1] ?? match[2]).replaceAll(",", ""));
  } catch {
    return null;
  }
}

// Accept a standalone, explicit acknowledgement. A quoted fee, future promise,
// conditional statement, mixed-currency thread or deduction is ambiguous.
function acknowledgement(text: string) {
  const match =
    /^(?:we|i) (?:still )?owe you ((?:₹|inr|rs\.?) *[0-9,]+(?:\.\d{1,2})?) for ([\p{L}0-9 \-]{2,120})[.!]?$/iu.exec(
      text.trim(),
    );
  if (
    !match ||
    /\b(if|after|but|once|before|unless|when|minus|less|tax|tds|gst|pending|subject|provided|including|until|plus|inr|rs|on|by|upon|except|or|paid|balance|deducted|due)\b/iu.test(
      match[2],
    )
  )
    return null;
  return { amount: match[1], scope: match[2].trim() };
}

// Parse explicitly labelled lines. Do not infer a debtor from an email sender,
// interpret relative deadlines or turn totals, taxes or receipts into cash due.
export function inspectIntake(text: string, unpaid: boolean) {
  const suggestions: Suggestion[] = [];
  const warnings: string[] = [];
  const seen = new Map<Key, Map<string, Suggestion>>();
  if (!text.trim()) return { suggestions, warnings };
  if (text.length > 4000 || /[\p{Cf}\uFFFD]/u.test(text))
    return { suggestions, warnings: ["Use a plain text excerpt of up to 4,000 characters."] };
  const eligible: Key[] = unpaid
    ? ["payer", "name", "balance", "scope", "due"]
    : ["payer", "name", "fee", "scope", "usage", "terms"];
  const invalid = new Set<Key>();
  const chat = unpaid ? acknowledgement(text) : null;
  const lines = chat ? ["Amount due: " + chat.amount, "Work: " + chat.scope] : text.split(/\r?\n/);
  for (const [index, line] of lines.entries()) {
    const match = /^([a-z .#]{1,40}?)\s*(?::|\t|\s[-–—]\s)\s*(.*?)\s*$/i.exec(line.trim());
    if (!match) continue;
    const label = match[1].toLowerCase().replace(/\.$/, "").replace(/\s+/g, " ");
    const key = eligible.find((k) => labels[k].includes(label));
    if (!key) continue;
    const raw = match[2];
    if (
      !raw ||
      raw.length > 160 ||
      /[\p{Cc}@]|https?:|www\.|\b(?:ifsc|utr|otp|password|account number)\b|(?:\d[ .+-]*){10,}/iu.test(
        raw,
      )
    ) {
      invalid.add(key);
      continue;
    }
    let value = raw,
      display = raw;
    if (key === "due") {
      const parsed = calendarDate(raw);
      if (!parsed) {
        invalid.add(key);
        continue;
      }
      value = parsed;
    }
    if (key === "balance" || key === "fee") {
      const amount = amountInRupees(raw);
      if (!amount) {
        invalid.add(key);
        continue;
      }
      value = String(amount / 100);
      display = money(amount);
    }
    const candidates = seen.get(key) ?? new Map<string, Suggestion>();
    if (!candidates.has(value))
      candidates.set(value, { key, value, display, line: chat ? 1 : index + 1 });
    seen.set(key, candidates);
  }
  for (const k of eligible) {
    const values = Array.from(seen.get(k)?.values() ?? []);
    if (invalid.has(k) || values.length > 1) warnings.push(titles[k] + " needs a manual check.");
    else if (values.length === 1) suggestions.push(values[0]);
  }
  if (!suggestions.length && !warnings.length)
    warnings.push("No labelled fields found. Enter the details below.");
  return { suggestions, warnings };
}
