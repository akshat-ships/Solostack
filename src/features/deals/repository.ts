import { canPlan, type SavedPlan } from "./case-plan";
import type { Run } from "./run-store";
import { pagesById } from "./paging";
import { readInvoiceIndex } from "./invoice-index";
import { asOrgClient } from "@/lib/supabase/org-client";
import { paymentDraft } from "./drafts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { connectionHold, type LinkedClient } from "./connections";
import { validateBatch } from "./import";
import {
  entrySchema,
  payerContext,
  payerKey,
  replay,
  validateNewAction,
  type Entry,
  type RecordSet,
} from "./model";

type Row = RecordSet & { actor_id: string; organization_id: string; revision: number };
type PlanRow = SavedPlan & { deal_id: string; actor_id: string; organization_id: string };
type RunRow = Run & { actor_id: string; organization_id: string };
type Database = {
  public: {
    Tables: {
      deal_records: {
        Row: Row;
        Insert: Omit<Row, "revision">;
        Update: { entries: Entry[] };
        Relationships: [];
      };
      collectant_plans: {
        Row: PlanRow;
        Insert: Omit<PlanRow, "revision">;
        Update: Pick<PlanRow, "plan" | "status">;
        Relationships: [];
      };
      collectant_runs: {
        Row: RunRow;
        Insert: Pick<RunRow, "organization_id" | "actor_id" | "deal_id" | "settings" | "state">;
        Update: Partial<Pick<RunRow, "settings" | "state" | "mails" | "asks" | "next_on" | "checked">>;
        Relationships: [];
      };
      collectant_past: {
        Row: { actor_id: string; deal_id: string; address: string; said: string; on_day: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
  };
};

export type DealDb = SupabaseClient<Database>;
export type Scope = Pick<Row, "actor_id" | "organization_id">;
type Lookup = (org: string, ids: string[]) => Promise<LinkedClient[]>;

export function matchesScope(scope: Scope, current: Scope | null): current is Scope {
  return (
    !!current && scope.actor_id === current.actor_id && scope.organization_id === current.organization_id
  );
}

export async function readWorkspace(db: DealDb, scope: Scope, today: string) {
  const records: RecordSet[] = [];
  let incomplete = false;
  const pages = pagesById(async (cursor) => {
    let query = db
      .from("deal_records")
      .select("id, entries", cursor ? {} : { count: "exact" })
      .match(scope)
      .order("id")
      .limit(50);
    if (cursor) query = query.gt("id", cursor);
    return await query;
  });
  for await (const data of pages) {
    for (const row of data) {
      try {
        const { id, entries } = replay(row);
        if (entries[entries.length - 1].on > today) {
          incomplete = true;
          continue;
        }
        records.push({ id, entries });
      } catch {
        incomplete = true;
      }
    }
  }
  return { records, incomplete };
}

async function overlapsInvoice(db: DealDb, scope: Scope, names: string[]) {
  const index = await readInvoiceIndex(asOrgClient(db), scope.organization_id);
  const keys = new Set(index.references);
  return names.some((name) => keys.has(payerKey(name)));
}

// Use the current workspace, not a snapshot supplied by a browser tab.
// Draft edits, private rate calculations and clipboard contents stay on the device.
export async function canCopyDraft(
  db: DealDb,
  current: Scope,
  id: string,
  revision: number,
  today: string,
  clientLinks: Lookup,
) {
  if (
    !z.string().uuid().safeParse(id).success ||
    !Number.isInteger(revision) ||
    revision < 1 ||
    revision > 300
  )
    return false;
  const history = await readWorkspace(db, current, today);
  if (history.incomplete) return false;
  const deals = history.records.map(replay);
  const d = deals.find((item) => item.id === id);
  if (!d || d.entries.length !== revision || payerContext(deals, d).restricted) return false;
  // An approved plan decides its own days, so its message can be copied between suggested requests.
  const planned = d.recovery?.contact === "authorized" && canPlan(d, today, false);
  if (d.recovery ? !planned && !paymentDraft(d, today, false, "English") : d.confirmed && !d.draft)
    return false;
  if (d.clientId && connectionHold(d, await clientLinks(current.organization_id, [d.clientId])))
    return false;
  return !(await overlapsInvoice(db, current, [d.name]));
}

export async function writeDeal(
  db: DealDb,
  current: Scope,
  id: string,
  revision: number,
  input: Entry,
  today: string,
  clientLinks: Lookup,
  invoiceWarningShown = false,
) {
  const key = { ...current, id: z.string().uuid().parse(id) };
  const entry = entrySchema.parse(input);
  if (entry.on !== today || !Number.isInteger(revision) || revision < 0) return false;
  let entries: Entry[] = [];
  if (revision) {
    const { data, error } = await db
      .from("deal_records")
      .select("entries")
      .match({ ...key, revision })
      .single();
    if (error || !data) return false;
    entries = data.entries;
    validateNewAction(replay({ id, entries }), entry);
  }
  const validated = replay({ id, entries: [...entries, entry] });
  const contact =
    entry.change.type === "update" && ["authorize", "sent", "recommit"].includes(entry.change.action);
  // A different deal can acquire an objection while this tab is open.
  if (contact) {
    const history = await readWorkspace(db, current, today);
    if (
      history.incomplete ||
      !history.records.some((row) => row.id === key.id && row.entries.length === revision) ||
      payerContext(history.records.map(replay), validated).restricted
    )
      return false;
  }
  const link = validated.clientId;
  if (link && (revision === 0 || contact)) {
    const clients = await clientLinks(current.organization_id, [link]);
    if (
      !clients[0] ||
      clients[0].id !== link ||
      (revision === 0 ? clients[0].name !== validated.payer : !!connectionHold(validated, clients))
    )
      return false;
  }
  if (validated.recovery && (revision === 0 || entry.change.type === "collect" || contact)) {
    // Private single-case intake remains possible during a known invoice outage.
    // A confirmed match always wins. Bulk intake and contact require full checks.
    const collision = await overlapsInvoice(db, current, [validated.name]).catch(() => null);
    if (collision || (collision === null && (contact || !invoiceWarningShown))) return false;
  }
  const records = db.from("deal_records");
  const query = revision
    ? records.update({ entries: validated.entries }).match({ ...key, revision })
    : records.insert({ ...key, entries: validated.entries });
  const { data, error } = await query.select("revision").single();
  return !error && data?.revision === revision + 1;
}

/** Deletes one case with its plan, emails and credits, only if it hasn't changed since it was shown. */
export async function deleteDeal(db: DealDb, current: Scope, id: string, revision: number) {
  const { data, error } = await db
    .from("deal_records")
    .delete()
    .match({ ...current, id: z.string().uuid().parse(id), revision })
    .select("id");
  return !error && data?.length === 1;
}

// A duplicate or RLS failure rolls back the entire selected batch.
export async function writeBalances(db: DealDb, current: Scope, raw: unknown, today: string) {
  const batch = validateBatch(raw, today);
  const names = batch
    .map((row) => row.entries[0].change)
    .map((change) => {
      if (change.type !== "start") throw Error("Expected opening terms.");
      return change.name;
    });
  if (await overlapsInvoice(db, current, names)) return false;
  const { data, error } = await db
    .from("deal_records")
    .insert(batch.map((row) => ({ ...current, ...row })))
    .select("id");
  return !error && data?.length === batch.length;
}
