import { createHash } from "node:crypto";
import { z } from "zod";
import { daysBetween } from "../collections/ageing";
import { plainAddress, type Past } from "./claim-check";
import type { DealDb } from "./repository";
import type { Run } from "./run-store";

const rows = z.array(
  z.object({
    deal_id: z.string(),
    address: z.string(),
    said: z.enum(["stop", "denies", "wrote"]),
    on_day: z.string(),
  }),
);
/** How long someone who was written to and never answered still counts as a case in progress. */
const WAITING_DAYS = 30;

/** Written the same way by the database when a case is deleted. */
export const scrambled = (email: string) =>
  createHash("sha256").update(plainAddress(email), "utf8").digest("hex");

/** What deleted cases still mean for this one. Null when it can't be read, so nothing new goes out. */
export async function readPast(
  db: DealDb,
  actor: string,
  run: Run,
  today: string,
): Promise<Past | null> {
  const { data, error } = await db
    .from("collectant_past")
    .select("deal_id, address, said, on_day")
    .match({ actor_id: actor })
    .limit(1000);
  const past = error ? null : rows.safeParse(data);
  if (!past?.success) return null;
  const mine = scrambled(run.settings.email);
  const cases = (keep: (row: z.infer<typeof rows>[0]) => boolean) =>
    new Set(past.data.filter(keep).map((r) => r.deal_id)).size;
  return {
    denied: cases((r) => r.said === "denies"),
    saidNo: past.data.some((r) => r.said !== "wrote" && r.address === mine),
    waiting: cases((r) => r.said === "wrote" && daysBetween(r.on_day, today) < WAITING_DAYS),
  };
}
