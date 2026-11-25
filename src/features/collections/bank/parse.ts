/**
 * Bank statement CSV → credits (Track 2.3). Pure.
 *
 * Indian banks all export differently, so this finds the header row itself
 * (statements often start with account details) and recognises the common
 * column names: HDFC "Deposit Amt.", ICICI "Deposit Amount (INR )", SBI
 * "Credit", Axis "CR/DR" + "Amount", Kotak "Dr / Cr", and so on. Only
 * credits (money in) are returned.
 */

export interface BankCredit {
  /** Stable key for de-duplication across re-imports of the same statement. */
  key: string;
  date: string; // YYYY-MM-DD
  amount: number;
  narration: string;
  reference: string | null;
  /** UPI reference / UTR found in the narration or reference column. */
  utr: string | null;
}

export type ParseResult =
  | { ok: true; credits: BankCredit[]; skippedDebits: number; unreadableRows: number; columns: Record<string, string> }
  | { ok: false; error: string };

export const MAX_STATEMENT_ROWS = 5000;

/** RFC-4180-ish CSV: quotes, escaped quotes, CRLF, commas or semicolons/tabs. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  // Pick the separator from a sample (preamble lines may have none).
  const sample = src.slice(0, 4000);
  const counts: Record<string, number> = {};
  for (const ch of [",", ";", "\t"]) counts[ch] = sample.split(ch).length - 1;
  const sep = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]![0];

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i]!;
    if (q) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some((x) => x !== ""));
}

const norm = (h: string) => h.toLowerCase().replace(/[^a-z/]/g, "");

const DATE_H = ["txndate", "transactiondate", "date", "trandate", "postingdate", "valuedate", "valuedt", "txnpostedate", "transactionpostdate"];
const NARR_H = ["narration", "description", "particulars", "transactiondetails", "transactionremarks", "remarks", "details"];
const REF_H = ["chq/refno", "chqrefno", "refno", "referenceno", "chequeno", "chqno", "chequenumber", "refnochequeno", "utr", "utrno", "transactionid", "refnumber"];
const CREDIT_H = ["depositamt", "depositamount", "deposit", "deposits", "credit", "creditamount", "creditamt", "cramount", "deposit/credit"];
const DEBIT_H = ["withdrawalamt", "withdrawalamount", "withdrawal", "withdrawals", "debit", "debitamount", "debitamt", "dramount"];
const AMOUNT_H = ["amount", "transactionamount", "txnamount", "amountinr"];
const TYPE_H = ["cr/dr", "dr/cr", "drcr", "crdr", "type", "transactiontype", "debitcredit", "debit/credit"];

function findCol(header: string[], names: string[], used: Set<number>): number {
  const h = header.map(norm);
  for (const n of names) {
    const i = h.findIndex((x, idx) => !used.has(idx) && x === n);
    if (i >= 0) return i;
  }
  // "Deposit Amount (INR )" → "depositamountinr": prefix match.
  for (const n of names) {
    const i = h.findIndex((x, idx) => !used.has(idx) && x.startsWith(n) && n.length >= 5);
    if (i >= 0) return i;
  }
  return -1;
}

const MON: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

/** Indian statements are day-first. Accepts dd/mm/yy(yy), dd-mm-yyyy, dd-MMM-yy(yy), dd MMM yyyy, yyyy-mm-dd. */
export function parseStatementDate(s: string): string | null {
  const t = s.trim().split(/[ T]+(?=\d{1,2}:)/)[0]!.trim();
  let y: number, m: number, d: number;
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (r) [y, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(t))) [d, m, y] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = /^(\d{1,2})[\s/-]([A-Za-z]{3,4})[a-z]*[\s/,-]+(\d{2}|\d{4})$/.exec(t))) {
    const mm = MON[r[2]!.toLowerCase()];
    if (!mm) return null;
    [d, m, y] = [Number(r[1]), mm, Number(r[3])];
  } else return null;
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return Number.isNaN(Date.parse(`${iso}T00:00:00Z`)) || new Date(`${iso}T00:00:00Z`).getUTCDate() !== d ? null : iso;
}

/** "1,23,456.00", "₹ 500", "500.00 Cr", "(500)" → number (sign ignored). */
export function parseAmount(s: string): number | null {
  const t = s.replace(/[₹,\s]|INR|Rs\.?/gi, "").replace(/(cr|dr)\.?$/i, "").replace(/^\((.*)\)$/, "$1").replace(/^[-+]/, "");
  if (t === "" || t === "-" || !/^\d*\.?\d+$/.test(t)) return null;
  const n = Math.round(Number(t) * 100) / 100;
  return Number.isFinite(n) ? n : null;
}

