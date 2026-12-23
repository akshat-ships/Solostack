import "server-only";

import { createHmac, randomUUID } from "node:crypto";
import { z } from "zod";
import { collectantIntakeSchema } from "./collectant-command-schema";
import { appendCollectantRequest, assertCollectantOperator, invoiceSourceKey, collectantSourceKey, type CollectantScope } from "./collectant-journal";
import { parseMinor, type Intake } from "./collectant-workflow";
import { planActionChain } from "./collectant-action-chain";
import type { ReviewRpc } from "./collectant-postgres";

const columns = {
  payer: ["payer", "client", "customer", "customername", "clientname"],
  reference: ["reference", "invoice", "invoicenumber", "invoiceno", "invoiceid", "invoicereference"],
  outstanding: ["outstanding", "outstandingamount", "amountdue", "balance", "balancedue", "amountoutstanding"],
  currency: ["currency", "currencycode"],
  due: ["due", "duedate", "paymentduedate"],
  blocker: ["blocker", "paymentblocker"],
  payerEvidence: ["payerevidence"],
  contactStatus: ["contactstatus"],
  contactSource: ["contactsource"],
  refused: ["refused", "refusedamount"],
  statement: ["statement", "refusalsource"],
};
type Column = keyof typeof columns;
type Target = Pick<CollectantScope, "actorId" | "organizationId"> & { day: string; secret: string };
export type ImportRow = { line: number; payer: string; reference: string; issue?: string; intake?: Intake; next?: string };
export type ImportPreview = { rows: ImportRow[]; token: string };
const selection = z.object({ token: z.string().length(64), lines: z.array(z.number().int().positive()).min(1).max(100) }).strict();

// Reject ambiguous quoting instead of shifting amounts or swallowing a following row.
function split(line: string) {
  const cells: string[] = [];
  const cell = /(?:"((?:[^"]|"")*)"|([^",]*))(,|$)/y;
  while (true) {
    const match = cell.exec(line);
    if (!match || cells.length >= 11) throw new Error("Check CSV columns and quotes. Use one line per invoice.");
    cells.push((match[1]?.replaceAll('""', '"') ?? match[2] ?? "").trim());
    if (!match[3]) break;
  }
  return cells;
}

function parseRow(row: Partial<Record<Column, string>>): Intake {
  const amount = (raw: string | undefined) => parseMinor(raw ?? "");
  const cashDueMinor = amount(row.outstanding);
  if (!!row.refused !== !!row.statement) throw new Error("Include the refused amount and statement together.");
  if (!!row.contactStatus !== !!row.contactSource) throw new Error("Include both contact status and source.");
  const initialRefusal = row.refused ? { amountMinor: amount(row.refused), reference: row.statement } : undefined;
  if (initialRefusal && initialRefusal.amountMinor > cashDueMinor) throw new Error("Refusal exceeds the balance.");
  const parsed = collectantIntakeSchema.safeParse({
    payer: row.payer, reference: row.reference, cashDueMinor, currency: row.currency?.toUpperCase(),
    dueDate: row.due, blocker: row.blocker?.toLowerCase().replaceAll(" ", "_") || "unknown",
    ...(row.payerEvidence ? { payerEvidence: row.payerEvidence } : {}),
    ...(row.contactStatus ? { initialContact: { status: row.contactStatus.toLowerCase(), reference: row.contactSource } } : {}),
    ...(initialRefusal ? { initialRefusal } : {}),
  });
  if (!parsed.success) throw new Error("Check " + parsed.error.issues.map(i => i.path.join(".")).join(", ") + ".");
  return parsed.data;
}

function parseFile(csv: string) {
  if (Buffer.byteLength(csv) > 131072 || /[\p{Cf}\u0000\uFFFD]/u.test(csv.replace(/^\uFEFF/, ""))) throw new Error("Use a UTF-8 file up to 128 KB.");
  const [header, ...lines] = csv.replace(/^\uFEFF/, "").split(/\r\n?|\n/);
  const names = Object.keys(columns) as Column[];
  const keys = split(header ?? "").map(name => {
    const key = names.find(k => columns[k].includes(name.toLowerCase().replace(/[ _-]/g, "")));
    if (!key) throw new Error("Unsupported column. Use the template and keep only the listed fields.");
    return key;
  });
  if (new Set(keys).size !== keys.length || names.slice(0, 5).some(k => !keys.includes(k)))
    throw new Error("Include payer, reference, outstanding, currency and due exactly once.");
  const rows: ImportRow[] = [];
  const sources = new Map<number, string>();
  const counts = new Map<string, number>();
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue;
    if (rows.length >= 100) throw new Error("Import up to 100 invoices at a time.");
    const cells = split(line);
    if (cells.length !== keys.length) throw new Error("Check the column count on line " + (index + 2) + ".");
    const values = Object.fromEntries(keys.map((key, i) => [key, cells[i]!]));
    const row: ImportRow = { line: index + 2, payer: values.payer!, reference: values.reference! };
    const source = invoiceSourceKey(row.payer, row.reference);
    counts.set(source, (counts.get(source) ?? 0) + 1);
    sources.set(row.line, source);
    try { row.intake = parseRow(values); }
    catch (e) { row.issue = e instanceof Error ? e.message : "Check invoice details."; }
    rows.push(row);
  }
  if (!rows.length) throw new Error("Add at least one invoice.");
  return { rows, sources, counts };
}

export async function importCases(rpc: ReviewRpc, scope: CollectantScope, target: Target, today: string,
  input: unknown, commit?: unknown): Promise<ImportPreview | { saved: number } | { error: string }> {
  assertCollectantOperator(scope);
  if (scope.actorId !== target.actorId || scope.organizationId !== target.organizationId || today !== target.day)
    throw new Error("Session changed");
  const csv = z.string().max(131072).parse(input);
  let file;
  try { file = parseFile(csv); }
  catch (e) { return { error: e instanceof Error ? e.message : "Check your file." }; }
  const { rows, sources, counts } = file;
  const context = { org: scope.organizationId, actor: scope.actorId, day: today };
  const existing = new Set(z.array(z.string()).parse(await rpc({ ...context, op: "import_check", sources: [...counts.keys()] })));
  const entries = new Map<number, Record<string, unknown>>();
  for (const row of rows) {
    const source = sources.get(row.line)!;
    if (existing.has(source)) row.issue = "Already in this workspace. Review any changes on the existing case.";
    else if (counts.get(source)! > 1) row.issue = "Repeated payer and invoice in this file. Resolve both rows.";
    if (row.issue || !row.intake) continue;
    const id = randomUUID();
    const { state, receipt } = appendCollectantRequest([], { kind: "enroll", caseId: id, requestId: randomUUID(), intake: row.intake }, scope, today);
    const plan = planActionChain(state, today);
    row.next = plan.task.title;
    entries.set(row.line, { id, event: receipt, source: collectantSourceKey(state), plan,
      wake: plan.task.kind === "wait" ? plan.task.reviewOn : null });
  }
  const token = createHmac("sha256", target.secret).update(JSON.stringify([context, csv, rows])).digest("hex");
  if (commit === undefined) return { rows, token };
  const { lines, token: reviewed } = selection.parse(commit);
  if (reviewed !== token || new Set(lines).size !== lines.length || lines.some(line => !entries.has(line)))
    return { error: "The preview changed. Review the file again." };
  const saved = await rpc({ ...context, op: "import_cases", entries: lines.map(line => entries.get(line)) });
  if (saved !== true) throw new Error("Import unconfirmed");
  return { saved: lines.length };
}
