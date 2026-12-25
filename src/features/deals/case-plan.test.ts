import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  agreed,
  canPlan,
  faults,
  fixedPlan,
  LAST_DATE,
  markSent,
  nextStep,
  outOfDate,
  planFacts,
  planSchema,
  settle,
  wording,
} from "./case-plan";
import { makePlan } from "./make-plan";
import { replay, type Change, type Deal, type Entry } from "./model";
import { readPlans, writePlan } from "./plan-store";
import { collectantWork } from "./agent-work";
import { caseStory } from "./story";
import { canCopyDraft, writeDeal } from "./repository";
import { deal as dealId, indiaDay, org, other, prepareDatabase, user } from "./testing/fixture";
import { testClient } from "./testing/transport";

const today = "2026-12-22"; // A Tuesday.
const start: Change = {
  type: "start",
  payer: "Aster House",
  name: "Winter launch",
  source: "Chat",
  opening: { due: "2026-12-10", blocker: "approval_pending" },
  offer: { fee: 3500000, scope: "Two reels", usage: "", terms: "" },
};
const make = (...more: Change[]): Deal =>
  replay({ id: "one", entries: [start, ...more].map((change) => ({ on: today, change })) as Entry[] });
const step = (move: string, message: string, after_days = 5) =>
  ({ move, to: "Ritika", after_days, message }) as never;
const good = {
  why: "Nobody has approved it yet.",
  steps: [
    step("ask_who", "Hi, who approves the ₹35,000 for the two reels?", 0),
    step("contact_finance", "Hello, ₹35,000 was due on 10 December. Is it in your system?", 1),
    step("change_channel", "Hi, calling about the ₹35,000. Which date will it be paid?", 40),
    step("final_date", `Please pay the ₹35,000 by ${LAST_DATE}.`),
  ],
};

test("a plan keeps its distance: four days at least, no weekends, one late last date", () => {
  const plan = settle(good, make(), today, [])!;
  const days = plan.steps.map((s) => s.on);
  assert.deepEqual(days, ["2026-12-22", "2026-12-28", "2027-01-11", "2027-01-18"]);
  assert.equal(wording(plan.steps[3]), "Please pay the ₹35,000 by 25 Jan 2027.");
  // A last date before three real tries is dropped, and so is a second one.
  const hasty = settle(
    {
      ...good,
      steps: [good.steps[3], good.steps[0], good.steps[1], good.steps[2], good.steps[3], good.steps[3]],
    },
    make(),
    today,
    [],
  )!;
  assert.deepEqual(
    hasty.steps.map((s) => s.move),
    ["ask_who", "contact_finance", "change_channel", "final_date"],
  );
  // One usable message isn't a plan.
  assert.equal(settle({ ...good, steps: [good.steps[0]] }, make(), today, []), null);
});

test("a new plan remembers what was already sent, and doesn't write again the same day", () => {
  const sent = markSent(settle(good, make(), today, [])!, today).steps.slice(0, 1);
  const plan = settle(good, make(), today, sent)!;
  assert.equal(plan.steps[0].state, "sent");
  assert.equal(nextStep(plan)!.on, "2026-12-28");
});

test("a message sent late moves the rest by as much", () => {
  const plan = settle(good, make(), today, [])!;
  const late = markSent(plan, "2026-12-24");
  assert.equal(late.steps[0].on, "2026-12-24");
  assert.equal(late.steps[1].on, "2026-12-30");
  assert.equal(nextStep(late)!.move, "contact_finance");
});

test("steps that could upset the client need their own yes", () => {
  const plan = settle(
    { ...good, steps: [good.steps[0], step("ask_brand", "Hi, have you paid Aster House?")] },
    make(),
    today,
    [],
  )!;
  assert.equal(agreed(plan, [])!.steps.length, 1);
  assert.equal(agreed(plan, ["ask_brand"])!.steps.length, 2);
  assert.equal(agreed({ ...plan, steps: [plan.steps[1]] }, []), null);
});

test("fixed limits catch gaps, legal words, attachments and wrong amounts", () => {
  const facts = planFacts(make(), today, "", []);
  assert.deepEqual(faults("Hi, when will the ₹35,000 be paid?", "ask_date", facts), []);
  assert.deepEqual(faults(`Pay by ${LAST_DATE}`, "final_date", facts), []);
  for (const bad of [
    "Hi [name], any update?",
    "I will take legal action.",
    "Invoice attached.",
    "You owe me Rs 53,000.",
  ])
    assert.equal(faults(bad, "ask_date", facts).length, 1, bad);
  assert.deepEqual(faults("Pay ₹15,000 now and ₹20,000 later?", "offer_parts", facts), []);
});

test("money that is held, promised, disputed or not due yet gets no plan", () => {
  assert.equal(canPlan(make(), today, false), true);
  assert.equal(canPlan(make(), today, true), false);
  assert.equal(canPlan(make(), "2026-12-10", false), false);
  const hold: Change[] = [
    { type: "update", action: "claim", source: "Reply" },
    { type: "update", action: "promise", amount: 3500000, date: "2026-12-30", source: "Reply" },
    { type: "update", action: "dispute", source: "Reply" },
    { type: "update", action: "object", source: "Reply" },
    { type: "update", action: "refusal", amount: 3500000, source: "Reply" },
  ];
  for (const change of hold) assert.equal(canPlan(make(change), today, false), false);
});

