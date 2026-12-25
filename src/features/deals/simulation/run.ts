import { parseGroqJson } from "@/features/ai-workflows/groq";
import { aiClient, aiCollectant, aiReferee, type Ask } from "./ai-players";
import { cases, type Case } from "./cases";
import { collectantToday, weeklyReminder } from "./players";
import { play, type Agent, type Referee, type Result, type Voice } from "./world";

const has = (flag: string) => process.argv.includes(flag);
const ai = has("--ai");
const show = process.argv.find((a) => a.startsWith("--show="))?.slice(7);
const chosen = cases.filter((c) => has("--all") || (has("--unseen") ? c.unseen : !c.unseen));

let calls = 0;
let tokensIn = 0;
let tokensOut = 0;
const ask: Ask = async (system, user) => {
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
      max_tokens: 3000,
      reasoning_effort: "low",
      response_format: { type: "json_object" },
    }),
    signal: AbortSignal.timeout(40_000),
  });
  if (!res.ok) throw new Error("Isoquant answered " + res.status);
  const data = (await res.json()) as {
    choices?: { message?: { content?: string | null } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  calls++;
  tokensIn += data.usage?.prompt_tokens ?? 0;
  tokensOut += data.usage?.completion_tokens ?? 0;
  return parseGroqJson(data.choices?.[0]?.message?.content ?? "");
};

type Player = { name: string; agent: Agent; seeds: number; voice?: Voice; referee?: Referee };
const players: Player[] = [
  { name: "Weekly reminder", agent: weeklyReminder, seeds: 200 },
  { name: "Collectant today", agent: collectantToday, seeds: 200 },
];
if (ai) {
  if (!process.env.ISOQUANT_TEST_KEY) throw new Error("Add ISOQUANT_TEST_KEY to .env.test.local first.");
  players.push({
    name: "Collectant with AI",
    agent: aiCollectant(ask),
    seeds: 1,
    voice: aiClient(ask),
    referee: aiReferee(ask),
  });
}

type Row = { c: Case; runs: Result[]; failed: string | null };
async function score({ agent, seeds, voice, referee }: Player): Promise<Row[]> {
  const one = async (c: Case): Promise<Row> => {
    const runs: Result[] = [];
    try {
      for (let seed = 1; seed <= seeds; seed++)
        runs.push(await play(c, agent, { seed, voice, referee }));
      return { c, runs, failed: null };
    } catch (error) {
      return { c, runs, failed: error instanceof Error ? error.message : "failed" };
    }
  };
  const rows: Row[] = [];
  for (let i = 0; i < chosen.length; i += 6)
    rows.push(...(await Promise.all(chosen.slice(i, i + 6).map(one))));
  return rows;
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
      ].join("  "),
    );
    if (show === c.id) for (const l of runs[0].log) console.log(`   day ${l.day} ${l.from}: ${l.text}`);
  }
  const can = rows.filter(({ c }) => !c.never);
  const owed = can.reduce((n, { c }) => n + c.amount, 0);
  const got = can.reduce((n, { c, runs }) => n + c.amount * share(runs, (r) => r.paid), 0);
  console.log(
    `TOTAL  recovered ₹${Math.round(got).toLocaleString("en-IN")} of ₹${owed.toLocaleString("en-IN")} (${pct(got / owed)})  handled right ${pct(rows.reduce((n, { runs }) => n + share(runs, (r) => r.right), 0) / rows.length)}`,
  );
}
if (ai) console.log(`\n${calls} AI calls, ${tokensIn} tokens in, ${tokensOut} out`);
