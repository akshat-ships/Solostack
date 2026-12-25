import { writeFileSync } from "node:fs";
import { parseGroqJson } from "@/features/ai-workflows/groq";
import { aiChecker, aiClient, aiCollectant, aiReferee, type Ask } from "./ai-players";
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
const ask: Ask = async (system, user) => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await once(system, user);
    } catch (error) {
      if (stopped || attempt === 4) throw error;
      await new Promise((r) => setTimeout(r, attempt * 2000));
    }
  }
};
const once: Ask = async (system, user) => {
  if (!stopped && spent() >= cap) stopped = `The $${cap} spending cap was reached`;
  if (stopped) throw new Error(stopped);
  const res = await fetch("https://api.isoquant.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.ISOQUANT_TEST_KEY,
      "Content-Type": "application/json",
      "Isoquant-ZDR": "required",
    },
    body: JSON.stringify({
      model: "deepseek-v4.1-flash",
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      max_tokens: 6000,
      reasoning_effort: "low",
      response_format: { type: "json_object" },
    }),
    signal: AbortSignal.timeout(40_000),
  });
  if (res.status === 402) stopped = "Isoquant is out of credit";
  if (!res.ok) throw new Error(stopped || "Isoquant answered " + res.status);
  const data = (await res.json()) as {
    choices?: { message?: { content?: string | null } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  calls++;
  tokensIn += data.usage?.prompt_tokens ?? 0;
  tokensOut += data.usage?.completion_tokens ?? 0;
  return parseGroqJson(data.choices?.[0]?.message?.content ?? "");
};

type Player = {
  name: string;
  agent: Agent;
  seeds: number;
  voice?: Voice;
  referee?: Referee;
  checker?: Checker;
};
const players: Player[] = [
  { name: "Weekly reminder", agent: weeklyReminder, seeds: 200 },
  { name: "Collectant today", agent: collectantToday, seeds: 200 },
];
if (ai) {
  if (!process.env.ISOQUANT_TEST_KEY) throw new Error("Add ISOQUANT_TEST_KEY to .env.test.local first.");
  players.push({
    name: "Collectant with AI",
    agent: aiCollectant(ask),
    seeds: Number(process.argv.find((a) => a.startsWith("--times="))?.slice(8) ?? 1),
    voice: aiClient(ask),
    referee: aiReferee(ask),
    checker: aiChecker(ask),
  });
}

type Row = { c: Case; runs: Result[]; failed: string | null };
async function score({ agent, seeds, voice, referee, checker }: Player): Promise<Row[]> {
  return Promise.all(
    chosen.map(async (c): Promise<Row> => {
      try {
        const all = Array.from({ length: seeds }, (_, i) =>
          play(c, agent, {
            seed: i + 1,
            voice,
            referee,
            checker,
            hard: has("--hard"),
            byHand: !voice,
            // The AI gets no luck, so everything it recovers comes from what it said.
            luck: voice ? 0 : undefined,
          }),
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

for (const player of players) {
  const rows = (await score(player)).filter((row) => {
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
      save,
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
    `TOTAL  recovered ₹${Math.round(got).toLocaleString("en-IN")} of ₹${owed.toLocaleString("en-IN")} (${pct(got / owed)})  handled right ${pct(rows.reduce((n, { runs }) => n + share(runs, (r) => r.right), 0) / rows.length)}`,
  );
}
if (ai)
  console.log(
    `\n${calls} AI calls, ${tokensIn} tokens in, ${tokensOut} out, about $${spent().toFixed(2)}`,
  );
