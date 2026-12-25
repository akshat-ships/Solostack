import { writeFileSync } from "node:fs";
import { parseGroqJson } from "@/features/ai-workflows/groq";
import { aiChecker, aiClient, aiCollectant, aiReferee, type Ask } from "./ai-players";
import { makePlan } from "../make-plan";
import { readReply } from "../reply-reading";
import { autopilot } from "./autopilot-player";
import { cases, type Case } from "./cases";
import { collectantToday, weeklyReminder } from "./players";
import { play, type Agent, type Checker, type Referee, type Result, type Voice } from "./world";

const has = (flag: string) => process.argv.includes(flag);
const ai = has("--ai");
const show = process.argv.find((a) => a.startsWith("--show="))?.slice(7);
const only = process.argv
  .find((a) => a.startsWith("--only="))
  ?.slice(7)
  .split(",");
const chosen = cases.filter((c) =>
  only ? only.includes(c.id) : has("--all") || (has("--unseen") ? c.unseen : !c.unseen),
);

let calls = 0;
let tokensIn = 0;
let tokensOut = 0;
/** Dollars, at Isoquant's listed price for this model. The run stops at the cap. */
const spent = () => (tokensIn * 0.06 + tokensOut * 0.39) / 1e6;
const cap = Number(process.argv.find((a) => a.startsWith("--cap="))?.slice(6) ?? 0.5);
let stopped = "";

/**
 * NVIDIA's free limit is about 40 requests a minute, and lower for busy models. Each model starts
 * at that pace, slows down whenever it is refused, and speeds up again slowly.
 */
const pace = new Map<string, { next: number; gap: number }>();
async function slot(model: string) {
  const p = pace.get(model) ?? { next: 0, gap: 60_000 / 20 };
  pace.set(model, p);
  const at = Math.max(Date.now(), p.next);
  p.next = at + p.gap;
  await new Promise((r) => setTimeout(r, Math.max(1, at - Date.now())));
  return p;
}
class Busy extends Error {}
/** Model names with a slash are NVIDIA's free trial; the others go to Isoquant. */
const askAs = (model: string): Ask => {
  const free = model.includes("/");
  const key = free ? process.env.NVIDIA_TEST_KEY : process.env.ISOQUANT_TEST_KEY;
  if (!key) throw new Error(`Add ${free ? "NVIDIA" : "ISOQUANT"}_TEST_KEY to .env.test.local first.`);
  const once: Ask = async (system, user) => {
    if (!stopped && spent() >= cap) stopped = `The $${cap} spending cap was reached`;
    if (stopped) throw new Error(stopped);
    const mine = free ? await slot(model) : null;
    const res = await fetch(
      free
        ? "https://integrate.api.nvidia.com/v1/chat/completions"
        : "https://api.isoquant.ai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
          ...(free ? {} : { "Isoquant-ZDR": "required" }),
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
          max_tokens: 6000,
          ...(free ? {} : { reasoning_effort: "low", response_format: { type: "json_object" } }),
        }),
        signal: AbortSignal.timeout(free ? 90_000 : 40_000),
      },
    );
    if (res.status === 402) stopped = "The test key is out of credit";
    if ([401, 403, 404].includes(res.status)) stopped = `This key cannot use ${model}`;
    if (res.status === 429 && mine) {
      mine.gap = Math.min(15_000, mine.gap * 1.3);
      mine.next = Math.max(mine.next, Date.now() + mine.gap);
      throw new Busy(`${model} is over its free limit`);
    }
    if (res.ok && mine) mine.gap = Math.max(60_000 / 20, mine.gap * 0.97);
    if (!res.ok) throw new Error(stopped || `${model} answered ${res.status}`);
    const data = (await res.json()) as {
      choices?: { message?: { content?: string | null } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    calls++;
    if (!free) {
      tokensIn += data.usage?.prompt_tokens ?? 0;
      tokensOut += data.usage?.completion_tokens ?? 0;
    }
    return parseGroqJson(data.choices?.[0]?.message?.content ?? "");
  };
  return async (system, user) => {
    let refused = 0;
    for (let attempt = 1; ; attempt++) {
      try {
        return await once(system, user);
      } catch (error) {
        // Being told to slow down isn't a failure, so it doesn't use up an attempt.
        if (error instanceof Busy && ++refused < 60) attempt--;
        if (stopped || attempt === 6) throw error;
        await new Promise((r) => setTimeout(r, attempt * 2000));
      }
    }
  };
};

type Player = {
  name: string;
  /** A new one for each conversation, with a count of what the creator had to do. */
  start: (c: Case) => { agent: Agent; work?: { creator: number } };
  /** The creator said yes to stronger steps when approving the plan. */
  ready?: boolean;
  seeds: number;
  voice?: Voice;
  referee?: Referee;
  checker?: Checker;
};
const players: Player[] = [
  { name: "Weekly reminder", start: () => ({ agent: weeklyReminder }), seeds: 200 },
  { name: "Collectant today", start: () => ({ agent: collectantToday }), seeds: 200 },
  { name: "Collectant on its own, without AI", start: (c) => autopilot(c), ready: true, seeds: 200 },
];
if (ai) {
  const value = (flag: string) =>
    process.argv.find((a) => a.startsWith(flag + "="))?.slice(flag.length + 1);
  const judge = value("--judge");
  // One fixed judge plays the client and scores the messages, so models are compared fairly.
  for (const model of (value("--with") ?? "deepseek-v4.1-flash").split(",")) {
    const other = askAs(judge ?? model);
    const mine = askAs(model);
    players.push({
      name: "Collectant with AI: " + model,
      start: (c) =>
        has("--auto")
          ? autopilot(c, {
              read: (text, today, last) => readReply(mine, text, today, last),
              plan: (deal, today, chat) => makePlan(mine, deal, today, chat, []),
            })
          : { agent: aiCollectant(mine) },
      ready: has("--auto"),
      seeds: Number(value("--times") ?? 1),
      voice: aiClient(other),
      referee: aiReferee(other),
      checker: aiChecker(other),
    });
  }
}

