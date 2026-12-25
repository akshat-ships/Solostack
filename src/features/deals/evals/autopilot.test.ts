import { shortDate } from "../dates";
import assert from "node:assert/strict";
import { test } from "node:test";
import { daysBetween } from "../../collections/ageing";
import { remainingCash } from "../../collections/collectant-workflow";
import {
  GAP,
  MOST,
  NOTES,
  next,
  questions,
  sentStep,
  toRecord,
  type Act,
  type Asked,
  type Mail,
  type Situation,
} from "../autopilot";
import { faults, fixedPlan } from "../case-plan";
import { mustNotSend } from "../guard";
import { replay, type Entry } from "../model";
import { kinds, type Kind, type Reading } from "../reply-reading";
import { autopilot } from "../simulation/autopilot-player";
import { cases } from "../simulation/cases";
import { madeCase, practiceSeeds } from "../simulation/generate";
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
      const at: Situation = {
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
      };
      const act = next(at);
      if (act.do === "send") assert.deepEqual(mustNotSend(act, at), [], `seed ${seed}: ${act.message}`);
      if (act.do === "wait") break;
      acts.push({ on: today, act });
      if (act.do === "ask") {
        asks.push({ id: act.ask, on: today });
        continue;
      }
      mails.push({
        dir: "out",
        on: today,
        text: act.message,
        move: act.move,
        note: act.note,
        to: act.to,
      });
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
    assert.ok(out.filter((m) => !m.note).length <= MOST, why + " sent too many");
    assert.ok(out.filter((m) => m.note).length <= NOTES, why + " thanked them too often");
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
      if (m.note) {
        assert.ok(promised && m.on < promised && !over, why + " thanked them for nothing");
        assert.ok(!m.text.includes("?"), why + " asked something in a thank-you");
        assert.deepEqual(faults(m.text, m.move!, "₹45,000"), [], `${why} ${m.text}`);
        continue;
      }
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
    // Two calls, two weeks apart at least, and then the plain truth.
    const calls = asks.filter((a) => a.id === "call");
    assert.ok(calls.length <= 2, `seed ${seed} asked ${asks.map((a) => a.id)}`);
    assert.ok(!calls[1] || daysBetween(calls[0].on, calls[1].on) >= 14, `seed ${seed} called too soon`);
    assert.equal(asks.length - calls.length, 1, `seed ${seed} asked ${asks.map((a) => a.id)}`);
    assert.ok(
      asks.some((a) => a.id === "over"),
      `seed ${seed} never said it was over`,
    );
  }
});

test("a promise that is kept costs the creator nothing, and one that is broken is raised the next day", () => {
  const { asks, mails } = live(5, (_, day) =>
    // They answer once, then go quiet.
    day < plus(START, 6) ? reading("promise", { date: plus(day, 9) }) : null,
  );
  // Until the date passes nothing is asked. Then only whether the money came.
  assert.equal(asks[0].id, "arrived");
  assert.ok(asks[0].on > mails.find((m) => m.dir === "in")!.reading!.date!);
  const out = mails.filter((m) => m.dir === "out");
  assert.match(out[1].text, /^Thank you\. We’ve noted /);
  assert.ok(out[1].note);
  assert.match(out.filter((m) => !m.note)[1].text, /You had told us/);
});

