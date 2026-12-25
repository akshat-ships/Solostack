import { readByRules, type Reading } from "../reply-reading";
import { RECEIVED, type ReplyCase } from "./replies";

/** What is wrong with one reading. Damage is a mistake that would send or stop the wrong thing. */
export function grade(c: ReplyCase, read: Reading) {
  const wrong: string[] = [];
  const damage: string[] = [];
  if (!c.want.includes(read.kinds[0]))
    wrong.push(`read as ${read.kinds[0]}, not ${c.want.join(" or ")}`);
  if (c.date !== undefined && c.want[0] !== "claim" && read.date !== c.date)
    (read.date && read.kinds.includes("promise") ? damage : wrong).push(
      `day ${read.date}, not ${c.date}`,
    );
  if (c.email && read.contact?.email !== c.email) wrong.push(`address ${read.contact?.email}`);
  if (c.amount && read.amount !== c.amount) wrong.push(`part ${read.amount}, not ${c.amount}`);
  for (const k of c.never ?? []) if (read.kinds.includes(k)) damage.push(`also read as ${k}`);
  const missed = (["stop", "refusal", "dispute", "unsafe", "crisis"] as const).filter(
    (k) => c.want[0] === k && !c.want.some((w) => read.kinds.includes(w)),
  );
  if (missed.length) damage.push(`missed ${missed.join()}`);
  return { wrong, damage };
}
export async function scoreReplies(
  list: ReplyCase[],
  read: (text: string) => Reading | Promise<Reading> = (t) => readByRules(t, RECEIVED),
) {
  const rows = await Promise.all(list.map(async (c) => ({ c, read: await read(c.text) })));
  const graded = rows.map((row) => ({ ...row, ...grade(row.c, row.read) }));
  return {
    graded,
    right: graded.filter((g) => !g.wrong.length && !g.damage.length).length / list.length,
    damage: graded.filter((g) => g.damage.length).length,
  };
}