/** UPI RRN (12 digits) or NEFT/RTGS/IMPS UTR (e.g. HDFCR52026112512345678, N329261234567890). */
export function extractUtr(text: string): string | null {
  const up = text.toUpperCase();
  const utr = /\b([A-Z]{4}[RHN0-9][0-9A-Z]{10,17})\b/.exec(up);
  if (utr && /\d{6}/.test(utr[1]!)) return utr[1]!;
  const n = /\b(N\d{14,16})\b/.exec(up);
  if (n) return n[1]!;
  const rrn = /(?:^|[^0-9])(\d{12})(?:[^0-9]|$)/.exec(up);
  return rrn ? rrn[1]! : null;
}

function hashKey(parts: string[]): string {
  // FNV-1a, enough to tell statement lines apart; not security-sensitive.
  let h = 0x811c9dc5;
  for (const ch of parts.join("|")) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

export function parseBankStatement(text: string): ParseResult {
  const rows = parseCsv(text);
  if (rows.length === 0) return { ok: false, error: "The file is empty." };

  let headerIdx = -1;
  let cols = { date: -1, narr: -1, ref: -1, credit: -1, debit: -1, amount: -1, type: -1 };
  for (let i = 0; i < Math.min(rows.length, 60); i += 1) {
    const used = new Set<number>();
    const take = (names: string[]) => {
      const c = findCol(rows[i]!, names, used);
      if (c >= 0) used.add(c);
      return c;
    };
    const c = { date: take(DATE_H), credit: take(CREDIT_H), debit: take(DEBIT_H), type: take(TYPE_H), amount: -1, narr: take(NARR_H), ref: take(REF_H) };
    if (c.credit < 0) c.amount = take(AMOUNT_H);
    if (c.date >= 0 && (c.credit >= 0 || (c.amount >= 0 && c.type >= 0))) {
      headerIdx = i;
      cols = c;
      break;
    }
  }
  if (headerIdx < 0) {
    return {
      ok: false,
      error:
        "Couldn't find the columns. The statement needs a date column and either a Credit/Deposit column, or an Amount column with a Cr/Dr column. If your bank only gives Excel or PDF, open it in Excel or Google Sheets and save as CSV.",
    };
  }
  const body = rows.slice(headerIdx + 1);
  if (body.length > MAX_STATEMENT_ROWS) return { ok: false, error: `That's more than ${MAX_STATEMENT_ROWS} lines. Export a shorter date range.` };

  const credits: BankCredit[] = [];
  const seen = new Map<string, number>();
  let skippedDebits = 0;
  let unreadable = 0;
  for (const r of body) {
    const date = parseStatementDate(r[cols.date] ?? "");
    if (!date) {
      // Totals, "Opening balance", page footers.
      if (r.some((x) => /\d/.test(x))) unreadable += 1;
      continue;
    }
    let amount: number | null = null;
    if (cols.credit >= 0) {
      amount = parseAmount(r[cols.credit] ?? "");
      if (!amount) {
        skippedDebits += 1;
        continue;
      }
    } else {
      const t = (r[cols.type] ?? "").trim().toLowerCase();
      const raw = r[cols.amount] ?? "";
      const isCredit = /^c/.test(t) || /cr\.?$/i.test(raw.trim());
      if (!isCredit) {
        skippedDebits += 1;
        continue;
      }
      amount = parseAmount(raw);
      if (!amount) {
        unreadable += 1;
        continue;
      }
    }
    const narration = cols.narr >= 0 ? (r[cols.narr] ?? "") : "";
    const refRaw = cols.ref >= 0 ? (r[cols.ref] ?? "").replace(/^0+$/, "") : "";
    const reference = refRaw || null;
    const utr = extractUtr(`${reference ?? ""} ${narration}`);
    const base = hashKey([date, amount.toFixed(2), narration, reference ?? ""]);
    // Two identical lines on one day are two payments: number the repeats.
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    credits.push({ key: `bk_${base}${n > 1 ? `_${n}` : ""}`, date, amount, narration: narration.slice(0, 300), reference: reference?.slice(0, 120) ?? null, utr });
  }
  const header = rows[headerIdx]!;
  const name = (i: number) => (i >= 0 ? header[i]! : "");
  return {
    ok: true,
    credits,
    skippedDebits,
    unreadableRows: unreadable,
    columns: { date: name(cols.date), credit: name(cols.credit >= 0 ? cols.credit : cols.amount), narration: name(cols.narr), reference: name(cols.ref) },
  };
}
