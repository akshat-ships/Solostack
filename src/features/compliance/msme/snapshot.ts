/**
 * MSME snapshot stored on an invoice at save (Track 1.3). Pure.
 *
 * The MSMED Act's payment protection (ss. 15–16) is for MICRO and SMALL
 * enterprises registered on Udyam. Medium enterprises are not "suppliers"
 * under s. 2(n), so they get no statutory interest. We also skip foreign
 * clients: Indian law can't practically be enforced against them.
 *
 * The legal due date runs from acceptance of the services. We use the issue
 * date as the acceptance date (the closest thing we know), and the invoice's
 * payment term as the agreed term, capped at 45 days.
 */

import { daysBetween, isValidUdyamNumber, msmeTerms, MSME_LIMITS } from "@/features/compliance/rules";

export type UdyamCategory = "micro" | "small" | "medium";

export interface InvoiceMsmeInput {
  seller: { udyamNumber: string | null; udyamCategory: UdyamCategory | null };
  clientIsForeign: boolean;
  hasClient: boolean;
  issueDate: string;
  dueDate: string;
}

export interface InvoiceMsmeColumns {
  msme_applicable: boolean;
  msme_udyam_number: string | null;
  msme_due_date: string | null;
}

export interface InvoiceMsmeResult extends InvoiceMsmeColumns {
  /** The invoice's term was longer than the 45-day legal cap. */
  capped: boolean;
  agreedDays: number;
}

/** Seller is protected under ss. 15–16 at all. */
export function sellerHasMsmeProtection(seller: InvoiceMsmeInput["seller"]): boolean {
  return (
    Boolean(seller.udyamNumber && isValidUdyamNumber(seller.udyamNumber)) &&
    (seller.udyamCategory === "micro" || seller.udyamCategory === "small")
  );
}

export function computeInvoiceMsme(input: InvoiceMsmeInput): InvoiceMsmeResult {
  const agreedDays = Math.max(0, daysBetween(input.issueDate, input.dueDate));
  const none: InvoiceMsmeResult = {
    msme_applicable: false,
    msme_udyam_number: null,
    msme_due_date: null,
    capped: false,
    agreedDays,
  };
  if (!sellerHasMsmeProtection(input.seller)) return none;
  if (!input.hasClient || input.clientIsForeign) return none;

  const terms = msmeTerms({ acceptanceDate: input.issueDate, agreedDays });
  return {
    msme_applicable: true,
    msme_udyam_number: input.seller.udyamNumber!.trim().toUpperCase(),
    msme_due_date: terms.dueDate,
    capped: terms.capped,
    agreedDays,
  };
}

export const MSME_MAX_DAYS = MSME_LIMITS.maxAgreedDays;
