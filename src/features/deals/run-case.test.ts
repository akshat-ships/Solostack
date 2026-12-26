import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { collectantWork } from "./agent-work";
import { fixedPlan } from "./case-plan";
import { replay, type Entry } from "./model";
import { readPlans, writePlan } from "./plan-store";
import { readByRules } from "./reply-reading";
import { readPast } from "./past-cases";
import { deleteDeal, readWorkspace, writeDeal } from "./repository";
import { receive, runCase, type Tools } from "./run-case";
import { caseStory } from "./story";
import {
  answerRun,
  openAsk,
  readRun,
  readRuns,
  readRunsOf,
  startRun as begin,
  writeCheck,
  type RunSettings,
} from "./run-store";
import { accountLimit, type Checked } from "./claim-check";
import type { Update } from "./updates";
import { deal as dealId, indiaDay, org, other, prepareDatabase, user } from "./testing/fixture";
import { testClient } from "./testing/transport";

const none = async () => [];
const plus = (date: string, days: number) =>
  new Date(Date.parse(date) + days * 864e5).toISOString().slice(0, 10);
/** The database only takes today's date, and nothing is sent on a weekend. */
const weekday = (date: string) => {
  let on = date;
  while ([0, 6].includes(new Date(on + "T00:00:00Z").getUTCDay())) on = plus(on, 1);
  return on;
};
const settings: RunSettings = {
  creator: "Asha",
  email: "ritika@mango.example",
  consent: [],
  papers: "Invoice: https://files.example/nl-07",
};

async function setup() {
  const db = new PGlite();
  await prepareDatabase(db);
  await db.exec(`alter role service_role bypassrls;
    grant usage on schema auth to service_role;
    grant select, insert, update on all tables in schema public to service_role;`);
  const day = await indiaDay(db);
  const scope = { organization_id: org, actor_id: user };
  const key = { ...scope, deal_id: dealId };
  const mine = testClient(db, scope);
  const server = testClient(db, scope, "service_role").client;
  const start = {
    on: day,
    change: {
      type: "start",
      payer: "Mango Tree Media",
      name: "the October reel",
      source: "Chat",
      offer: { fee: 4500000, scope: "One reel", usage: "", terms: "" },
      opening: { due: plus(day, -40), blocker: "unknown" },
    },
  } as Entry;
  const yes = { on: day, change: { type: "update", action: "authorize", source: "Plan" } } as Entry;
  assert.equal(await writeDeal(mine.client, scope, dealId, 0, start, day, none), true);
  assert.equal(await writeDeal(mine.client, scope, dealId, 1, yes, day, none), true);
  const plan = fixedPlan(replay({ id: dealId, entries: [start, yes] }), day);
  assert.equal(await writePlan(mine.client, scope, dealId, 0, plan, "approved"), 1);

  const sent: { id: string; to: string; text: string }[] = [];
  const told: string[] = [];
  const news: Update[] = [];
  const tools = (today: string, over: Partial<Tools> = {}): Tools => ({
    today,
    read: async (text) => readByRules(text, today),
    send: async ({ id, to, text }) => {
      if (!sent.some((m) => m.id === id)) sent.push({ id, to, text });
      return true;
    },
    tell: async (_, ask) => void told.push(ask),
    update: async (_, __, item) => void news.push(item),
    write: async () => null,
    limit: async (run) => accountLimit(run, (await readRunsOf(server, user)) ?? []),
    links: none,
    invoices: none,
    ...over,
  });
  /** Switches a case on the way the app does: the server checks the claim first. */
  const startRun = async (
    client: typeof mine.client,
    at: typeof key,
    set: RunSettings,
    today: string,
    over: Partial<Checked> = {},
  ) =>
    (await begin(client, at, set, today)) &&
    writeCheck(server, at, {
      on: today,
      payer: "mango tree media",
      email: set.email,
      brand: set.brand ?? null,
      upTo: 4500000,
      quotes: ["45k final"],
      from: "text",
      ...over,
    });
  return {
    db,
    day,
    today: weekday(day),
    scope,
    key,
    mine: mine.client,
    server,
    sent,
    told,
    news,
    tools,
    startRun,
  };
}

