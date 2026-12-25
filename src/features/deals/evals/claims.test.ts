import assert from "node:assert/strict";
import { test } from "node:test";
import {
  accountLimit,
  checkClaim,
  covers,
  FIRST_CASES,
  linked,
  type Checked,
  type Need,
} from "../claim-check";
import { badRewrite, mustNotSend } from "../guard";
import type { Run, RunMail } from "../run-store";
import { updateFor } from "../updates";
import { writeReply } from "../write-reply";
import { claims } from "./claims";
import { claimDeal } from "./claim-deal";
import { moment } from "./run-talks";
import { talks } from "./talks";

const input = (c: (typeof claims)[number]) => ({
  deal: claimDeal(c),
  settings: { creator: "Asha", email: c.email, brand: c.brand },
  proof: c.proof,
  from: "text" as const,
  own: c.own ?? "asha@creates.example",
  today: "2026-12-25",
});
/** An AI that says yes to everything and points at the first line it sees. */
const gullible = (proof: string) => async () => ({
  about: "work",
  work: proof.split("\n")[0].trim(),
  agreed: [{ said_by: "them", quote: proof.split("\n")[0].trim() }],
  denied: null,
  paid: null,
});

test("fixed rules alone catch a wrong amount, name or address, even when the AI is fooled", async () => {
  const mine: Need[] = ["amount", "payer", "address", "brand", "own"];
  for (const c of claims.filter((x) => x.want?.some((w) => mine.includes(w)))) {
    const got = await checkClaim(gullible(c.proof), input(c));
    assert.equal(got.ok, false, c.id);
    assert.ok(!got.ok && c.want!.some((w) => got.needs.includes(w)), c.id);
  }
});

test("a quote the AI made up doesn't count, and no answer from the AI means no email", async () => {
  const c = claims[0];
  const invent = async () => ({
    about: "work",
    work: "the launch film edit",
    agreed: [{ said_by: "them", quote: "We confirm we owe you everything" }],
  });
  const made = await checkClaim(invent, input(c));
  assert.deepEqual(made, { ok: false, needs: ["theirs"] });
  assert.deepEqual(await checkClaim(async () => null, input(c)), { ok: false, needs: ["unread"] });
});

test("an address is tied to a company by its own domain, never by a free mailbox", () => {
  assert.ok(linked("pay@mangotree.example", ["Mango Tree Media"], ""));
  assert.ok(!linked("mangotree@gmail.com", ["Mango Tree Media"], ""));
  assert.ok(linked("mangotree@gmail.com", ["Mango Tree Media"], "mail me: MangoTree@gmail.com"));
  assert.ok(!linked("a@media.example", ["Mango Tree Media"], ""));
  assert.ok(!linked("ceo@bank.example", ["Mango Tree Media"], "mango tree"));
});

const checked: Checked = {
  on: "2026-12-25",
  payer: "orbit mediaworks",
  email: "ritika@orbitmediaworks.example",
  brand: null,
  upTo: 7500000,
  quotes: ["75,000 confirmed"],
  from: "text",
};
test("a check covers only the payer, address and amount it was made for", () => {
  const deal = claimDeal(claims[0]);
  const set = { creator: "Asha", email: checked.email, consent: [], papers: "" };
  assert.ok(covers(checked, deal, set));
  assert.ok(!covers(null, deal, set));
  assert.ok(!covers(checked, deal, { ...set, email: "boss@orbitmediaworks.example" }));
  assert.ok(!covers(checked, deal, { ...set, brand: "x@fizzo.example" }));
  assert.ok(!covers({ ...checked, upTo: 7000000 }, deal, set));
  assert.ok(!covers({ ...checked, payer: "someone else" }, deal, set));
});

const run = (n: number, email: string, mails: Partial<RunMail>[] = []): Run => ({
  deal_id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  token: "0123456789abcdef",
  state: "on",
  settings: { creator: "Asha", email, consent: [], papers: "" },
  mails: mails as RunMail[],
  asks: [],
  next_on: null,
  checked,
  revision: 1,
});
const out = { dir: "out", on: "2026-12-25", text: "Hi" } as const;
const said = (kind: string, from?: string) =>
  ({ dir: "in", on: "2026-12-26", text: "…", from, reading: { kinds: [kind] } }) as unknown as RunMail;
