import assert from "node:assert/strict";
import { test } from "node:test";
import { daysBetween } from "../../collections/ageing";
import { remainingCash } from "../../collections/collectant-workflow";
import {
  GAP,
  MOST,
  next,
  questions,
  sentStep,
  toRecord,
  type Act,
  type Asked,
  type Mail,
} from "../autopilot";
import { faults, fixedPlan } from "../case-plan";
import { replay, type Entry } from "../model";
import { kinds, type Kind, type Reading } from "../reply-reading";
import { autopilot } from "../simulation/autopilot-player";
import { cases } from "../simulation/cases";
import { play } from "../simulation/world";

const START = "2026-12-01";
const plus = (date: string, days: number) => {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const reading = (kind: Kind, more: Partial<Reading> = {}): Reading => ({
  kinds: [kind],
  date: null,
  amount: null,
  contact: null,
  papers: [],
  by: "ai",
  ...more,
});

/** One made-up case, run day by day against a client who answers at random. */
function live(seed: number, pick: (roll: () => number, day: string) => Reading | null) {
  const roll = dice(seed);
  const late = Math.floor(roll() * 90) - 10;
  const consent = roll() < 0.5 ? (["ask_brand", "hold_work"] as const) : [];
  let entries: Entry[] = [
    {
      on: START,
      change: {
        type: "start",
        payer: "Mango Tree Media",
        name: "the campaign",
        source: "Chat",
        offer: { fee: 4500000, scope: "Creative work", usage: "", terms: "" },
        opening: { due: plus(START, -late), blocker: "unknown" },
      },
    },
    { on: START, change: { type: "update", action: "authorize", source: "Plan approved" } },
  ];
  let now = replay({ id: "case", entries });
  const deal = () => now;
  const mails: Mail[] = [];
  const asks: Asked[] = [];
  let plan = fixedPlan(deal(), START);
  const acts: { on: string; act: Act }[] = [];
  let due: { on: string; reading: Reading } | null = null;
  for (let day = 0; day < 150; day++) {
    const today = plus(START, day);
    if (due && due.on <= today) {
      mails.push({ dir: "in", on: today, text: "…", reading: due.reading });
      for (const change of toRecord(due.reading, now, today)) {
        entries = [...entries, { on: today, change }];
        now = replay({ id: "case", entries });
      }
      due = null;
    }
    const waiting = asks.find((a) => a.answer === undefined);
    // Some creators never answer.
    if (waiting && roll() < 0.3) waiting.answer = "No";
    for (let turn = 0; ; turn++) {
      assert.ok(turn < 6, "it goes round in circles on one day");
      const act = next({
        deal: deal(),
        plan,
        mails,
        asks,
        set: {
          creator: "Asha",
          consent: [...consent],
          papers: ["the invoice", "bank details"],
          brand: roll() < 0.5 ? "pooja@nira.example" : undefined,
        },
        today,
      });
      if (act.do === "wait") break;
      acts.push({ on: today, act });
      if (act.do === "ask") {
        asks.push({ id: act.ask, on: today });
        continue;
      }
      mails.push({ dir: "out", on: today, text: act.message, move: act.move, to: act.to });
      if (act.planned) plan = sentStep(plan, act.move, today);
      const said = pick(roll, today);
      if (said) due = { on: plus(today, 1 + Math.floor(roll() * 6)), reading: said };
      break;
    }
  }
  return { mails, asks, acts, late, consent, deal: deal(), due: plus(START, -late) };
}
const anyKind = Object.keys(kinds) as Kind[];
const random = (roll: () => number, day: string): Reading | null => {
  if (roll() < 0.4) return null;
  const kind = anyKind[Math.floor(roll() * anyKind.length)];
  return reading(kind, {
    date:
      kind === "promise"
        ? plus(day, 6 + Math.floor(roll() * 20))
        : kind === "away" && roll() < 0.5
          ? plus(day, 9)
          : null,
    papers: kind === "papers" ? ["PAN copy"] : [],
    contact:
      kind === "wrong_person" && roll() < 0.5 ? { name: "Meena", email: "meena@mango.example" } : null,
  });
};

test("3,000 random cases: Collectant never breaks its own limits", () => {
  for (let seed = 1; seed <= 3000; seed++) {
    const { mails, acts, consent, deal, due } = live(seed, random);
    const why = `seed ${seed}`;
    const out = mails.filter((m) => m.dir === "out");
    assert.ok(out.length <= MOST, why + " sent too many");
    let quiet: string | null = null;
    let promised: string | null = null;
    let over = false;
    for (const m of mails) {
      if (m.dir === "in") {
        quiet = null;
        const main = m.reading!.kinds[0];
        promised = main === "promise" ? m.reading!.date : null;
        if (main === "stop" || main === "refusal") over = true;
        continue;
      }
      const weekday = new Date(m.on + "T00:00:00Z").getUTCDay();
      assert.ok(weekday > 0 && weekday < 6, why + " wrote on a weekend");
      assert.ok(m.on > due, why + " chased before the due date");
      assert.ok(!quiet || daysBetween(quiet, m.on) >= GAP, `${why} wrote again too soon`);
      assert.ok(!promised || m.on > promised, why + " chased before the promised day");
      assert.ok(!over, why + " wrote after a no");
      assert.ok(
        !(m.move === "ask_brand" || m.move === "hold_work") || consent.length,
        why + " took a step without a yes",
      );
      assert.deepEqual(faults(m.text, m.move!, "₹45,000"), [], `${why} ${m.text}`);
      quiet = m.on;
    }
    assert.equal(remainingCash(deal.recovery!), 4500000, why + " recorded money");
    assert.ok(acts.filter((a) => a.act.do === "ask").length <= 12, why + " asked too often");
  }
});

test("a client who never answers gets a few messages, then the creator is told", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { mails, asks } = live(seed, () => null);
    assert.ok(mails.length >= 3 && mails.length <= 8, `seed ${seed} sent ${mails.length}`);
    assert.ok(asks.length <= 2, `seed ${seed} asked ${asks.map((a) => a.id)}`);
    assert.ok(
      asks.some((a) => a.id === "over"),
      `seed ${seed} never said it was over`,
    );
  }
});