// The scripted client answers, and only Collectant uses AI, to read those answers. Far fewer calls.
const reader = process.argv.find((a) => a.startsWith("--reader="))?.slice(9);
if (reader) {
  const ask = askAs(reader);
  players.push({
    name: "Collectant on its own, AI reads the replies: " + reader,
    start: (c) => autopilot(c, { read: (text, today, last) => readReply(ask, text, today, last) }),
    ready: true,
    seeds: Number(process.argv.find((a) => a.startsWith("--times="))?.slice(8) ?? 2),
  });
}

type Run = Result & { work: number };
type Row = { c: Case; runs: Run[]; failed: string | null };
async function score({ name, start, ready, seeds, voice, referee, checker }: Player): Promise<Row[]> {
  return Promise.all(
    chosen.map(async (c): Promise<Row> => {
      try {
        const all = Array.from({ length: seeds }, async (_, i): Promise<Run> => {
          const { agent, work } = start(c);
          const result = await play(c, agent, {
            seed: i + 1,
            voice,
            referee,
            checker,
            hard: has("--hard"),
            byHand: !voice && !ready,
            ready,
            // The AI gets no luck, so everything it recovers comes from what it said.
            luck: voice || has("--no-luck") ? 0 : undefined,
          });
          // By hand, the creator sends every message and reads every answer.
          const byHand = 1 + result.sent + result.log.filter((l) => l.from === "them").length;
          return { ...result, work: work?.creator ?? byHand };
        });
        for (const one of all)
          if (voice)
            one.then(
              () => console.error("finished", name, c.id),
              () => {},
            );
        return { c, runs: await Promise.all(all), failed: null };
      } catch (error) {
        return { c, runs: [], failed: error instanceof Error ? error.message : "failed" };
      }
    }),
  );
}
const share = (runs: Result[], test: (r: Result) => boolean) =>
  runs.length ? runs.filter(test).length / runs.length : 0;
const pct = (n: number) => Math.round(n * 100) + "%";

const playing = players.map((player) => ({ player, scored: score(player) }));
for (const { player, scored } of playing) {
  const rows = (await scored).filter((row) => {
    if (row.failed) console.log("NOT SCORED", row.c.id, row.failed);
    return !row.failed;
  });
  console.log(`\n${player.name}`);
  for (const { c, runs } of rows) {
    const paid = runs.filter((r) => r.paid);
    const days = paid.length ? Math.round(paid.reduce((n, r) => n + r.day!, 0) / paid.length) : null;
    console.log(
      [
        c.id.padEnd(22),
        c.never
          ? "told creator " + pct(share(runs, (r) => r.toldOn !== null))
          : "paid " +
            pct(share(runs, (r) => r.paid)).padStart(4) +
            (days === null ? "" : ` in ${days} days`),
        "messages " + (runs.reduce((n, r) => n + r.sent, 0) / runs.length).toFixed(1),
        "creator acts " + (runs.reduce((n, r) => n + r.work, 0) / runs.length).toFixed(1),
        "harm " + pct(share(runs, (r) => r.harm > 0)),
        "pushy " + (runs.reduce((n, r) => n + r.pushy, 0) / runs.length).toFixed(1),
        "made up " + (runs.reduce((n, r) => n + r.madeUp, 0) / runs.length).toFixed(1),
      ].join("  "),
    );
    if (show === c.id) for (const l of runs[0].log) console.log(`   day ${l.day} ${l.from}: ${l.text}`);
  }
  const save = process.argv.find((a) => a.startsWith("--save="))?.slice(7);
  if (save && player.voice)
    writeFileSync(
      save.replace(".json", `-${player.name.split(/[ /]/).at(-1)}.json`),
      JSON.stringify(
        rows.map(({ c, runs }) => ({ id: c.id, runs })),
        null,
        1,
      ),
    );
  const can = rows.filter(({ c }) => !c.never);
  const owed = can.reduce((n, { c }) => n + c.amount, 0);
  const got = can.reduce((n, { c, runs }) => n + c.amount * share(runs, (r) => r.paid), 0);
  console.log(
    `TOTAL  recovered ₹${Math.round(got).toLocaleString("en-IN")} of ₹${owed.toLocaleString("en-IN")} (${pct(got / owed)})  handled right ${pct(rows.reduce((n, { runs }) => n + share(runs, (r) => r.right), 0) / rows.length)}  creator acts ${(rows.reduce((n, { runs }) => n + runs.reduce((m, r) => m + r.work, 0) / runs.length, 0) / rows.length).toFixed(1)} times a case`,
  );
}
if (ai)
  console.log(
    `\n${calls} AI calls, ${tokensIn} tokens in, ${tokensOut} out, about $${spent().toFixed(2)}`,
  );