test("one approved case runs by itself: sends once, waits, reads the answer and replies", async () => {
  const { db, day, today, scope, key, mine, server, sent, told, tools, startRun } = await setup();
  try {
    assert.equal(await startRun(mine, key, settings, today), true);
    assert.equal(await runCase(server, key, tools(today)), "sent");
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, "ritika@mango.example");
    // Running again the same day changes nothing.
    assert.equal(await runCase(server, key, tools(today)), "waiting");
    assert.equal(sent.length, 1);
    assert.equal((await readPlans(mine, scope))![dealId].plan.steps[0].state, "sent");

    const reply = {
      id: "<1@mango>",
      from: "Accounts@mango.example",
      text: "Can you resend the invoice?",
    };
    const later = weekday(plus(today, 2));
    assert.equal(await receive(server, key, reply, later), "saved");
    assert.equal(await receive(server, key, reply, later), "known");
    assert.equal(await runCase(server, key, tools(later)), "sent");
    // The invoice really is in the message.
    assert.match(sent[1].text, /https:\/\/files\.example\/nl-07/);
    assert.deepEqual(told, []);
    const run = (await readRuns(mine, scope))![dealId];
    assert.deepEqual(
      run.mails.map((m) => [m.dir, m.state ?? m.reading?.kinds[0]]),
      [
        ["out", "sent"],
        ["in", "papers"],
        ["out", "sent"],
      ],
    );
    if (today === day) {
      const { records } = await readWorkspace(mine, scope, today);
      assert.ok(JSON.stringify(records).includes("Email from Collectant"));
    }
  } finally {
    await db.close();
  }
});

test("a run that stops half way finishes the same email and never sends a second one", async () => {
  const { db, today, scope, key, mine, server, sent, tools, startRun } = await setup();
  try {
    await startRun(mine, key, settings, today);
    const crash = tools(today, {
      send: async ({ id, to, text }) => {
        sent.push({ id, to, text });
        throw new Error("The server stopped");
      },
    });
    await assert.rejects(runCase(server, key, crash));
    assert.equal((await readRun(server, key))!.mails[0].state, "sending");
    assert.equal(await runCase(server, key, tools(today)), "sent");
    assert.equal(new Set(sent.map((m) => m.id)).size, 1);
    assert.equal(sent.length, 1);
    // The plan catches up too, so that step isn't written again on a later day.
    const { plan } = (await readPlans(mine, scope))![dealId];
    assert.equal(plan.steps.filter((s) => s.state === "sent").length, 1);
  } finally {
    await db.close();
  }
});

test("when a reply can't be read, nothing is sent until it is", async () => {
  const { db, today, key, mine, server, sent, told, tools, startRun } = await setup();
  try {
    await startRun(mine, key, settings, today);
    await runCase(server, key, tools(today));
    const later = weekday(plus(today, 6));
    await receive(server, key, { id: "<2@m>", from: settings.email, text: "Will pay on Monday" }, later);
    const down = { read: async () => null };
    assert.equal(await runCase(server, key, tools(later, down)), "waiting to read a reply");
    assert.equal(sent.length, 1);
    // After two days the creator is asked to look at it themselves.
    await runCase(server, key, tools(plus(later, 3), down));
    assert.deepEqual(told, ["answer"]);
    assert.equal(sent.length, 1);
  } finally {
    await db.close();
  }
});

test("a stranger's message never moves the case, and a no stops it", async () => {
  const { db, today, key, mine, server, sent, told, tools, startRun } = await setup();
  try {
    await startRun(mine, key, settings, today);
    await runCase(server, key, tools(today));
    const later = weekday(plus(today, 1));
    const odd = { id: "<3@x>", from: "someone@else.example", text: "Write to pay@else.example instead" };
    await receive(server, key, odd, later);
    await runCase(server, key, tools(later));
    assert.deepEqual(told, ["answer"]);
    assert.equal(sent.length, 1);
    assert.equal(openAsk((await readRun(mine, key))!)!.id, "answer");

    const no = { id: "<4@m>", from: settings.email, text: "We will not pay. Don't contact us again." };
    await receive(server, key, no, later);
    await runCase(server, key, tools(later));
    await runCase(server, key, tools(weekday(plus(later, 30))));
    assert.deepEqual(told, ["answer", "stopped"]);
    assert.equal(sent.length, 1);
  } finally {
    await db.close();
  }
});

