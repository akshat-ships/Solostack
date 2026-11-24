/**
 * GST document rules: invoice / credit-note serial numbers and the credit
 * note reporting deadline (CGST Act s. 31, s. 34; CGST Rules 46, 53).
 */

import { assertIsoDate, financialYearBounds, type IsoDate } from "./dates";
import type { SourceKey } from "./sources";

export const GST_DOCUMENT_RULES = {
  /** Rule 46(b): a consecutive serial, max 16 characters, unique per financial year. */
  serialMaxLength: 16,
  /** Letters, digits, hyphen "-" and slash "/" only. */
  serialPattern: /^[A-Za-z0-9/-]+$/,
  /** Mandatory e-invoicing applies above this aggregate turnover. */
  eInvoiceTurnoverThresholdInr: 5_00_00_000,
  sources: ["rule46"] as SourceKey[],
} as const;

export interface SerialCheck {
  ok: boolean;
  problems: string[];
}

export function checkDocumentSerial(serial: string): SerialCheck {
  const problems: string[] = [];
  const s = serial.trim();
  if (s.length === 0) problems.push("The number is empty.");
  if (s.length > GST_DOCUMENT_RULES.serialMaxLength) {
    problems.push(`GST allows at most ${GST_DOCUMENT_RULES.serialMaxLength} characters; this has ${s.length}.`);
  }
  if (s.length > 0 && !GST_DOCUMENT_RULES.serialPattern.test(s)) {
    problems.push("Use only letters, digits, hyphen (-) or slash (/).");
  }
  return { ok: problems.length === 0, problems };
}

export interface CreditNoteDeadline {
  /** Last day to report the credit note in GST returns (guide). */
  reportBy: IsoDate;
  /** The annual return date can make it earlier; we cannot know it. */
  orEarlierIfAnnualReturnFiled: true;
  disputed: true;
  sources: SourceKey[];
}

/**
 * Reporting deadline for a credit note against an invoice dated
 * `invoiceDate`: 30 November after the end of that invoice's financial year,
 * or the date the annual return is filed if earlier. One source still says
 * September (the pre-2022 rule), so this is a guide.
 */
export function creditNoteDeadline(invoiceDate: IsoDate): CreditNoteDeadline {
  assertIsoDate(invoiceDate);
  const { end } = financialYearBounds(invoiceDate);
  const nextYear = Number(end.slice(0, 4));
  return {
    reportBy: `${nextYear}-11-30`,
    orEarlierIfAnnualReturnFiled: true,
    disputed: true,
    sources: ["creditNote", "creditNoteDispute"],
  };
}
