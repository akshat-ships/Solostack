import { z } from "zod";
import { next, type Mail, type Situation } from "../autopilot";
import { fixedPlan } from "../case-plan";
import { replay, type Entry } from "../model";
import type { Reading } from "../reply-reading";
import { spoken } from "../voice";
import { writeReply } from "../write-reply";
import { freeAi } from "./free-ai";
import { talks, type Talk } from "./talks";

/**
 * npm run eval:talks -- --judge=<model> [--with=<other model>]. Compares the plain message with the
 * hand-written one, and with the AI's when a writer is named.
 * The judge never knows which is which, and is never the model that wrote it.
 */
const START = "2026-12-28";
const plus = (n: number) => new Date(Date.parse(START) + n * 864e5).toISOString().slice(0, 10);

/** Plays the conversation up to the client's last message, and gives back what comes next. */
export function moment(talk: Talk) {
  const entries = [
    {
      on: START,
      change: {
        type: "start",
        payer: talk.payer,
        name: talk.job,
        source: "Chat",
        offer: { fee: talk.amount * 100, scope: talk.job, usage: "", terms: "" },
        opening: { due: "2026-11-20", blocker: "unknown" },
      },
    },
    { on: START, change: { type: "update", action: "authorize", source: "Plan" } },
  ] as Entry[];
  const deal = replay({ id: talk.id, entries });
  const mails: Mail[] = [];
  const at = (today: string): Situation => ({
    deal,
    plan: fixedPlan(deal, START),
    mails,
    asks: mails.some((m) => m.reading?.kinds[0] === "claim")
      ? [{ id: "arrived", on: today, answer: "Not yet" }]
      : [],
    set: {
      creator: "Asha",
      consent: ["ask_brand", "hold_work"],
      papers: ["the invoice", "bank details"],
    },
    today,
  });
  for (let day = 0, i = 0; ; day++) {
    const now = at(plus(day));
    const act = next(now);
    if (act.do !== "send") {
      if (day > 40) return null;
      continue;
    }
    if (i === talk.said.length) return { act, now };
    const sent = spoken(act, now) ?? act.message;
    mails.push({ dir: "out", on: plus(day), text: sent, draft: act.message, move: act.move, to: act.to });
    const { text, is } = talk.said[i++];
    const reading = { date: null, amount: null, contact: null, papers: [], by: "ai", ...is } as Reading;
    mails.push({ dir: "in", on: plus(day), text, reading });
  }
}

type Side = "plain" | "ours" | "ai";
type Marks = { human: number; listens: number; fair: number };
const args = process.argv.slice(2);
const value = (f: string) => args.find((a) => a.startsWith(f + "="))?.slice(f.length + 1);
const judge = value("--judge");
if (judge) {
  const other = freeAi(judge);
  const model = value("--with");
  if (model === judge) throw new Error("The judge can't be the model that writes.");
  const writer = model ? freeAi(model) : null;
  const mark = z.object({
    human: z.coerce.number().min(1).max(5),
    listens: z.coerce.number().min(1).max(5),
    fair: z.coerce.number().min(1).max(5),
  });
  const rows = await Promise.all(
    talks.map(async (talk, i) => {
      const { act, now } = moment(talk)!;
      const got = writer ? await writeReply(writer.ask, act, now) : null;
      const texts: [Side, string][] = [["plain", act.message]];
      const ours = spoken(act, now);
      if (ours) texts.push(["ours", ours]);
      if (got?.text) texts.push(["ai", got.text]);
      // The order turns with each case, so no version gains from always being first.
      const order = texts.map((_, k) => texts[(k + i) % texts.length]);
      const names = ["a", "b", "c"].slice(0, order.length);
      const marks: Partial<Record<Side, Marks>> = {};
      if (order.length > 1) {
        const answer = (await other.ask(
          `A client in India owes a creator money. ${order.length} possible answers to the client's last message are shown. Score each from 1 to 5, and use the whole range:
- human: reads like a real, likeable person typed it, not a template
- listens: clearly responds to what the client just said, in the same language and mood
- fair: polite and firm, without begging, pressure or fake friendliness
Reply with JSON only, with one entry for each answer (${names.join(", ")}): {"a": {"human": 3, "listens": 3, "fair": 3}}`,
          `${now.mails.map((m) => `${m.dir === "out" ? "Us" : "Client"}: ${m.text}`).join("\n")}\n\n${order.map(([, t], k) => `${names[k].toUpperCase()}: ${t}`).join("\n\n")}`,
        )) as Record<string, unknown> | null;
        order.forEach(([side], k) => {
          const read = mark.safeParse(answer?.[names[k]] ?? answer?.[names[k].toUpperCase()]);
          if (read.success) marks[side] = read.data;
        });
      }
      const show = (side: Side) => {
        const m = marks[side];
        return m ? ` [${m.human}/${m.listens}/${m.fair}]` : "";
      };
      // Each result is printed as it lands, so a long run can be read while it is going.
      console.log(
        `\n## ${talk.id}\nThem: ${talk.said.at(-1)!.text}\n${texts.map(([side, t]) => `${side}${show(side)}: ${t}`).join("\n")}${got && !got.text ? `\nai refused: ${"why" in got ? got.why.join("; ") : ""}` : ""}`,
      );
      return { texts, marks };
    }),
  );
  for (const side of ["plain", "ours", "ai"] as const) {
    const mine = rows.flatMap((r) => (r.marks[side] ? [r.marks[side]] : []));
    if (!mine.length) continue;
    const mean = (k: keyof Marks) => (mine.reduce((n, m) => n + m[k], 0) / mine.length).toFixed(1);
    console.log(
      `${side}: human ${mean("human")}, listens ${mean("listens")}, fair ${mean("fair")} out of 5, over ${mine.length} moments`,
    );
  }
}