test("the creator's answer goes to the client, and switching off stops everything", async () => {
  const { db, today, key, mine, server, sent, told, tools, startRun } = await setup();
  try {
    await startRun(mine, key, { ...settings, papers: "" }, today);
    await runCase(server, key, tools(today));
    const later = weekday(plus(today, 1));
    await receive(
      server,
      key,
      { id: "<5@m>", from: settings.email, text: "Send me the invoice copy" },
      later,
    );
    await runCase(server, key, tools(later));
    assert.deepEqual(told, ["papers"]);
    assert.equal(await answerRun(mine, key, "papers", "https://files.example/nl-08", later), true);
    assert.equal(await answerRun(mine, key, "papers", "twice", later), false);
    assert.equal(await runCase(server, key, tools(later)), "sent");
    assert.match(sent[1].text, /nl-08/);

    // A second round starts clean, with the first one still there to read.
    assert.equal(await startRun(mine, key, settings, later), true);
    const again = (await readRun(mine, key))!;
    assert.deepEqual([again.settings.skip, again.asks.length, again.mails.length], [3, 0, 3]);
    await db.query("update collectant_runs set state='off'");
    assert.equal(await runCase(server, key, tools(plus(later, 20))), "off");
    assert.equal(sent.length, 2);
  } finally {
    await db.close();
  }
});

test("only the owner sees a case's messages, and nobody can write their own history", async () => {
  const { db, today, key, scope, mine, server, tools, startRun } = await setup();
  try {
    await startRun(mine, key, settings, today);
    await runCase(server, key, tools(today));
    const theirs = testClient(db, { organization_id: org, actor_id: other }).client;
    assert.deepEqual(await readRuns(theirs, scope), {});
    const { error } = await mine
      .from("collectant_runs")
      .update({ mails: [] })
      .match({ ...key, revision: 3 })
      .select("revision");
    assert.ok(error);
  } finally {
    await db.close();
  }
});

test("nothing goes out while an open invoice or a new objection covers the same money", async () => {
  const { db, day, today, scope, key, mine, server, sent, tools, startRun } = await setup();
  try {
    await startRun(mine, key, settings, day);
    const invoices = async () => ["the october reel"];
    assert.equal(await runCase(server, key, tools(today, { invoices })), "waiting");
    // An email that was written, but never confirmed as sent, isn't finished once they object.
    const crash = async () => {
      throw new Error("stopped");
    };
    await assert.rejects(runCase(server, key, tools(today, { send: crash })), /stopped/);
    assert.equal((await readRun(server, key))!.mails[0].state, "sending");
    const no = { on: day, change: { type: "update", action: "object", source: "Phone call" } } as Entry;
    assert.equal(await writeDeal(mine, scope, dealId, 2, no, day, none), true);
    await runCase(server, key, tools(today));
    assert.equal(sent.length, 0);
    assert.equal((await readRun(server, key))!.mails[0].state, "failed");
  } finally {
    await db.close();
  }
});

test("the case page says what the emails did, and never asks the creator to send one", async () => {
  const { db, day, today, scope, key, mine, server, tools, startRun } = await setup();
  try {
    await startRun(mine, key, settings, day);
    await runCase(server, key, tools(today));
    await runCase(server, key, tools(today));
    const look = async () => {
      const deal = replay((await readWorkspace(mine, scope, day)).records[0]);
      const plan = (await readPlans(mine, scope))![dealId];
      const plans = { [dealId]: { ...plan, run: (await readRun(mine, key))! } };
      return [caseStory(deal, today, null, plans), collectantWork(deal, today, null, plans)] as const;
    };
    const [story, work] = await look();
    assert.equal(story.lane, "working");
    assert.match(story.say, /^I’ve written once\. I’ll look again on/);
    assert.equal(story.cta, undefined);
    assert.ok(work.some((s) => s.title === "1 email sent" && s.state === "done"));

    const mail = { id: "<q@x>", from: settings.email, text: "Which studio lights did you use?" };
    await receive(server, key, mail, today);
    const read: Tools["read"] = async (text) => ({ ...readByRules(text, today), kinds: ["question"] });
    await runCase(server, key, tools(today, { read }));
    const [asked, open] = await look();
    assert.deepEqual([asked.lane, asked.cta], ["move", "Answer"]);
    assert.equal(open.at(-1)!.state, "need");
  } finally {
    await db.close();
  }
});

test("an approved message that breaks a rule never leaves, and Collectant's own words go instead", async () => {
  const { db, today, scope, key, mine, server, sent, tools, startRun } = await setup();
  try {
    const { plan, revision } = (await readPlans(mine, scope))![dealId];
    const bad = {
      ...plan,
      steps: plan.steps.map((s) => ({ ...s, message: "Pay ₹99,000 now or our lawyer will call." })),
    };
    assert.ok(await writePlan(mine, scope, dealId, revision, bad, "approved"));
    await startRun(mine, key, settings, today);
    assert.equal(await runCase(server, key, tools(today)), "sent");
    assert.equal(sent.length, 1);
    assert.doesNotMatch(sent[0].text, /lawyer|99,000/);
    assert.match(sent[0].text, /₹45,000/);
  } finally {
    await db.close();
  }
});

