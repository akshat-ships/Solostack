/**
 * Draft demand notice for an overdue invoice under the MSMED Act (Track 1.3).
 * Pure. Stackivo drafts it; the user reviews, edits and sends it themselves.
 *
 * The draft cites ss. 15, 16 and 18 of the MSMED Act, 2006, states the amounts
 * and gives a date to pay by. It is a starting point, not legal advice.
 */

import { addDays } from "@/features/compliance/rules";
import type { MsmeClaim } from "./claim";

export interface DemandNoticeInput {
  asOf: string;
  /** Days the client gets to pay before escalation. Default 15. */
  payWithinDays?: number;
  currency: string;
  formatMoney: (amount: number) => string;
  seller: {
    name: string;
    legalName?: string | null;
    address?: string | null;
    gstin?: string | null;
    udyamNumber: string;
    email?: string | null;
    phone?: string | null;
  };
  client: { name: string; contactName?: string | null; address?: string | null };
  invoice: {
    number: string;
    issueDate: string;
    total: number;
    received: number;
    balance: number;
    publicUrl?: string | null;
  };
  claim: MsmeClaim;
}

export interface DemandNotice {
  subject: string;
  body: string;
  payBy: string;
}

function fmtDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function buildDemandNotice(input: DemandNoticeInput): DemandNotice {
  const m = input.formatMoney;
  const payBy = addDays(input.asOf, input.payWithinDays ?? 15);
  const sellerName = input.seller.legalName || input.seller.name;
  const rate = input.claim.annualRatePct != null ? `${input.claim.annualRatePct}% a year` : "three times the RBI bank rate";

  const subject = `Notice under the MSMED Act, 2006 — overdue invoice ${input.invoice.number}`;

  const sellerBlock = [
    sellerName,
    input.seller.address,
    `Udyam Registration No.: ${input.seller.udyamNumber}`,
    input.seller.gstin ? `GSTIN: ${input.seller.gstin}` : null,
    [input.seller.email, input.seller.phone].filter(Boolean).join(" · ") || null,
  ]
    .filter(Boolean)
    .join("\n");

  const clientBlock = [input.client.name, input.client.address].filter(Boolean).join("\n");

  const lateLines = input.claim.lines
    .filter((l) => l.kind === "late_payment")
    .map((l) => `  - ${m(l.principal)} paid late on ${fmtDate(l.to)} (${l.daysLate} days): interest ${m(l.interest)}`);

  const body = [
    `Date: ${fmtDate(input.asOf)}`,
    "",
    "From:",
    sellerBlock,
    "",
    "To:",
    clientBlock,
    "",
    `Subject: ${subject}`,
    "",
    `Dear ${input.client.contactName || input.client.name},`,
    "",
    `${sellerName} is a micro/small enterprise registered under the Micro, Small and Medium Enterprises Development Act, 2006 (Udyam Registration No. ${input.seller.udyamNumber}).`,
    "",
    `Invoice ${input.invoice.number} dated ${fmtDate(input.invoice.issueDate)} for ${m(input.invoice.total)} became payable on ${fmtDate(input.claim.dueDate)}, the date by which payment was due under section 15 of the Act. As of today it is ${input.claim.daysOverdue} days overdue.`,
    "",
    "Amounts due:",
    `  - Invoice total: ${m(input.invoice.total)}`,
    input.invoice.received > 0 ? `  - Received so far: ${m(input.invoice.received)}` : null,
    `  - Principal outstanding: ${m(input.invoice.balance)}`,
    ...lateLines,
    `  - Interest under section 16, compounded monthly at ${rate} (three times the RBI bank rate), up to ${fmtDate(input.asOf)}: ${m(input.claim.interest)}`,
    `  - Total now due: ${m(input.claim.totalClaim)}`,
    "",
    "Interest continues to accrue until payment is made in full.",
    "",
    `Please pay the total due by ${fmtDate(payBy)}.${input.invoice.publicUrl ? ` You can view the invoice and pay here: ${input.invoice.publicUrl}` : ""}`,
    "",
    `If the amount is not paid by then, we will refer the matter to the Micro and Small Enterprises Facilitation Council under section 18 of the Act, through the MSME Samadhaan portal, without further notice.`,
    "",
    "If you have already made this payment, please share the payment reference and ignore this notice.",
    "",
    "Regards,",
    sellerName,
  ]
    .filter((line) => line !== null)
    .join("\n");

  return { subject, body, payBy };
}
