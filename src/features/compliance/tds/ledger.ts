/**
 * TDS ledger maths + CSV (Track 1.2). Pure — tested in ledger.test.ts.
 */

import { financialYearOf } from "@/features/compliance/rules";

export interface TdsLedgerInvoice {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  clientId: string | null;
  clientName: string;
  clientPan: string | null;
  total: number;
  taxableValue: number;
  section: string | null;
  ratePct: number | null;
  expected: number;
  deducted: number;
  certificateStatus: "not_applicable" | "pending" | "received";
  certificateRef: string | null;
  status: string;
}

export interface TdsClientSummary {
  clientId: string | null;
  clientName: string;
  clientPan: string | null;
  invoiceCount: number;
  billed: number;
  expected: number;
  deducted: number;
  certificatesPending: number;
}

export interface TdsLedgerSummary {
  financialYear: string;
  expected: number;
  deducted: number;
  /** Deducted TDS whose Form 16A hasn't arrived — credit you can't yet prove. */
  deductedAwaitingCertificate: number;
  certificatesPending: number;
  clients: TdsClientSummary[];
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function summarizeTdsLedger(financialYear: string, rows: TdsLedgerInvoice[]): TdsLedgerSummary {
  const byClient = new Map<string, TdsClientSummary>();
  let expected = 0;
  let deducted = 0;
  let awaiting = 0;
  let pending = 0;
  for (const r of rows) {
    const key = r.clientId ?? `name:${r.clientName}`;
    const c =
      byClient.get(key) ??
      {
        clientId: r.clientId,
        clientName: r.clientName,
        clientPan: r.clientPan,
        invoiceCount: 0,
        billed: 0,
        expected: 0,
        deducted: 0,
        certificatesPending: 0,
      };
    const isPending = r.deducted > 0 && r.certificateStatus !== "received";
    c.invoiceCount += 1;
    c.billed = r2(c.billed + r.total);
    c.expected = r2(c.expected + r.expected);
    c.deducted = r2(c.deducted + r.deducted);
    if (isPending) c.certificatesPending += 1;
    byClient.set(key, c);
    expected += r.expected;
    deducted += r.deducted;
    if (isPending) {
      awaiting += r.deducted;
      pending += 1;
    }
  }
  return {
    financialYear,
    expected: r2(expected),
    deducted: r2(deducted),
    deductedAwaitingCertificate: r2(awaiting),
    certificatesPending: pending,
    clients: [...byClient.values()].sort((a, b) => b.deducted - a.deducted || b.expected - a.expected),
  };
}

/** "2026-27" → bounds. Rejects anything else. */
export function parseFinancialYear(fy: string | null | undefined, today: string): { fy: string; start: string; end: string } {
  const m = /^(\d{4})-(\d{2})$/.exec(fy ?? "");
  const start = m && (Number(m[1]) + 1) % 100 === Number(m[2]) ? Number(m[1]) : Number(financialYearOf(today).slice(0, 4));
  return {
    fy: `${start}-${String((start + 1) % 100).padStart(2, "0")}`,
    start: `${start}-04-01`,
    end: `${start + 1}-03-31`,
  };
}

function csvCell(v: string | number | null): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  // Neutralise spreadsheet formula injection.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function buildTdsLedgerCsv(rows: TdsLedgerInvoice[]): string {
  const header = [
    "Invoice",
    "Issue date",
    "Client",
    "Client PAN",
    "Taxable value",
    "Invoice total",
    "Section",
    "Rate %",
    "TDS expected (est.)",
    "TDS deducted",
    "Form 16A",
    "Certificate no.",
    "Invoice status",
  ];
  const lines = rows.map((r) =>
    [
      r.invoiceNumber,
      r.issueDate,
      r.clientName,
      r.clientPan,
      r.taxableValue.toFixed(2),
      r.total.toFixed(2),
      r.section,
      r.ratePct,
      r.expected.toFixed(2),
      r.deducted.toFixed(2),
      r.certificateStatus === "received" ? "Received" : r.deducted > 0 ? "Pending" : "Not due",
      r.certificateRef,
      r.status,
    ]
      .map(csvCell)
      .join(","),
  );
  // BOM so Excel opens ₹ / Hindi names correctly.
  return "﻿" + [header.join(","), ...lines].join("\r\n") + "\r\n";
}