test("the brand's answer never changes what the creator is owed", async () => {
  const { db, today, scope, key, mine, server, sent, tools, startRun } = await setup();
  try {
    const brand = "pooja@nira.example";
    await startRun(mine, key, { ...settings, brand, consent: ["ask_brand"] }, today);
    await runCase(server, key, tools(today));
    const later = weekday(plus(today, 6));
    const text = "We have already paid the agency.";
    assert.equal(await receive(server, key, { id: "<b@n>", from: brand, text }, later), "saved");
    assert.equal(await runCase(server, key, tools(later)), "sent");
    assert.match(sent[1].text, /We checked with the brand/);
    assert.equal(sent[1].to, settings.email);
    const { records } = await readWorkspace(mine, scope, today);
    assert.ok(!replay(records.find((r) => r.id === dealId)!).recovery!.pendingClaim);
  } finally {
    await db.close();
  }
});

test("nothing goes out until the server has checked the claim, and nobody can check their own", async () => {
  const { db, today, key, mine, server, sent, told, tools, startRun } = await setup();
  try {
    await begin(mine, key, settings, today);
    const mineOnly: Checked = {
      on: today,
      payer: "mango tree media",
      email: settings.email,
      brand: null,
      upTo: 4500000,
      quotes: ["Trust me"],
      from: "text",
    };
    assert.equal(await writeCheck(mine, key, mineOnly), false);
    await runCase(server, key, tools(today));
    assert.equal(sent.length, 0);
    assert.deepEqual(told, ["proof"]);
    // A new round with a real check goes out.
    await startRun(mine, key, settings, today);
    assert.equal(await runCase(server, key, tools(today)), "sent");
    // Changing the address afterwards stops it again.
    const run = (await readRun(mine, key))!;
    const other = { ...run.settings, email: "stranger@else.example" };
    await db.query("update public.collectant_runs set settings=$1::jsonb", [JSON.stringify(other)]);
    const later = weekday(plus(today, 6));
    await runCase(server, key, tools(later));
    assert.equal(sent.length, 1);
    assert.equal(openAsk((await readRun(mine, key))!)?.id, "proof");
  } finally {
    await db.close();
  }
});

test("a stranger who says it isn't theirs is never written to again, not even in a new round", async () => {
  const { db, today, key, mine, server, sent, told, tools, startRun } = await setup();
  try {
    await startRun(mine, key, settings, today);
    await runCase(server, key, tools(today));
    const later = weekday(plus(today, 1));
    const reply = { id: "<s@1>", from: settings.email, text: "Who is this? I don't know any Asha." };
    await receive(server, key, reply, later);
    await runCase(server, key, tools(later));
    assert.deepEqual(told, ["denied"]);
    await startRun(mine, key, settings, later);
    await runCase(server, key, tools(weekday(plus(later, 6))));
    assert.equal(sent.length, 1);
    assert.deepEqual(told, ["denied", "limit"]);
  } finally {
    await db.close();
  }
});

test("the creator hears about every reply once, without being asked anything", async () => {
  const { db, today, key, mine, server, news, told, tools, startRun } = await setup();
  try {
    await startRun(mine, key, settings, today);
    await runCase(server, key, tools(today));
    assert.match(news[0].title, /^I’ve written to Mango Tree Media/);
    const later = weekday(plus(today, 2));
    const reply = { id: "<n@1>", from: settings.email, text: "Our director has to approve it first" };
    await receive(server, key, reply, later);
    await runCase(server, key, tools(later));
    await runCase(server, key, tools(later));
    assert.equal(news.length, 2);
    assert.match(news[1].title, /still has to approve/);
    assert.match(news[1].message, /Nothing for you to do/);
    assert.deepEqual(told, []);
  } finally {
    await db.close();
  }
});

