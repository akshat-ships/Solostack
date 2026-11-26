/**
 * Pre-send GST compliance check for one invoice (Track 1.6). Pure.
 *
 * Checks what CGST Rule 46 asks a tax invoice to carry, and the common
 * mistakes that make a client's input tax credit fail: wrong GSTIN, wrong
 * tax type for the place of supply, missing SAC, a serial GST won't accept.
 *
 * "error" = the invoice is likely invalid for GST or the client's ITC.
 * "warning" = worth fixing; the user may know better.
 * Nothing here blocks sending — the UI shows it and asks to confirm.
 */

import { isValidGstin } from "@/features/gst/validation";
import { checkDocumentSerial, isValidUdyamNumber } from "@/features/compliance/rules";
import { hasValidGstinChecksum } from "./gstin";

export type IssueSeverity = "error" | "warning";

export interface ComplianceIssue {
  code: string;
  severity: IssueSeverity;
  message: string;
  /** Where to fix it. */
  fix: "invoice" | "client" | "profile";
}

export interface InvoiceCheckInput {
  invoice: {
    number: string;
    issueDate: string;
    dueDate: string | null;
    taxMode: "non_gst" | "cgst_sgst" | "igst";
    classification: "standard" | "b2c" | "b2b";
    hsnSac: string | null;
    sellerStateCode: string | null;
    clientStateCode: string | null;
    isExport: boolean;
    taxTotal: number;
    total: number;
    /** Same number already used on another invoice in this FY. */
    duplicateNumber: boolean;
  };
  seller: {
    gstRegistered: boolean;
    gstin: string | null;
    stateCode: string | null;
    lutNumber: string | null;
    udyamNumber: string | null;
    udyamCategory: string | null;
  };
  client: {
    exists: boolean;
    gstRegistered: boolean;
    gstin: string | null;
    stateCode: string | null;
    isForeign: boolean;
    hasAddress: boolean;
  };
  today: string;
}

