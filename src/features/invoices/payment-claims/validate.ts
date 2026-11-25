/**
 * Validation for a client's "I've paid" report (Track 2.1). Pure.
 */

import { z } from "zod";

export const CLAIM_METHODS = [
  { value: "upi", label: "UPI" },
  { value: "bank_transfer", label: "Bank transfer (NEFT/IMPS/RTGS)" },
  { value: "cheque", label: "Cheque" },
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "other", label: "Other" },
] as const;

export type ClaimMethod = (typeof CLAIM_METHODS)[number]["value"];

/** Pending reports allowed per invoice — stops a page being spammed. */
export const MAX_PENDING_CLAIMS = 3;

export const claimSchema = z
  .object({
    amount: z.coerce.number().positive("Enter the amount you paid").max(1e10),
    paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick the date you paid"),
    method: z.enum(["upi", "bank_transfer", "cheque", "cash", "card", "other"]),
    reference: z
      .string()
      .trim()
      .max(60)
      .optional()
      .transform((v) => (v ? v.replace(/\s+/g, "") : undefined)),
    payerName: z.string().trim().max(120).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .refine((v) => v.method === "cash" || v.method === "other" || Boolean(v.reference), {
    message: "Add the UTR / transaction reference so it can be found quickly",
    path: ["reference"],
  });

export type ClaimInput = z.output<typeof claimSchema>;

/**
 * Business checks against the invoice. Returns an error message or null.
 * `today` and dates are Indian calendar dates (YYYY-MM-DD).
 */
export function checkClaimAgainstInvoice(
  claim: Pick<ClaimInput, "amount" | "paidOn">,
  invoice: { issueDate: string; balance: number; status: string; pendingClaims: number },
  today: string,
): string | null {
  if (invoice.status === "cancelled") return "This invoice has been cancelled.";
  if (invoice.balance <= 0) return "This invoice is already paid.";
  if (invoice.pendingClaims >= MAX_PENDING_CLAIMS) {
    return "You've already reported payments that are waiting to be confirmed. The sender will check them soon.";
  }
  if (claim.paidOn > today) return "The payment date can't be in the future.";
  // A little slack for paying before the invoice was formally issued (advance).
  const earliest = new Date(`${invoice.issueDate}T00:00:00Z`);
  earliest.setUTCDate(earliest.getUTCDate() - 60);
  if (claim.paidOn < earliest.toISOString().slice(0, 10)) return "That date is long before this invoice was issued.";
  if (claim.amount > invoice.balance * 1.1 + 1) {
    return "That's more than is due on this invoice. Check the amount, or contact the sender.";
  }
  return null;
}
