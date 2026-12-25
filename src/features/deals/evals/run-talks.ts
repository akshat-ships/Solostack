import { z } from "zod";
import { next, type Mail, type Situation } from "../autopilot";
import { fixedPlan } from "../case-plan";
import { replay, type Entry } from "../model";
import type { Reading } from "../reply-reading";
import { writeReply } from "../write-reply";
import { freeAi } from "./free-ai";
import { talks, type Talk } from "./talks";

/**
 * npm run eval:talks -- <writer> --judge=<other model>. Compares the plain message with the AI's.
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
    mails.push({ dir: "out", on: plus(day), text: act.message, move: act.move, to: act.to });
    const { text, is } = talk.said[i++];
    const reading = { date: null, amount: null, contact: null, papers: [], by: "ai", ...is } as Reading;
    mails.push({ dir: "in", on: plus(day), text, reading });
  }
}

const args = process.argv.slice(2);
const value = (f: string) => args.find((a) => a.startsWith(f + "="))?.slice(f.length + 1);
const model = args.find((a) => a.includes("/") && !a.startsWith("--"));
const judge = value("--judge");
if (model) {
  const writer = freeAi(model);
  const other = judge ? freeAi(judge) : null;
  const verdict = z.object({
    a: z.object({ human: z.coerce.number(), listens: z.coerce.number(), fair: z.coerce.number() }),
    b: z.object({ human: z.coerce.number(), listens: z.coerce.number(), fair: z.coerce.number() }),
  });
  type Row = {
    talk: Talk;
    plain: string;
    better: string | null;
    why: string[];
    scores: Record<"plain" | "better", z.infer<typeof verdict>["a"]> | null;
  };
  // Each result is printed as it lands, so a long run can be read while it is going.
  const show = (r: Row) => {
    console.log(
      `\n## ${r.talk.id}\nThem: ${r.talk.said.at(-1)!.text}\nPlain: ${r.plain}\nBetter: ${r.better ?? `(plain kept: ${r.why.join("; ")})`}${r.scores ? `\nJudge: plain ${Object.values(r.scores.plain).join("/")}, better ${Object.values(r.scores.better).join("/")}` : ""}`,
    );
    return r;
  };
  const rows = await Promise.all(
    talks.map(async (talk, i) => {
      const point = moment(talk);
      if (!point) return show({ talk, plain: "", better: null, why: ["no message due"], scores: null });
      const got = await writeReply(writer.ask, point.act, point.now);
      const plain = point.act.message;
      if (!got.text)
        return show({ talk, plain, better: null, why: "why" in got ? got.why : [], scores: null });
      const first = i % 2 === 0;
      const read = other
        ? verdict.safeParse(
            await other.ask(
              `A client in India owes a creator money. Two possible answers to the client's last message are shown. Score each from 1 to 5:
- human: reads like a real, likeable person typed it, not a template
- listens: clearly responds to what the client just said, in the same language and mood
- fair: polite and firm, without begging, pressure or fake friendliness
Reply with JSON only: {"a": {"human": 3, "listens": 3, "fair": 3}, "b": {"human": 3, "listens": 3, "fair": 3}}`,
              `${point.now.mails.map((m) => `${m.dir === "out" ? "Us" : "Client"}: ${m.text}`).join("\n")}\n\nA: ${first ? plain : got.text}\n\nB: ${first ? got.text : plain}`,
            ),
          )
        : null;
      const scores = read?.success
        ? { plain: first ? read.data.a : read.data.b, better: first ? read.data.b : read.data.a }
        : null;
      return show({ talk, plain, better: got.text, why: [], scores });
    }),
  );
  const scored = rows.flatMap((r) => (r.scores ? [r.scores] : []));
  const mean = (side: "plain" | "better", key: "human" | "listens" | "fair") =>
    (scored.reduce((n, s) => n + s[side][key], 0) / Math.max(1, scored.length)).toFixed(1);
  const line = (side: "plain" | "better") =>
    `human ${mean(side, "human")}, listens ${mean(side, "listens")}, fair ${mean(side, "fair")}`;
  console.log(
    `\n${model}: better words for ${rows.filter((r) => r.better).length} of ${rows.length}. Judged ${scored.length}. Plain: ${line("plain")}. Better: ${line("better")}. Out of 5.`,
  );
}
