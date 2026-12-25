import { z } from "zod";
import { planSchema, savedSchema, type Plan, type SavedPlan } from "./case-plan";
import type { DealDb, Scope } from "./repository";
import type { Run } from "./run-store";

/** `run` is there once the case is followed up by email automatically. */
export type Plans = Record<string, SavedPlan & { run?: Run }>;

/** Every plan in the workspace, by case. Null when they can't be read, so nothing is offered. */
export async function readPlans(db: DealDb, scope: Scope): Promise<Plans | null> {
  const { data, error } = await db
    .from("collectant_plans")
    .select("deal_id, plan, status, revision")
    .match(scope)
    .limit(1000);
  if (error || !data) return null;
  const plans: Plans = {};
  for (const { deal_id, ...row } of data) {
    const saved = savedSchema.safeParse(row);
    if (saved.success) plans[deal_id] = saved.data;
  }
  return plans;
}

/** Saves over the version that was on screen, or not at all. Zero means there wasn't one. */
export async function writePlan(
  db: DealDb,
  scope: Scope,
  id: string,
  revision: number,
  plan: Plan,
  status: SavedPlan["status"],
): Promise<number | null> {
  const key = { ...scope, deal_id: z.string().uuid().parse(id) };
  const row = { plan: planSchema.parse(plan), status: savedSchema.shape.status.parse(status) };
  const table = db.from("collectant_plans");
  const query = revision
    ? table.update(row).match({ ...key, revision: z.number().int().positive().parse(revision) })
    : table.insert({ ...key, ...row });
  const { data, error } = await query.select("revision").single();
  return error || !data ? null : data.revision;
}
