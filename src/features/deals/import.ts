import { z } from "zod";
import { parseMinor } from "../collections/collectant-workflow";
import { payerKey, replay, type Deal, type Entry, type RecordSet } from "./model";
import { amountInRupees, calendarDate } from "./intake";

export const sheetHeader = "Payer,Project,Outstanding INR,Deliverables,Due,Source";
export const sampleSheet = [
  sheetHeader,
  'Horizon Studio,HS-18,"₹35,000",Two reels,2026-12-12,Agency email',
  "Kite Media,Captions,5000,Five captions,,Client chat",
  "Copper Press,CP-52,12000,Cover design,Next Friday,Brief",
].join("\n");

const maxRows = 50;
const aliases = {
  payer: ["client", "agency", "payer", "customer"],
  name: ["project", "reference", "invoice", "invoicenumber", "invoiceno", "campaign"],
  balance: ["outstandinginr", "amountdueinr", "balancedueinr", "outstanding", "amountdue", "balancedue"],
  scope: ["work", "deliverables", "scope"],
  due: ["due", "duedate", "paymentduedate"],
  source: ["source", "confirmation", "evidence"],
  currency: ["currency", "currencycode"],
};
type Field = keyof typeof aliases;
type Start = Extract<Entry["change"], { type: "start" }>;
export type Candidate = { line: number; name: string; payer: string; issue?: string; change?: Start };
export type Staging = { error?: string; rows: Candidate[] };
export const projectKey = (payer: string, name: string) =>
  JSON.stringify([payerKey(payer), payerKey(name)]);
export type SaveBatch = (records: RecordSet[]) => Promise<boolean>;

// One record per line. Do not recover from broken quotes by shifting a column.
function split(line: string, sep: string) {
  const cells: string[] = [];
  const pattern =
    sep === "," ? /(?:"((?:[^"]|"")*)"|([^",]*))(,|$)/y : /(?:"((?:[^"]|"")*)"|([^"\t]*))(\t|$)/y;
  while (true) {
    const match = pattern.exec(line);
    if (!match || cells.length >= 7) return null;
    cells.push((match[1]?.replaceAll('""', '"') ?? match[2] ?? "").trim());
    if (!match[3]) return cells;
  }
}
function column(value: string) {
  const key = value.toLowerCase().replace(/[ _().-]/g, "");
  return (Object.keys(aliases) as Field[]).find((k) => aliases[k].includes(key));
}

export function stageSheet(
  input: string,
  existing: Pick<Deal, "payer" | "name">[],
  nativeRefs: string[] = [],
): Staging {
  const fail = (error: string) => ({ error, rows: [] });
  if (!input.trim()) return { rows: [] };
  if (input.length > 65536) return fail("Use up to 64 KB of text at a time.");
  const [header, ...lines] = input.replace(/^\uFEFF/, "").split(/\r\n?|\n/);
  const sep = header.includes("\t") ? "\t" : ",";
  const headers = split(header, sep);
  const keys = headers?.map(column);
  if (
    !keys ||
    keys.includes(undefined) ||
    new Set(keys).size !== keys.length ||
    !["payer", "name", "balance", "scope", "source"].every((k) => keys.includes(k as Field))
  )
    return fail(
      "Use the example headings once each. Due and Currency are optional. Remove extra columns.",
    );
  const rows: Candidate[] = [];
  const counts = new Map<string, number>();
  const seen = new Set(existing.map((d) => projectKey(d.payer, d.name)));
  const invoices = new Set(nativeRefs.map(payerKey));
  for (const [i, line] of lines.entries()) {
    if (!line.trim()) continue;
    if (rows.length >= maxRows) return fail("Split the sheet into groups of up to 50 rows.");
    const row: Candidate = { line: i + 2, payer: "", name: "" };
    rows.push(row);
    const cells = split(line, sep);
    if (!cells || cells.length !== keys.length) {
      row.issue = "Check columns and quotes. Use one line per project.";
      continue;
    }
    const cell = (key: Field) => cells[keys.indexOf(key)] ?? "";
    row.payer = cell("payer");
    row.name = cell("name");
    const key = projectKey(row.payer, row.name);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (cells.some((c) => c.length > 160 || /[\p{Cc}\p{Cf}\uFFFD]/u.test(c) || /^[=+@-]/.test(c))) {
      row.issue = "Use plain text up to 160 characters per cell.";
      continue;
    }
    if (!row.payer || !row.name || !cell("scope") || !cell("source")) {
      row.issue = "Add the payer, project, deliverables and source.";
      continue;
    }
    if (keys.includes("currency") && cell("currency").toUpperCase() !== "INR") {
      row.issue = "Only INR balances are supported.";
      continue;
    }
    if (seen.has(key)) {
      row.issue = "Already in Deals.";
      continue;
    }
    if (invoices.has(payerKey(row.name))) {
      row.issue = "Matches a Stackivo invoice. Check Invoices you sent.";
      continue;
    }
    const due = calendarDate(cell("due"));
    if (cell("due") && !due) {
      row.issue = "Use YYYY-MM-DD or leave the date blank.";
      continue;
    }
    let fee: number | null = null;
    const raw = cell("balance");
    try {
      fee = amountInRupees(raw) ?? amountInRupees("₹" + raw) ?? parseMinor(raw);
    } catch {
      /* shown against the source row */
    }
    if (!fee) {
      row.issue = "Check the positive outstanding INR amount.";
      continue;
    }
    row.change = {
      type: "start",
      name: row.name,
      payer: row.payer,
      source: cell("source"),
      offer: { fee, scope: cell("scope"), terms: "", usage: "" },
      opening: { due, blocker: "unknown" },
    };
  }
  if (!rows.length) return fail("Add a row below the headings.");
  for (const row of rows) {
    if ((counts.get(projectKey(row.payer, row.name)) ?? 0) > 1 && row.name && row.payer) {
      row.issue = "Repeated payer and project. Keep one row.";
      delete row.change;
    }
  }
  return { rows };
}

// Revalidate the selected openings independently of the browser preview.
export function validateBatch(raw: unknown, today: string) {
  const records = z
    .array(z.object({ id: z.string().uuid(), entries: z.array(z.unknown()).length(1) }).strict())
    .min(1)
    .max(maxRows)
    .parse(raw);
  const seen = new Set<string>();
  const ids = new Set<string>();
  return records.map(({ id, entries }) => {
    const d = replay({ id, entries: entries as Entry[] });
    const first = d.entries[0];
    const key = projectKey(d.payer, d.name);
    if (
      first.on !== today ||
      first.change.type !== "start" ||
      first.change.clientId ||
      first.change.opening?.blocker !== "unknown" ||
      first.change.opening.response !== undefined ||
      seen.has(key) ||
      ids.has(id)
    )
      throw Error("Review these unpaid projects again.");
    seen.add(key);
    ids.add(id);
    return { id, entries: d.entries };
  });
}