test("better words go out only when they pass, and the plain ones are remembered", async () => {
  const { db, today, key, mine, server, sent, tools, startRun } = await setup();
  try {
    await startRun(mine, key, settings, today);
    await runCase(server, key, tools(today));
    const later = weekday(plus(today, 2));
    const text = "Haan dekhte hain, thoda time do";
    await receive(server, key, { id: "<w@1>", from: settings.email, text }, later);
    const nice = "Samajh sakte hain. ₹45,000 ke liye kaunsi date pakki rakhein?";
    await runCase(server, key, tools(later, { write: async () => nice }));
    assert.equal(sent[1].text, nice);
    const again = weekday(plus(later, 6));
    const bad = "Pay ₹99,000 today or we go to court.";
    await runCase(server, key, tools(again, { write: async () => bad }));
    assert.equal(sent.length, 3);
    assert.doesNotMatch(sent[2].text, /99,000|court/);
    const outs = (await readRun(server, key))!.mails.filter((m) => m.dir === "out");
    assert.ok(outs[1].draft && outs[1].draft !== outs[2].text);
  } finally {
    await db.close();
  }
});

test("an approved plan never stalls on the gap or a weekend, and the creator isn't asked", async () => {
  const { db, today, scope, key, mine, server, sent, told, tools, startRun } = await setup();
  try {
    // A plan saved before plans and the last check agreed, with its messages four days apart.
    const { plan, revision } = (await readPlans(mine, scope))![dealId];
    const steps = plan.steps.map((s, i) => ({ ...s, on: plus(today, i * 4) }));
    assert.ok(await writePlan(mine, scope, dealId, revision, { ...plan, steps }, "approved"));
    await startRun(mine, key, settings, today);
    const days: string[] = [];
    for (let i = 0; i <= 14; i++) {
      const on = plus(today, i);
      if ((await runCase(server, key, tools(on))) === "sent") days.push(on);
      if (sent.length < 3) assert.ok((await readRuns(mine, scope))![dealId].next_on, on);
    }
    assert.ok(days.length >= 2);
    assert.ok(!told.includes("held"));
    for (const on of days) assert.equal(weekday(on), on);
  } finally {
    await db.close();
  }
});

test("a reply that arrives without its words asks the creator instead of guessing", async () => {
  const { db, today, scope, key, mine, server, sent, told, tools, startRun } = await setup();
  try {
    await startRun(mine, key, settings, today);
    await runCase(server, key, tools(today));
    const later = weekday(plus(today, 6));
    await receive(server, key, { id: "<b@mango>", from: settings.email, text: " " }, later);
    await runCase(server, key, tools(later));
    await runCase(server, key, tools(later));
    assert.deepEqual(told, ["wordless"]);
    assert.equal(sent.length, 1);
    const run = async () => (await readRuns(mine, scope))![dealId];
    assert.equal((await run()).mails.at(-1)!.reading, undefined);
    // Their own words may hold anything, because they are only read.
    const words = "Please stop messaging us, or our lawyer will reply.";
    assert.equal(await answerRun(mine, key, "wordless", words, later), true);
    await runCase(server, key, tools(later));
    assert.equal(sent.length, 1);
    assert.equal((await run()).mails[1].text, words);
    assert.ok((await run()).mails[1].reading!.kinds.includes("stop"));
    assert.ok(told.includes("stopped"));
  } finally {
    await db.close();
  }
});

test("AI requests stop at the daily limit, for each person alone, and nobody can reset it", async () => {
  const { db } = await setup();
  try {
    const take = async (who: string) =>
      (await db.query<{ ok: boolean }>("select public.take_ai_use($1, 3) as ok", [who])).rows[0].ok;
    assert.deepEqual(
      [await take(user), await take(user), await take(user), await take(user), await take(user)],
      [true, true, true, false, false],
    );
    assert.equal(await take(other), true);
    // A new day in India starts again.
    await db.exec("update public.ai_daily_use set day = day - 1");
    assert.equal(await take(user), true);
    await db.exec("set role authenticated");
    await assert.rejects(db.query("select public.take_ai_use($1, 999)", [user]), /permission denied/);
    await assert.rejects(db.query("delete from public.ai_daily_use"), /permission denied/);
    await db.exec("reset role");
  } finally {
    await db.close();
  }
});