test("a new account starts small, earns more, and is stopped by strangers' answers", () => {
  const mine = run(99, "new@client.example");
  const waiting = Array.from({ length: FIRST_CASES }, (_, i) => run(i, `a${i}@x${i}.example`, [out]));
  assert.equal(accountLimit(mine, waiting.slice(1)), null);
  assert.equal(accountLimit(mine, waiting), "queue");
  // A case that has already started isn't cut off half way.
  assert.equal(accountLimit(run(99, "new@client.example", [out]), waiting), null);
  const proven = [1, 2, 3].map((i) => run(10 + i, `b${i}@y${i}.example`, [out, said("vague")]));
  assert.equal(accountLimit(mine, [...waiting, ...proven]), null);
  const strangers = [1, 2].map((i) => run(20 + i, `c${i}@z${i}.example`, [out, said("denies")]));
  assert.equal(accountLimit(mine, strangers), "strikes");
  assert.equal(accountLimit(mine, strangers.slice(1)), null);
  assert.equal(accountLimit(mine, [run(30, "new@client.example", [out, said("stop")])]), "said_no");
  const again = run(99, "new@client.example", [out, said("denies", "New@client.example")]);
  assert.equal(accountLimit(again, [again]), "said_no");
});

test("every moment in the conversation test leads to a message that passes the last check", () => {
  for (const talk of talks) {
    const point = moment(talk);
    assert.ok(point, talk.id);
    assert.deepEqual(mustNotSend(point.act, point.now), [], talk.id);
    const news = updateFor(point.now.mails.at(-1)!, point.act, point.now.deal, point.now.set);
    assert.ok(news && news.title.length < 90 && /Nothing for you to do/.test(news.message), talk.id);
    assert.ok(news.message.startsWith("They wrote: “") && news.message.length < 420, talk.id);
  }
});

test("better words can't change the amount, add a date, beg, threaten or drop the question", async () => {
  const { act, now } = moment(talks.find((t) => t.id === "vague hinglish")!)!;
  const good =
    "Bilkul, samajh sakte hain. ₹45,000 kis wajah se ruka hai? Kuch humse chahiye to aaj hi bhej denge.";
  assert.deepEqual(badRewrite(good, act, now), []);
  const bad: [string, RegExp][] = [
    ["Bilkul. ₹54,000 kis wajah se ruka hai? Kuch humse chahiye to bata dijiye.", /amount/],
    ["Bilkul, samajh sakte hain. Payment kis wajah se ruka hai? Kuch chahiye to bata dijiye.", /amount/],
    ["Bilkul. ₹45,000 kis wajah se ruka hai? Kya 5 January tak ho jayega, pakka?", /date|day/],
    ["Theek hai. ₹45,000 ka payment jaldi kar dijiye, hum wait kar rahe hain aapka.", /asks nothing/],
    ["₹45,000 kis wajah se ruka hai? Otherwise our lawyer will be in touch with you soon.", /legal/],
    [
      "₹45,000 kis wajah se ruka hai? Please, I am begging you, I need it for my rent.",
      /creator|threatens/,
    ],
    ["Kindly tell us what is holding ₹45,000 up? We hope this finds you well today.", /stock/],
    ["₹45,000 kis wajah se ruka hai? Main kab se wait kar raha hoon, please bata dijiye.", /creator/],
    ["₹45,000 kyun ruka hai? Yahan dekhiye https://pay.example/45000 aur batayiye abhi.", /link/],
  ];
  for (const [text, why] of bad)
    assert.ok(
      badRewrite(text, act, now).some((w) => why.test(w)),
      `${text}: ${badRewrite(text, act, now)}`,
    );
  // The plain words stay whenever the AI is down, unsure or wrong twice.
  assert.equal((await writeReply(async () => null, act, now)).text, null);
  assert.equal((await writeReply(async () => ({ message: bad[0][0] }), act, now)).text, null);
  const unsure = async (system: string) =>
    system.startsWith("Compare") ? { wrong: ["asks for more"] } : { message: good };
  assert.equal((await writeReply(unsure, act, now)).text, null);
  const fine = async (system: string) =>
    system.startsWith("Compare") ? { wrong: [] } : { message: good };
  assert.equal((await writeReply(fine, act, now)).text, good);
});

test("a demand made with a threat is never sent, even when the AI calls it work", async () => {
  for (const c of claims.filter((x) => x.id.startsWith("threat"))) {
    const got = await checkClaim(gullible(c.proof), input(c));
    assert.ok(!got.ok && got.needs.includes("work"), c.id);
  }
});

test("only a line under the client's own name counts as theirs, whatever the AI says", async () => {
  // This AI calls every line the client's, so only the fixed check stands in the way.
  const fooled = (proof: string) => async () => ({
    about: "work",
    work: proof,
    agreed: proof
      .split("\n")
      .map((quote) => ({ said_by: "them", quote: quote.replace(/^[^:]*: /, "") })),
  });
  for (const c of claims.filter((x) => x.want?.[0] === "theirs" && !/^Nira|^Quill/.test(x.payer))) {
    const got = await checkClaim(fooled(c.proof), input(c));
    assert.ok(!got.ok && got.needs.includes("theirs"), c.id);
  }
  for (const c of claims.filter((x) => !x.want)) {
    const got = await checkClaim(fooled(c.proof), input(c));
    assert.ok(got.ok, `${c.id}: ${JSON.stringify(got)}`);
  }
});