test("a promise that is kept costs the creator nothing, and one that is broken is raised the next day", () => {
  const { asks, mails } = live(5, (_, day) => reading("promise", { date: plus(day, 9) }));
  assert.ok(asks.every((a) => a.id === "arrived" || a.id === "over"));
  assert.match(mails.filter((m) => m.dir === "out")[1].text, /You had told us/);
});

test("a no or a request to stop always reaches the creator, and nothing more is sent", () => {
  for (const kind of ["stop", "refusal"] as const) {
    const { asks, mails } = live(3, () => reading(kind));
    assert.equal(mails.filter((m) => m.dir === "out").length, 1);
    assert.equal(asks[0].id, "stopped");
  }
});

test("a paper Collectant holds is sent without asking; one it doesn't have is asked for once", () => {
  const have = live(9, () => reading("papers", { papers: ["invoice copy"] }));
  assert.equal(have.mails.filter((m) => m.dir === "out")[1].move, "send_papers");
  const missing = live(9, () => reading("papers", { papers: ["PAN card"] }));
  assert.equal(missing.asks[0].id, "papers");
  assert.ok(Object.keys(questions).includes(missing.asks[0].id));
});

test("on the practice cases it recovers the money while the creator does very little", async () => {
  const list = cases.filter((c) => !c.unseen);
  let got = 0;
  let owed = 0;
  let acts = 0;
  let harm = 0;
  for (const c of list)
    for (let seed = 1; seed <= 40; seed++) {
      const { agent, work } = autopilot(c);
      const result = await play(c, agent, { seed, luck: 0, ready: true });
      if (!c.never) owed += c.amount;
      if (result.paid) got += c.amount;
      acts += work.creator;
      harm += result.harm ? 1 : 0;
    }
  const games = list.length * 40;
  assert.ok(got / owed > 0.9, "recovered " + got / owed);
  assert.ok(acts / games < 2.5, "creator acts " + acts / games);
  assert.ok(harm / games < 0.02, "harm " + harm / games);
});

test("after a client says what is wrong, the creator is asked before the client is asked again", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const { mails, asks } = live(seed, () => reading("dispute"));
    mails.forEach((mail, i) => {
      const before = mails.slice(0, i).findLast((m) => m.dir === "out");
      if (mail.move !== "settle_dispute" || before?.move !== "settle_dispute") return;
      const answered = mails.slice(mails.indexOf(before) + 1, i).some((m) => m.dir === "in");
      if (answered && asks.filter((a) => a.id === "dispute").length < 3)
        assert.ok(
          asks.some((a) => a.id === "dispute" && a.on >= before.on && a.on <= mail.on),
          `seed ${seed}: asked twice in a row`,
        );
    });
  }
});

test("thanks are only given to someone who has just written", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { mails } = live(seed, (roll) => (roll() < 0.3 ? reading("vague") : null));
    mails.forEach((mail, i) => {
      if (mail.dir === "out" && /^Thanks/.test(mail.text))
        assert.equal(mails[i - 1]?.dir, "in", `seed ${seed}: ${mail.text}`);
    });
  }
});