test("a part payment or a missed promise makes the plan out of date; sending doesn't", () => {
  const yes: Change = { type: "update", action: "authorize", source: "Plan" };
  const plan = fixedPlan(make(), today);
  const sent: Change = { type: "update", action: "sent", source: "Plan" };
  assert.equal(outOfDate(plan, make(yes, sent)), false);
  assert.equal(
    outOfDate(plan, make({ type: "update", action: "receipt", amount: 1000000, source: "Bank" })),
    true,
  );
  assert.equal(
    outOfDate(
      plan,
      make({ type: "update", action: "promise", amount: 3500000, date: "2026-12-23", source: "Chat" }),
    ),
    true,
  );
});

test("Collectant tells the same story as the plan", () => {
  const d = make();
  const plan = fixedPlan(d, today);
  const approved = (p = plan) => ({ one: { plan: p, status: "approved" as const, revision: 1 } });
  assert.equal(caseStory(d, today, null, {}).cta, "Make the plan");
  assert.equal(caseStory(d, today, null, approved()).cta, "Send it");
  const later = caseStory(d, today, null, approved(markSent(plan, today)));
  assert.equal(later.lane, "working");
  assert.ok(
    collectantWork(d, today, null, approved(markSent(plan, today))).some(
      (s) => s.title === "1 of 5 messages sent",
    ),
  );
  // Stopped, held or without the plans table, nothing claims a plan is running.
  assert.equal(
    caseStory(d, today, null, { one: { ...approved().one, status: "stopped" } }).cta,
    "Make the plan",
  );
  assert.equal(caseStory(d, today, "Matching invoice.", approved()).cta === "Send it", false);
  assert.deepEqual(caseStory(d, today, null, null), caseStory(d, today));
});

test("the plan without AI is complete, clean and starts with the known blocker", () => {
  for (const blocker of [
    "unknown",
    "approval_pending",
    "missing_document",
    "agency_dependency",
    "cash_shortfall",
    "unresponsive",
  ] as const) {
    const d = replay({
      id: "one",
      entries: [{ on: today, change: { ...start, opening: { due: "2026-12-10", blocker } } }] as Entry[],
    });
    const plan = planSchema.parse(fixedPlan(d, today));
    // Only an agency that waits for its brand gets the step that asks the brand.
    const agency = blocker === "agency_dependency";
    assert.equal(plan.steps.length, agency ? 6 : 5);
    assert.equal(plan.steps.filter((s) => s.move === "ask_brand").length, agency ? 1 : 0);
    for (const s of plan.steps)
      assert.deepEqual(faults(s.message, s.move, planFacts(d, today, "", [])), [], s.message);
  }
});

test("a made-up claim is rewritten once, and left out if it is still there", async () => {
  const clean = { made_up: [] };
  const wrong = { made_up: [{ step: 2, what: "They never said that" }] };
  const run = (...answers: unknown[]) => {
    let n = 0;
    return makePlan(async () => answers[n++] ?? null, make(), today, "", []).then((plan) => ({
      plan,
      n,
    }));
  };
  const first = await run(good, clean);
  assert.deepEqual([first.n, first.plan.steps.length, first.plan.checked], [2, 4, true]);
  const fixed = await run(good, wrong, good, clean);
  assert.deepEqual([fixed.n, fixed.plan.steps.length], [4, 4]);
  const still = await run(good, wrong, good, wrong);
  assert.deepEqual(
    still.plan.steps.map((s) => s.move),
    ["ask_who", "change_channel", "final_date"],
  );
  // No second read means the creator is told, and no answer at all means the fixed plan.
  assert.equal((await run(good, null)).plan.checked, false);
  assert.equal((await run(null)).plan.by, "rules");
});

test("plans are private, saved over the version on screen, and gone with their case", async () => {
  const db = new PGlite();
  try {
    await prepareDatabase(db);
    const day = await indiaDay(db);
    const scope = { organization_id: org, actor_id: user };
    const { client, errors } = testClient(db, scope);
    const entry = {
      on: day,
      change: { ...start, opening: { due: "2026-01-10", blocker: "unknown" } },
    } as Entry;
    const none = async () => [];
    const plan = fixedPlan(replay({ id: dealId, entries: [entry] }), day);
    // A plan needs a case of the same person.
    assert.equal(await writePlan(client, scope, dealId, 0, plan, "approved"), null);
    errors.length = 0;
    assert.equal(await writeDeal(client, scope, dealId, 0, entry, day, none), true);
    assert.equal(await writePlan(client, scope, dealId, 0, plan, "approved"), 1);
    assert.equal(await writePlan(client, scope, dealId, 0, plan, "approved"), null);
    assert.equal(await writePlan(client, scope, dealId, 1, markSent(plan, day), "approved"), 2);
    assert.equal(await writePlan(client, scope, dealId, 1, plan, "stopped"), null);
    const mine = await readPlans(client, scope);
    assert.equal(mine![dealId].revision, 2);
    assert.equal(mine![dealId].plan.steps[0].state, "sent");
    const theirs = { organization_id: org, actor_id: other };
    assert.deepEqual(await readPlans(testClient(db, theirs).client, scope), {});
    // The plan's message can be copied once the contact is confirmed, even right after a request.
    assert.equal(await canCopyDraft(client, scope, dealId, 1, day, none), false);
    const yes = { on: day, change: { type: "update", action: "authorize", source: "Plan" } } as Entry;
    const sent = { on: day, change: { type: "update", action: "sent", source: "Plan" } } as Entry;
    assert.equal(await writeDeal(client, scope, dealId, 1, yes, day, none), true);
    assert.equal(await writeDeal(client, scope, dealId, 2, sent, day, none), true);
    assert.equal(await canCopyDraft(client, scope, dealId, 3, day, none), true);
    await db.query("delete from deal_records");
    assert.deepEqual(await readPlans(client, scope), {});
    assert.deepEqual(errors, []);
  } finally {
    await db.close();
  }
});