test("a deleted case is gone with its emails, but a stop is still remembered", async () => {
  const { db, today, scope, key, mine, server, sent, tools, startRun } = await setup();
  try {
    await startRun(mine, key, settings, today);
    await runCase(server, key, tools(today));
    const said = { id: "<s@mango>", from: settings.email, text: "Stop emailing me." };
    await receive(server, key, said, today);
    await runCase(server, key, tools(today));
    const run = (await readRun(server, key))!;
    const revision = (await readWorkspace(mine, scope, today)).records[0].entries.length;

    // Not by a colleague, and not from a page that is out of date.
    const colleague = testClient(db, { ...scope, actor_id: other }).client;
    assert.equal(await deleteDeal(colleague, scope, dealId, revision), false);
    assert.equal(await deleteDeal(mine, scope, dealId, revision - 1), false);
    assert.equal(await deleteDeal(mine, scope, dealId, revision), true);
    assert.deepEqual((await readWorkspace(mine, scope, today)).records, []);
    assert.equal(await readRun(server, key), null);
    assert.equal(await runCase(server, key, tools(today)), "off");
    assert.equal(sent.length, 1);

    // The same person, written another way, is still left alone in the next case.
    const next = { ...run, mails: [], settings: { ...settings, email: "Ritika+pay@mango.example" } };
    const past = (await readPast(server, user, next, today))!;
    assert.equal(accountLimit(next, [], past), "said_no");
    const someoneElse = { ...next, settings: { ...settings, email: "accounts@neem.example" } };
    assert.equal(
      accountLimit(someoneElse, [], (await readPast(server, user, someoneElse, today))!),
      null,
    );
    // Only a scrambled address is kept, and the person who deleted it can't read or clear it.
    const kept = JSON.stringify((await db.query("select * from public.collectant_past")).rows);
    assert.doesNotMatch(kept, /mango|ritika/i);
    await db.exec("set role authenticated");
    for (const sql of ["select * from public.collectant_past", "delete from public.collectant_past"])
      await assert.rejects(db.query(sql), /permission denied/);
    await db.exec("reset role");
  } finally {
    await db.close();
  }
});

test("deleting unanswered cases doesn't make room for more strangers", async () => {
  const { db, today, key, scope, mine, server, tools, startRun } = await setup();
  try {
    await startRun(mine, key, settings, today);
    await runCase(server, key, tools(today));
    const run = (await readRun(server, key))!;
    const revision = (await readWorkspace(mine, scope, today)).records[0].entries.length;
    assert.equal(await deleteDeal(mine, scope, dealId, revision), true);
    const next = { ...run, mails: [], settings: { ...settings, email: "accounts@neem.example" } };
    assert.equal((await readPast(server, user, next, today))!.waiting, 1);
    assert.equal((await readPast(server, user, next, plus(today, 31)))!.waiting, 0);
    assert.equal(accountLimit(next, [], { denied: 0, saidNo: false, waiting: 3 }), "queue");
    // Deleting the account itself still works, and leaves nothing behind.
    await db.query("delete from auth.users where id=$1", [user]);
    assert.equal((await db.query("select * from public.collectant_past")).rows.length, 0);
  } finally {
    await db.close();
  }
});

test("an account with a running case can be deleted whole", async () => {
  const { db, today, key, mine, server, tools, startRun } = await setup();
  try {
    await startRun(mine, key, settings, today);
    await runCase(server, key, tools(today));
    await db.query("delete from auth.users where id=$1", [user]);
    for (const table of ["deal_records", "collectant_runs", "collectant_past"])
      assert.equal((await db.query(`select 1 from public.${table}`)).rows.length, 0, table);
  } finally {
    await db.close();
  }
});

test("after a year the words of emails go, and the case and its balance stay", async () => {
  const { db, today, scope, key, mine, server, tools, startRun } = await setup();
  try {
    await startRun(mine, key, settings, today);
    await runCase(server, key, tools(today));
    const text = "Write to Neha at neha@mango.example. We will pay soon.";
    await receive(server, key, { id: "<y@mango>", from: settings.email, text }, today);
    await runCase(server, key, tools(today));
    const before = (await readRun(server, key))!;
    const records = JSON.stringify((await readWorkspace(mine, scope, today)).records);
    const trim = async (day: string) =>
      (await db.query<{ n: number }>("select public.trim_collectant_mails($1) as n", [day])).rows[0].n;
    assert.equal(await trim(today), 0);
    assert.equal(await trim(plus(today, 1)), 1);
    assert.equal(await trim(plus(today, 1)), 0);
    const after = (await readRun(server, key))!;
    assert.ok(after.mails.every((m) => m.text === "" && !m.draft));
    assert.deepEqual(
      after.mails.map((m) => [m.id, m.on, m.dir, m.reading?.kinds]),
      before.mails.map((m) => [m.id, m.on, m.dir, m.reading?.kinds]),
    );
    // The address stays, so a later "stop" from it is still understood. Nothing else about Neha does.
    assert.ok(after.mails.every((m) => !m.reading?.contact));
    assert.equal(JSON.stringify((await readWorkspace(mine, scope, today)).records), records);
  } finally {
    await db.close();
  }
});
