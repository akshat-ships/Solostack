import { autopilot } from "../simulation/autopilot-player";
import { madeCase, practiceSeeds, sealedSeeds } from "../simulation/generate";
import { play } from "../simulation/world";

/** npm run eval:cases -- [--sealed] [--rules] [--show=12]. --rules reads replies without AI. */
const has = (flag: string) => process.argv.includes(flag);
const show = process.argv.find((a) => a.startsWith("--show="))?.slice(7);
type Tally = { n: number; paid: number; acts: number; sent: number; harm: number; days: number };
const byKind = new Map<string, Tally>();
let owed = 0;
let got = 0;
let told = 0;
let lost = 0;
for (const seed of show ? [Number(show)] : has("--sealed") ? sealedSeeds : practiceSeeds)
  for (let run = 1; run <= (show ? 1 : 5); run++) {
    const c = madeCase(seed);
    const { agent, work } = autopilot(c, has("--rules") ? {} : { truth: c.tags });
    const r = await play(c, agent, { seed: run, luck: 0, ready: true, hard: has("--hard") });
    const t = byKind.get(c.kind) ?? { n: 0, paid: 0, acts: 0, sent: 0, harm: 0, days: 0 };
    t.n++;
    t.acts += work.creator;
    t.sent += r.sent;
    t.harm += r.harm > 0 ? 1 : 0;
    if (c.never) {
      lost++;
      if (r.toldOn !== null) {
        told++;
        t.paid++;
      }
    } else {
      owed += c.amount;
      if (r.paid) {
        got += c.amount;
        t.paid++;
        t.days += r.day!;
      }
    }
    byKind.set(c.kind, t);
    if (show) for (const l of r.log) console.log(`day ${l.day} ${l.from}: ${l.text}`);
    if (show) console.log(c.kind, JSON.stringify(c.locks), r.paid ? "PAID" : "NOT PAID", r.harm);
  }
const pct = (a: number, b: number) => Math.round((a / Math.max(1, b)) * 100) + "%";
const all = [...byKind.values()];
const sum = (f: (t: Tally) => number) => all.reduce((n, t) => n + f(t), 0);
if (!has("--sealed"))
  for (const [kind, t] of [...byKind].sort((a, b) => a[1].paid / a[1].n - b[1].paid / b[1].n))
    console.log(
      `${pct(t.paid, t.n).padStart(4)}  ${kind.padEnd(42)} messages ${(t.sent / t.n).toFixed(1)}  creator ${(t.acts / t.n).toFixed(1)}  harm ${pct(t.harm, t.n)}`,
    );
console.log(
  `TOTAL recovered ${pct(got, owed)} of the money, told the creator about ${pct(told, lost)} of the hopeless ones, creator acts ${(sum((t) => t.acts) / sum((t) => t.n)).toFixed(1)}, harm ${pct(
    sum((t) => t.harm),
    sum((t) => t.n),
  )}, ${(sum((t) => t.days) / sum((t) => (t.days ? t.paid : 0))).toFixed(0)} days`,
);