export function checkInvoiceCompliance(input: InvoiceCheckInput): ComplianceIssue[] {
  const { invoice: inv, seller, client } = input;
  const issues: ComplianceIssue[] = [];
  const add = (code: string, severity: IssueSeverity, fix: ComplianceIssue["fix"], message: string) =>
    issues.push({ code, severity, fix, message });

  // --- Document number ------------------------------------------------------
  const serial = checkDocumentSerial(inv.number);
  if (!serial.ok) add("serial_format", "error", "invoice", `Invoice number: ${serial.problems.join(" ")}`);
  if (inv.duplicateNumber) {
    add("serial_duplicate", "error", "invoice", `Invoice number ${inv.number} is already used this financial year.`);
  }

  // --- Dates ------------------------------------------------------------------
  if (inv.issueDate > input.today) add("future_date", "warning", "invoice", "The invoice date is in the future.");
  if (inv.dueDate && inv.dueDate < inv.issueDate) add("due_before_issue", "error", "invoice", "The due date is before the invoice date.");

  if (!client.exists) add("no_client", "error", "invoice", "Pick a client — a tax invoice must name the recipient.");

  const charging = inv.taxMode !== "non_gst" && inv.taxTotal > 0;

  // --- Seller ----------------------------------------------------------------
  if (!seller.gstRegistered && charging) {
    add("unregistered_charging_gst", "error", "profile", "You're charging GST but your profile says you're not GST-registered. Only registered suppliers can collect GST.");
  }
  if (seller.gstRegistered) {
    if (!seller.gstin || !isValidGstin(seller.gstin)) {
      add("seller_gstin_missing", "error", "profile", "Add your GSTIN — it must appear on every tax invoice.");
    } else {
      if (!hasValidGstinChecksum(seller.gstin)) {
        add("seller_gstin_checksum", "error", "profile", `Your GSTIN ${seller.gstin} fails the check digit — there's probably a typo.`);
      }
      if (seller.stateCode && seller.gstin.slice(0, 2) !== seller.stateCode) {
        add("seller_state_mismatch", "warning", "profile", `Your GSTIN is registered in state ${seller.gstin.slice(0, 2)} but your profile state is ${seller.stateCode}.`);
      }
    }
  }

  // --- Recipient ---------------------------------------------------------------
  if (client.exists && !client.isForeign && seller.gstRegistered) {
    if (client.gstRegistered) {
      if (!client.gstin || !isValidGstin(client.gstin)) {
        add("client_gstin_missing", "error", "client", "This client is GST-registered but has no valid GSTIN — they can't claim input tax credit.");
      } else {
        if (!hasValidGstinChecksum(client.gstin)) {
          add("client_gstin_checksum", "error", "client", `The client's GSTIN ${client.gstin} fails the check digit — check it with them.`);
        }
        if (client.stateCode && client.gstin.slice(0, 2) !== client.stateCode) {
          add("client_state_mismatch", "warning", "client", `The client's GSTIN is from state ${client.gstin.slice(0, 2)} but their state is set to ${client.stateCode}. Place of supply usually follows the GSTIN.`);
        }
      }
      if (!client.hasAddress) add("client_address", "warning", "client", "Add the client's billing address — Rule 46 needs it for registered recipients.");
    } else if (!client.hasAddress && inv.total - inv.taxTotal >= 50_000) {
      // Address is optional on unregistered clients, except here: Rule 46
      // proviso — taxable value of ₹50,000 or more to an unregistered recipient.
      add("client_address_b2c", "warning", "client", "Add the client's address — GST invoices of ₹50,000 or more to an unregistered client must show it (Rule 46).");
    }
    if (!inv.clientStateCode) add("no_place_of_supply", "error", "client", "Set the client's state — it decides the place of supply and CGST/SGST vs IGST.");
  }

  // --- Tax type vs place of supply -------------------------------------------------
  if (charging && !inv.isExport && inv.sellerStateCode && inv.clientStateCode) {
    const intra = inv.sellerStateCode === inv.clientStateCode;
    if (intra && inv.taxMode === "igst") {
      add("wrong_tax_intra", "error", "invoice", "Same-state supply should charge CGST + SGST, not IGST. The client won't get credit for the wrong tax.");
    }
    if (!intra && inv.taxMode === "cgst_sgst") {
      add("wrong_tax_inter", "error", "invoice", "Inter-state supply should charge IGST, not CGST + SGST.");
    }
  }

  // --- SAC -------------------------------------------------------------------------
  if (seller.gstRegistered && inv.taxMode !== "non_gst" && !inv.hsnSac) {
    add("sac_missing", inv.classification === "b2b" ? "error" : "warning", "invoice", "Add the SAC code for your service (e.g. 998314 for IT design and development).");
  } else if (inv.hsnSac && !/^\d{4,8}$/.test(inv.hsnSac.trim())) {
    add("sac_format", "warning", "invoice", "The SAC/HSN code should be 4–8 digits.");
  }

  // --- Exports ---------------------------------------------------------------------
  if (inv.isExport && seller.gstRegistered && !charging && !seller.lutNumber) {
    add("export_no_lut", "error", "profile", "Zero-rated export without IGST needs a Letter of Undertaking (LUT). Add your LUT number, or charge IGST and claim a refund.");
  }

  // --- MSME ------------------------------------------------------------------------
  if (seller.udyamNumber && !isValidUdyamNumber(seller.udyamNumber)) {
    add("udyam_format", "warning", "profile", "Your Udyam number doesn't look right (UDYAM-XX-00-0000000).");
  }
  if (seller.udyamNumber && !seller.udyamCategory) {
    add("udyam_category", "warning", "profile", "Add your Udyam category (micro/small) so late-payment protection applies.");
  }

  return issues;
}

export function summarizeIssues(issues: ComplianceIssue[]): { errors: number; warnings: number } {
  return {
    errors: issues.filter((i) => i.severity === "error").length,
    warnings: issues.filter((i) => i.severity === "warning").length,
  };
}