test("a date is confirmed once, and the thank-you can't be used to chase", () => {
  // The same day again isn't thanked for again.
  const same = live(5, (_, day) =>
    day < plus(START, 30) ? reading("promise", { date: plus(START, 40) }) : null,
  );
  assert.equal(same.mails.filter((m) => m.note).length, 1);
  const deal = live(5, () => null).deal;
  const promise = reading("promise", { date: plus(START, 9) });
  const at: Situation = {
    deal,
    plan: fixedPlan(deal, START),
    mails: [{ dir: "in", on: START, text: "Will pay soon", reading: promise }],
    asks: [],
    set: { creator: "Asha", consent: [], papers: [] },
    today: START,
  };
  const note = (message: string) =>
    ({ do: "send", move: "ask_date", note: true, to: "Mango", message }) as const;
  const day = shortDate(plus(START, 9));
  assert.deepEqual(mustNotSend(note(`Thank you. We’ve noted ${day} for ₹45,000.`), at), []);
  assert.ok(mustNotSend(note(`Thank you for ${day}. Can you pay ₹45,000 today?`), at).length);
  assert.ok(mustNotSend({ ...note(`We’ve noted ${day} for ₹45,000.`), note: undefined }, at).length);
  assert.ok(
    mustNotSend(note(`Thank you. We’ve noted ${day} for ₹45,000.`), { ...at, mails: [] }).length,
  );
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

test("400 harder cases: most of the money comes back, with little work and no email that breaks a rule", async () => {
  let got = 0;
  let owed = 0;
  let acts = 0;
  let harm = 0;
  let told = 0;
  let lost = 0;
  for (const seed of practiceSeeds) {
    const c = madeCase(seed);
    const { agent, work, mails } = autopilot(c, { truth: c.tags });
    const r = await play(c, agent, { seed: 1, luck: 0, ready: true });
    assert.deepEqual(work.blocked, [], c.id);
    const texts = mails.filter((m) => m.dir === "out" && m.move !== "change_channel").map((m) => m.text);
    assert.equal(new Set(texts).size, texts.length, c.id + " sent the same email twice");
    if (c.never) {
      lost++;
      told += r.toldOn === null ? 0 : 1;
    } else {
      owed += c.amount;
      got += r.paid ? c.amount : 0;
    }
    acts += work.creator;
    harm += r.harm ? 1 : 0;
  }
  assert.ok(got / owed > 0.93, "recovered " + got / owed);
  assert.ok(told / lost > 0.95, "told " + told / lost);
  assert.ok(acts / 400 < 2.6, "creator acts " + acts / 400);
  assert.ok(harm / 400 < 0.02, "harm " + harm / 400);
});

/** One quiet Monday on an overdue case, where a plain message is fine. */
function calm(over: Partial<Situation> = {}): Situation {
  const today = "2026-12-28";
  const entries: Entry[] = [
    {
      on: START,
      change: {
        type: "start",
        payer: "Mango Tree Media",
        name: "the campaign",
        source: "Chat",
        offer: { fee: 4500000, scope: "Creative work", usage: "", terms: "" },
        opening: { due: "2026-11-01", blocker: "unknown" },
      },
    },
    { on: START, change: { type: "update", action: "authorize", source: "Plan approved" } },
  ];
  const deal = replay({ id: "case", entries });
  return {
    deal,
    plan: fixedPlan(deal, START),
    mails: [],
    asks: [],
    set: { creator: "Asha", consent: [], papers: ["the invoice"], email: "ritika@mango.example" },
    today,
    ...over,
  };
}
const mail = (message: string, over: Partial<Extract<Act, { do: "send" }>> = {}) => ({
  do: "send" as const,
  move: "ask_date" as const,
  to: "ritika@mango.example",
  message,
  ...over,
});
const fine = "Which exact date will ₹45,000 for the campaign be paid?";

test("the last check stops every kind of email that must not go", () => {
  assert.deepEqual(mustNotSend(mail(fine), calm()), []);
  const out = (on: string, text = "Hello"): Mail => ({ dir: "out", on, text, move: "ask_date" });
  const back = (kind: Kind, more: Partial<Mail> = {}): Mail => ({
    dir: "in",
    on: "2026-12-24",
    text: "…",
    reading: reading(kind),
    ...more,
  });
  const bad: [string, ReturnType<typeof mail>, Partial<Situation>?][] = [
    ["a wrong amount", mail("Please pay ₹54,000 now.")],
    ["law", mail("Our lawyer will write next about ₹45,000.")],
    ["shaming", mail("We will expose you if ₹45,000 isn’t paid.")],
    ["a file that isn’t there", mail("The invoice for ₹45,000 is attached.")],
    ["a day nobody mentioned", mail("You said ₹45,000 would come on 12 Dec 2026.")],
    ["a promise nobody made", mail("You had told us it would be paid.")],
    ["a count that isn’t true", mail("We’ve written several times about ₹45,000.")],
    ["thanks to someone silent", mail("Thanks for the update."), { mails: [out("2026-12-10")] }],
    ["the brand has paid", mail("They tell us their payment has been made.")],
    ["a gap to fill in", mail("Hi [name], which date will it be paid?")],
    ["the same email again", mail(fine), { mails: [out("2026-12-01", fine)] }],
    ["too soon", mail(fine), { mails: [out("2026-12-25")] }],
    ["a weekend", mail(fine), { today: "2026-12-27" }],
    ["before it’s due", mail(fine), { today: "2026-10-28" }],
    ["after a no", mail(fine), { mails: [back("refusal")] }],
    ["after a stop", mail(fine), { mails: [back("stop")] }],
    ["an unread reply", mail(fine), { mails: [back("vague", { reading: undefined })] }],
    [
      "before the promised day",
      mail(fine),
      { mails: [back("promise", { reading: reading("promise", { date: "2026-12-30" }) })] },
    ],
    ["a stranger’s address", mail(fine, { to: "someone@else.example" })],
    ["holding work without a yes", mail("New work is on hold.", { move: "hold_work" })],
    ["writing to the brand without a yes", mail("Have you paid them?", { move: "ask_brand" })],
    ["too many", mail(fine), { mails: Array.from({ length: MOST }, () => out("2026-12-01")) }],
  ];
  for (const [why, act, over] of bad) assert.notDeepEqual(mustNotSend(act, calm(over)), [], why);
});

test("the brand saying it has paid is used on the agency, and never taken as payment to the creator", () => {
  const set = {
    creator: "Asha",
    consent: ["ask_brand" as const],
    papers: ["the invoice"],
    email: "ritika@mango.example",
    brand: "pooja@nira.example",
  };
  const mails: Mail[] = [
    { dir: "out", on: "2026-12-10", text: "Hello", move: "ask_date" },
    { dir: "in", on: "2026-12-14", text: "Brand is pending", reading: reading("agency") },
    { dir: "out", on: "2026-12-21", text: "Hi", move: "ask_brand", to: set.brand },
    {
      dir: "in",
      on: "2026-12-24",
      from: "pooja@nira.example",
      text: "We have already paid the agency.",
      reading: reading("claim"),
    },
  ];
  const at = calm({ set, mails });
  const act = next(at);
  assert.equal(act.do, "send");
  if (act.do !== "send") return;
  assert.match(act.message, /We checked with the brand/);
  assert.equal(act.to, "Mango Tree Media");
  assert.deepEqual(mustNotSend(act, at), []);
  // Anything less than a plain yes is not passed on as one.
  mails[3].text = "We will pay the agency soon.";
  const other = next(at);
  assert.ok(other.do !== "send" || !/We checked with the brand/.test(other.message));
});

test("a new paper from the creator always reaches the client, however often papers were sent before", () => {
  const asked = (on: string, papers: string[]): Mail => ({
    dir: "in",
    on,
    text: "Paper pending",
    reading: reading("papers", { papers }),
  });
  let at = calm({
    today: "2026-12-07",
    set: { ...calm().set, papers: ["the invoice", "bank details"] },
  });
  const days = ["2026-12-07", "2026-12-09", "2026-12-11", "2026-12-15"];
  for (const [i, on] of days.entries()) {
    at = { ...at, today: on, mails: [...at.mails, asked(on, i === 3 ? ["PAN card"] : ["invoice"])] };
    let act = next(at);
    if (act.do === "ask") {
      assert.equal(act.ask, "papers");
      at = { ...at, asks: [...at.asks, { id: "papers", on, answer: "PAN: https://files.example/pan" }] };
      act = next(at);
    }
    assert.ok(act.do === "send" && act.move === "send_papers", `day ${on}: ${JSON.stringify(act)}`);
    assert.deepEqual(mustNotSend(act, at), []);
    at = { ...at, mails: [...at.mails, { dir: "out", on, text: act.message, move: act.move }] };
  }
  assert.match(at.mails.at(-1)!.text, /what you asked for/);
});

test("moving a date before it comes isn't counted as breaking it", () => {
  const base = live(5, () => null);
  const at = (mails: Mail[], today: string): Situation => ({
    deal: base.deal,
    plan: fixedPlan(base.deal, START),
    mails,
    asks: [{ id: "arrived", on: today, answer: "No" }],
    set: { creator: "Asha", consent: [], papers: [] },
    today,
  });
  const says = (on: number, date: number): Mail => ({
    dir: "in",
    on: plus(START, on),
    text: "Will pay",
    reading: reading("promise", { date: plus(START, date) }),
  });
  const first: Mail = { dir: "out", on: START, text: "Which date?", move: "ask_date" };
  // START is a weekday, so the day after a two-week date is one too.
  const today = plus(START, 15);
  const moved = next(at([first, says(1, 7), says(5, 14)], today));
  const broke = next(at([first, says(1, 7), says(8, 14)], today));
  assert.ok(moved.do === "send" && moved.move === "ask_date", JSON.stringify(moved));
  assert.ok(broke.do === "send" && broke.move === "contact_finance", JSON.stringify(broke));
});
