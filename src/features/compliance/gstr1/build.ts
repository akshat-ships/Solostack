/**
 * GSTR-1 data for a return period (Track 1.5). Pure — tested in gstr1.test.ts.
 *
 * Sorts a period's invoices and credit notes into the GSTR-1 tables, using the
 * column order of the GST offline tool's sheets so a CA can paste or import:
 *
 *   b2b,sez,de  (Table 4)  registered recipients, one row per invoice per rate
 *   b2cl        (Table 5)  inter-state, unregistered, invoice value > ₹1 lakh
 *   b2cs        (Table 7)  all other unregistered supplies, summed by place of supply + rate
 *   cdnr / cdnur (Table 9B) credit notes to registered / large-unregistered/export
 *   exp         (Table 6A) exports, with or without payment of IGST
 *   hsn(b2b) / hsn(b2c) (Table 12, split from May 2025)
 *   docs        (Table 13) document serial ranges
 *
 * Only GST-adjusted credit notes are reported; "financial" ones aren't GST
 * documents. Credit notes against small B2C invoices reduce the b2cs totals.
 */

import { getStateName } from "@/features/gst/state-codes";
import type { Cell, Sheet } from "./xlsx";

export const B2CL_THRESHOLD = 100_000;

export interface Gstr1Invoice {
  id: string;
  number: string;
  issueDate: string;
  cancelled: boolean;
  isExport: boolean;
  taxMode: "non_gst" | "cgst_sgst" | "igst";
  recipient: { registered: boolean; gstin: string | null; name: string };
  placeOfSupply: string | null;
  sellerStateCode: string | null;
  total: number;
  subtotal: number;
  discount: number;
  cgst: number;
  sgst: number;
  igst: number;
  sac: string | null;
  items: Array<{ amount: number; gstRate: number }>;
}

export interface Gstr1CreditNote {
  number: string;
  issueDate: string;
  cancelled: boolean;
  gstAdjusted: boolean;
  invoiceId: string;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
}

export interface Gstr1Input {
  periodLabel: string;
  invoices: Gstr1Invoice[];
  /** Original invoices for credit notes in the period (may be from earlier periods). */
  originalInvoices: Map<string, Gstr1Invoice>;
  creditNotes: Gstr1CreditNote[];
}

export interface SectionSummary {
  section: string;
  rows: number;
  documents: number;
  taxable: number;
  tax: number;
}

