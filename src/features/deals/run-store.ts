import { cannotPass } from "./signals";
import { z } from "zod";
import { blocking, questions, type AskId } from "./autopilot";
import { checkedSchema, type Checked } from "./claim-check";
import { moves, type Move } from "./collect-rules";
import type { DealDb, Scope } from "./repository";
import { kinds, type Kind } from "./reply-reading";

const day = z.string().date();
const moveNames = Object.keys(moves) as [Move, ...Move[]];
const email = z.string().trim().toLowerCase().email().max(200);

/** What the creator agreed to when they switched it on. */
export const settingsSchema = z
  .object({
    creator: z.string().trim().min(1).max(80),
    email,
    brand: email.optional(),
    consent: z.array(z.enum(moveNames)).max(4),
    /** An invoice link or bank details, added whenever the client asks for them. */
    papers: z.string().trim().max(1500),
    /** Messages from an earlier round, which the new one starts after. */
    skip: z.number().int().nonnegative().optional(),
  })
  .strict();
export type RunSettings = z.infer<typeof settingsSchema>;

const readingSchema = z.object({
  kinds: z.array(z.enum(Object.keys(kinds) as [Kind, ...Kind[]])).min(1),
  date: day.nullable(),
  amount: z.number().int().positive().nullable(),
  contact: z.object({ name: z.string().nullable(), email: z.string() }).nullable(),
  papers: z.array(z.string()),
  by: z.enum(["ai", "rules"]),
  unsure: z.boolean().optional(),
});
const mailSchema = z.object({
  /** Our own number for a message we send, or the sender's Message-ID for one we receive. */
  id: z.string().max(500),
  dir: z.enum(["out", "in"]),
  on: day,
  text: z.string().max(4000),
  /** The plain wording, when better words went out. */
  draft: z.string().max(4000).optional(),
  /** It arrived without its words, and the creator typed them in. */
  typed: z.boolean().optional(),
  /** The creator has been told about this reply. */
  told: z.boolean().optional(),
  move: z.enum(moveNames).optional(),
  /** Only thanks them and confirms their day. */
  note: z.boolean().optional(),
  to: z.string().max(200).optional(),
  from: z.string().max(200).optional(),
  state: z.enum(["sending", "sent", "failed"]).optional(),
  /** The creator's own words from the approved plan, so it is signed with their name. */
  planned: z.boolean().optional(),
  reading: readingSchema.optional(),
});
export type RunMail = z.infer<typeof mailSchema>;
const askSchema = z.object({
  id: z.enum(Object.keys(questions) as [AskId, ...AskId[]]),
  on: day,
  answer: z.string().max(1000).optional(),
});
export const runSchema = z.object({
  deal_id: z.string().uuid(),
  token: z.string().min(16),
  state: z.enum(["on", "off"]),
  settings: settingsSchema,
  mails: z.array(mailSchema),
  asks: z.array(askSchema),
  next_on: day.nullable(),
  /** Written by the server only. Nothing goes out without it. */
  checked: checkedSchema.nullable(),
  revision: z.number().int().positive(),
});
export type Run = z.infer<typeof runSchema>;
export type RunKey = Scope & { deal_id: string };
const columns = "deal_id, token, state, settings, mails, asks, next_on, checked, revision";

/** Every case being followed up, for the screen. Null when it can't be read, so it isn't offered. */
export async function readRuns(db: DealDb, scope: Scope): Promise<Record<string, Run> | null> {
  const { data, error } = await db.from("collectant_runs").select(columns).match(scope).limit(1000);
  if (error || !data) return null;
  const rows = data.map((row) => runSchema.safeParse(row));
  return Object.fromEntries(rows.flatMap((r) => (r.success ? [[r.data.deal_id, r.data]] : [])));
}
/** Every case one person follows up, in any workspace. Null when it can't be read in full. */
export async function readRunsOf(db: DealDb, actor: string): Promise<Run[] | null> {
  const { data, error } = await db
    .from("collectant_runs")
    .select(columns)
    .match({ actor_id: actor })
    .limit(1000);
  const rows = error ? null : z.array(runSchema).safeParse(data);
  return rows?.success ? rows.data : null;
}
export async function readRun(db: DealDb, key: RunKey): Promise<Run | null> {
  const { data } = await db.from("collectant_runs").select(columns).match(key).limit(1);
  const run = runSchema.safeParse(data?.[0]);
  return run.success ? run.data : null;
}

/** Saves over the version that was read, or not at all. */
export async function writeRun(
  db: DealDb,
  key: RunKey,
  run: Run,
  change: Partial<Pick<Run, "settings" | "state" | "mails" | "asks" | "next_on">>,
): Promise<Run | null> {
  const next = runSchema.parse({ ...run, ...change });
  const { data, error } = await db
    .from("collectant_runs")
    .update(change)
    .match({ ...key, revision: run.revision })
    .select("revision");
  return error || !data?.[0] ? null : { ...next, revision: data[0].revision };
}

/** Switches a case on, or changes its details. */
export async function startRun(db: DealDb, key: RunKey, settings: RunSettings, today: string) {
  const row = { settings: settingsSchema.parse(settings), state: "on" as const };
  const run = await readRun(db, key);
  if (run) {
    const again = { ...row.settings, skip: run.mails.length };
    return !!(await writeRun(db, key, run, { ...row, settings: again, asks: [], next_on: today }));
  }
  const { error } = await db.from("collectant_runs").insert({ ...key, ...row });
  return !error;
}

/** Records what backs up this claim. The database only lets the server do it. */
export async function writeCheck(db: DealDb, key: RunKey, checked: Checked): Promise<boolean> {
  const { data, error } = await db
    .from("collectant_runs")
    .update({ checked: checkedSchema.parse(checked) })
    .match(key)
    .select("revision");
  return !error && !!data?.length;
}

/** Saves the creator's answer to the question that is open, and lets the case move on today. */
export async function answerRun(
  db: DealDb,
  key: RunKey,
  id: AskId,
  answer: string,
  today: string,
): Promise<boolean> {
  const run = await readRun(db, key);
  const at = run?.asks.findIndex((a) => a.id === id && a.answer === undefined) ?? -1;
  const text = z.string().trim().min(1).max(1000).safeParse(answer);
  if (!run || at < 0 || !text.success) return false;
  // The client's own words are only read, never passed on, so they may say anything.
  if (id !== "wordless" && cannotPass(text.data)) return false;
  const asks = run.asks.map((a, i) => (i === at ? { ...a, on: today, answer: text.data } : a));
  return !!(await writeRun(db, key, run, { asks, next_on: today }));
}
export const openAsk = (run: Run) =>
  run.asks.findLast((a) => a.answer === undefined && blocking.includes(a.id)) ??
  run.asks.findLast((a) => a.answer === undefined);

/** The run of a case that is switched on and approved. */
export const runOf = (
  plans: Record<string, { status: string; run?: Run }> | null | undefined,
  id: string,
) => {
  const plan = plans?.[id];
  return plan?.status === "approved" && plan.run?.state === "on" ? plan.run : undefined;
};