export interface Gstr1Result {
  sheets: Sheet[];
  summary: SectionSummary[];
  warnings: string[];
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const gstDate = (iso: string) => `${iso.slice(8, 10)}-${MONTHS[Number(iso.slice(5, 7)) - 1]}-${iso.slice(0, 4)}`;
const pos = (code: string | null) => (code ? `${code}-${getStateName(code)}` : "");

type RateLine = { rate: number; taxable: number; cgst: number; sgst: number; igst: number };

/** Split an invoice into per-rate lines; taxes are allocated so they add up to the invoice's own figures. */
export function rateLines(inv: Gstr1Invoice): RateLine[] {
  const gross = inv.items.reduce((s, i) => s + i.amount, 0);
  const taxableTotal = Math.max(0, inv.subtotal - inv.discount);
  const scale = gross > 0 ? taxableTotal / gross : 0;
  const byRate = new Map<number, number>();
  for (const it of inv.items) byRate.set(it.gstRate, (byRate.get(it.gstRate) ?? 0) + it.amount * scale);
  if (byRate.size === 0) byRate.set(0, taxableTotal);

  const weights = [...byRate.entries()].map(([rate, taxable]) => ({ rate, taxable, w: rate * taxable }));
  const wSum = weights.reduce((s, x) => s + x.w, 0);
  const lines = weights.map(({ rate, taxable, w }) => {
    const share = wSum > 0 ? w / wSum : 0;
    return { rate, taxable: r2(taxable), cgst: r2(inv.cgst * share), sgst: r2(inv.sgst * share), igst: r2(inv.igst * share) };
  });
  // Put rounding remainders on the largest line so totals match the invoice exactly.
  const fix = (key: "taxable" | "cgst" | "sgst" | "igst", target: number) => {
    const diff = r2(target - lines.reduce((s, l) => s + l[key], 0));
    if (diff !== 0 && lines.length) {
      const big = lines.reduce((a, b) => (b.taxable > a.taxable ? b : a));
      big[key] = r2(big[key] + diff);
    }
  };
  fix("taxable", r2(taxableTotal));
  fix("cgst", inv.cgst);
  fix("sgst", inv.sgst);
  fix("igst", inv.igst);
  return lines.sort((a, b) => a.rate - b.rate);
}

function scaleLines(lines: RateLine[], note: Gstr1CreditNote): RateLine[] {
  const base = lines.reduce((s, l) => s + l.taxable, 0);
  const out = lines.map((l) => {
    const share = base > 0 ? l.taxable / base : 0;
    return {
      rate: l.rate,
      taxable: r2(note.taxable * share),
      cgst: r2(note.cgst * share),
      sgst: r2(note.sgst * share),
      igst: r2(note.igst * share),
    };
  });
  return out.filter((l) => l.taxable !== 0 || l.cgst + l.sgst + l.igst !== 0);
}

export type Gstr1Section = "b2b" | "b2cl" | "b2cs" | "exp" | "excluded";

export function sectionFor(inv: Gstr1Invoice): Gstr1Section {
  if (inv.isExport) return "exp";
  if (inv.taxMode === "non_gst") return "excluded";
  if (inv.recipient.registered && inv.recipient.gstin) return "b2b";
  const interState = Boolean(inv.placeOfSupply && inv.sellerStateCode && inv.placeOfSupply !== inv.sellerStateCode);
  return interState && inv.total > B2CL_THRESHOLD ? "b2cl" : "b2cs";
}

export function buildGstr1(input: Gstr1Input): Gstr1Result {
  const warnings: string[] = [];
  const b2b: Cell[][] = [];
  const b2cl: Cell[][] = [];
  const exp: Cell[][] = [];
  const cdnr: Cell[][] = [];
  const cdnur: Cell[][] = [];
  const b2cs = new Map<string, { pos: string; rate: number; taxable: number; tax: number }>();
  const hsn = { b2b: new Map<string, HsnRow>(), b2c: new Map<string, HsnRow>() };
  const sum = new Map<string, SectionSummary>();
  const tally = (section: string, rows: number, docs: number, taxable: number, tax: number) => {
    const s = sum.get(section) ?? { section, rows: 0, documents: 0, taxable: 0, tax: 0 };
    s.rows += rows;
    s.documents += docs;
    s.taxable = r2(s.taxable + taxable);
    s.tax = r2(s.tax + tax);
    sum.set(section, s);
  };

  let excluded = 0;
  for (const inv of input.invoices) {
    if (inv.cancelled) continue;
    const section = sectionFor(inv);
    if (section === "excluded") {
      excluded += 1;
      continue;
    }
    const lines = rateLines(inv);
    const tab = section === "b2b" ? "b2b" : "b2c";
    if (!inv.sac) warnings.push(`${inv.number}: no SAC code — Table 12 needs one.`);
    for (const l of lines) addHsn(hsn[tab], inv.sac ?? "", l, l.taxable + l.cgst + l.sgst + l.igst);

    if (section === "b2b") {
      for (const l of lines) {
        b2b.push([inv.recipient.gstin, inv.recipient.name, inv.number, gstDate(inv.issueDate), inv.total, pos(inv.placeOfSupply), "N", null, "Regular B2B", null, l.rate, l.taxable, 0]);
      }
      tally("B2B (Table 4)", lines.length, 1, sumOf(lines, "taxable"), taxOf(lines));
    } else if (section === "b2cl") {
      for (const l of lines) {
        b2cl.push([inv.number, gstDate(inv.issueDate), inv.total, pos(inv.placeOfSupply), null, l.rate, l.taxable, 0, null]);
      }
      tally("B2C large (Table 5)", lines.length, 1, sumOf(lines, "taxable"), taxOf(lines));
    } else if (section === "b2cs") {
      if (!inv.placeOfSupply) warnings.push(`${inv.number}: no place of supply — set the client's state.`);
      for (const l of lines) addB2cs(b2cs, pos(inv.placeOfSupply ?? inv.sellerStateCode), l.rate, l.taxable, l.cgst + l.sgst + l.igst);
      tally("B2C others (Table 7)", 0, 1, sumOf(lines, "taxable"), taxOf(lines));
    } else {
      const withTax = inv.igst > 0;
      for (const l of lines) {
        exp.push([withTax ? "WPAY" : "WOPAY", inv.number, gstDate(inv.issueDate), inv.total, null, null, null, l.rate, l.taxable, 0]);
      }
      tally("Exports (Table 6A)", lines.length, 1, sumOf(lines, "taxable"), taxOf(lines));
    }
  }
  if (excluded > 0) {
    warnings.push(`${excluded} invoice${excluded === 1 ? "" : "s"} without GST left out — report nil-rated/exempt/non-GST supplies in Table 8 if they apply.`);
  }

  for (const cn of input.creditNotes) {
    if (cn.cancelled) continue;
    if (!cn.gstAdjusted) continue;
    const orig = input.originalInvoices.get(cn.invoiceId);
    if (!orig) {
      warnings.push(`${cn.number}: original invoice not found — add it by hand.`);
      continue;
    }
    const lines = scaleLines(rateLines(orig), cn);
    const section = sectionFor(orig);
    const tab = section === "b2b" ? "b2b" : "b2c";
    for (const l of lines) addHsn(hsn[tab], orig.sac ?? "", neg(l), -(l.taxable + l.cgst + l.sgst + l.igst));

    if (section === "b2b") {
      for (const l of lines) {
        cdnr.push([orig.recipient.gstin, orig.recipient.name, cn.number, gstDate(cn.issueDate), "C", pos(orig.placeOfSupply), "N", "Regular B2B", cn.total, null, l.rate, l.taxable, 0]);
      }
      tally("Credit notes, registered (Table 9B)", lines.length, 1, -sumOf(lines, "taxable"), -taxOf(lines));
    } else if (section === "b2cl" || section === "exp") {
      const ur = section === "b2cl" ? "B2CL" : orig.igst > 0 ? "EXPWP" : "EXPWOP";
      for (const l of lines) {
        cdnur.push([ur, cn.number, gstDate(cn.issueDate), "C", section === "b2cl" ? pos(orig.placeOfSupply) : null, cn.total, null, l.rate, l.taxable, 0]);
      }
      tally("Credit notes, unregistered (Table 9B)", lines.length, 1, -sumOf(lines, "taxable"), -taxOf(lines));
    } else {
      for (const l of lines) addB2cs(b2cs, pos(orig.placeOfSupply ?? orig.sellerStateCode), l.rate, -l.taxable, -(l.cgst + l.sgst + l.igst));
      tally("B2C others (Table 7)", 0, 0, -sumOf(lines, "taxable"), -taxOf(lines));
    }
  }

  const b2csRows: Cell[][] = [...b2cs.values()]
    .filter((x) => Math.abs(x.taxable) >= 0.005)
    .sort((a, b) => a.pos.localeCompare(b.pos) || a.rate - b.rate)
    .map((x) => ["OE", x.pos, null, x.rate, r2(x.taxable), 0, null]);
  const b2csSummary = sum.get("B2C others (Table 7)");
  if (b2csSummary) b2csSummary.rows = b2csRows.length;

  const hsnRows = (m: Map<string, HsnRow>): Cell[][] =>
    [...m.values()]
      .sort((a, b) => a.hsn.localeCompare(b.hsn) || a.rate - b.rate)
      .map((h) => [h.hsn, null, "NA", 0, r2(h.value), h.rate, r2(h.taxable), r2(h.igst), r2(h.cgst), r2(h.sgst), 0]);

  const docs = docRows(input);

  const sheets: Sheet[] = [
    { name: "b2b,sez,de", rows: [B2B_HEAD, ...b2b] },
    { name: "b2cl", rows: [B2CL_HEAD, ...b2cl] },
    { name: "b2cs", rows: [B2CS_HEAD, ...b2csRows] },
    { name: "cdnr", rows: [CDNR_HEAD, ...cdnr] },
    { name: "cdnur", rows: [CDNUR_HEAD, ...cdnur] },
    { name: "exp", rows: [EXP_HEAD, ...exp] },
    { name: "hsn(b2b)", rows: [HSN_HEAD, ...hsnRows(hsn.b2b)] },
    { name: "hsn(b2c)", rows: [HSN_HEAD, ...hsnRows(hsn.b2c)] },
    { name: "docs", rows: [DOCS_HEAD, ...docs] },
    {
      name: "Read me",
      rows: [
        [`GSTR-1 for ${input.periodLabel} — prepared by Stackivo`],
        ["Columns follow the GST offline tool's sheets. Check every figure before filing; this is not a filed return."],
        ["Place of supply is written as code-State name. Select it again from the portal's list if your tool rejects the spelling."],
        ["Financial credit notes (no GST adjustment) are not reported. Credit notes on small B2C invoices are netted into b2cs."],
        ["Table 12: B2B and B2C tabs are separate from the May 2025 period. Description is filled by the portal from the HSN/SAC list."],
        ...warnings.map((w) => [`Check: ${w}`]),
      ],
    },
  ];

  return { sheets, summary: [...sum.values()], warnings };
}

type HsnRow = { hsn: string; rate: number; value: number; taxable: number; igst: number; cgst: number; sgst: number };

function addHsn(m: Map<string, HsnRow>, code: string, l: RateLine, value: number) {
  const key = `${code}|${l.rate}`;
  const h = m.get(key) ?? { hsn: code, rate: l.rate, value: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0 };
  h.value += value;
  h.taxable += l.taxable;
  h.igst += l.igst;
  h.cgst += l.cgst;
  h.sgst += l.sgst;
  m.set(key, h);
}

function addB2cs(m: Map<string, { pos: string; rate: number; taxable: number; tax: number }>, p: string, rate: number, taxable: number, tax: number) {
  const key = `${p}|${rate}`;
  const x = m.get(key) ?? { pos: p, rate, taxable: 0, tax: 0 };
  x.taxable += taxable;
  x.tax += tax;
  m.set(key, x);
}

const neg = (l: RateLine): RateLine => ({ rate: l.rate, taxable: -l.taxable, cgst: -l.cgst, sgst: -l.sgst, igst: -l.igst });
const sumOf = (ls: RateLine[], k: "taxable") => r2(ls.reduce((s, l) => s + l[k], 0));
const taxOf = (ls: RateLine[]) => r2(ls.reduce((s, l) => s + l.cgst + l.sgst + l.igst, 0));

function docRows(input: Gstr1Input): Cell[][] {
  const series = (nature: string, docs: Array<{ number: string; cancelled: boolean }>): Cell[][] => {
    const groups = new Map<string, Array<{ number: string; n: number; cancelled: boolean }>>();
    for (const d of docs) {
      const m = /^(.*?)(\d+)$/.exec(d.number);
      const prefix = m ? m[1] : d.number;
      const list = groups.get(prefix) ?? [];
      list.push({ number: d.number, n: m ? Number(m[2]) : 0, cancelled: d.cancelled });
      groups.set(prefix, list);
    }
    return [...groups.values()].map((list) => {
      list.sort((a, b) => a.n - b.n);
      return [nature, list[0].number, list[list.length - 1].number, list.length, list.filter((x) => x.cancelled).length];
    });
  };
  return [
    ...series("Invoices for outward supply", input.invoices),
    ...series("Credit Note", input.creditNotes.filter((c) => c.gstAdjusted)),
  ];
}

const B2B_HEAD: Cell[] = ["GSTIN/UIN of Recipient", "Receiver Name", "Invoice Number", "Invoice date", "Invoice Value", "Place Of Supply", "Reverse Charge", "Applicable % of Tax Rate", "Invoice Type", "E-Commerce GSTIN", "Rate", "Taxable Value", "Cess Amount"];
const B2CL_HEAD: Cell[] = ["Invoice Number", "Invoice date", "Invoice Value", "Place Of Supply", "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount", "E-Commerce GSTIN"];
const B2CS_HEAD: Cell[] = ["Type", "Place Of Supply", "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount", "E-Commerce GSTIN"];
const CDNR_HEAD: Cell[] = ["GSTIN/UIN of Recipient", "Receiver Name", "Note Number", "Note Date", "Note Type", "Place Of Supply", "Reverse Charge", "Note Supply Type", "Note Value", "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount"];
const CDNUR_HEAD: Cell[] = ["UR Type", "Note Number", "Note Date", "Note Type", "Place Of Supply", "Note Value", "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount"];
const EXP_HEAD: Cell[] = ["Export Type", "Invoice Number", "Invoice date", "Invoice Value", "Port Code", "Shipping Bill Number", "Shipping Bill Date", "Rate", "Taxable Value", "Cess Amount"];
const HSN_HEAD: Cell[] = ["HSN", "Description", "UQC", "Total Quantity", "Total Value", "Rate", "Taxable Value", "Integrated Tax Amount", "Central Tax Amount", "State/UT Tax Amount", "Cess Amount"];
const DOCS_HEAD: Cell[] = ["Nature of Document", "Sr. No. From", "Sr. No. To", "Total Number", "Cancelled"];

/** "2026-11" (month) or "2026-27-Q3" (FY quarter) → bounds + label. */
export function parseReturnPeriod(period: string): { start: string; end: string; label: string } | null {
  const month = /^(\d{4})-(\d{2})$/.exec(period);
  if (month) {
    const y = Number(month[1]);
    const m = Number(month[2]);
    if (m < 1 || m > 12) return null;
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { start: `${month[1]}-${month[2]}-01`, end: `${month[1]}-${month[2]}-${String(last).padStart(2, "0")}`, label: `${MONTHS[m - 1]} ${y}` };
  }
  const q = /^(\d{4})-(\d{2})-Q([1-4])$/.exec(period);
  if (q) {
    const fyStart = Number(q[1]);
    if ((fyStart + 1) % 100 !== Number(q[2])) return null;
    const n = Number(q[3]);
    const startMonth = n === 4 ? 1 : 4 + (n - 1) * 3;
    const y = n === 4 ? fyStart + 1 : fyStart;
    const endMonth = startMonth + 2;
    const last = new Date(Date.UTC(y, endMonth, 0)).getUTCDate();
    const p2 = (x: number) => String(x).padStart(2, "0");
    return {
      start: `${y}-${p2(startMonth)}-01`,
      end: `${y}-${p2(endMonth)}-${p2(last)}`,
      label: `${MONTHS[startMonth - 1]}–${MONTHS[endMonth - 1]} ${y} (Q${n} FY ${q[1]}-${q[2]})`,
    };
  }
  return null;
}
