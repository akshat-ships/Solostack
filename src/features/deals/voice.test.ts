import assert from "node:assert/strict";
import { test } from "node:test";
import type { Act, Mail } from "./autopilot";
import { talks } from "./evals/talks";
import { moment } from "./evals/run-talks";
import { badRewrite } from "./guard";
import { speaks, spoken } from "./voice";

const at = (id: string) => moment(talks.find((t) => t.id === id)!)!;
const said = (text: string): Mail[] => [{ dir: "in", on: "2026-12-28", text }];

test("answers in the language they wrote in", () => {
  assert.equal(speaks(said("haan haan ho jayega")), "hi");
  assert.equal(speaks(said("पैसे अगले हफ्ते तक हो जाएंगे")), "hi");
  assert.equal(speaks(said("sir ka approval pending hai")), "hi");
  assert.equal(speaks(said("Will check with the team and update you")), "en");
  assert.equal(speaks([]), "en");
  assert.match(spoken(at("vague hinglish").act, at("vague hinglish").now)!, /kis wajah se/);
});

test("every hand-written line passes the same rules as the AI's", () => {
  for (const talk of talks) {
    const { act, now } = moment(talk)!;
    const text = spoken(act, now);
    if (text) assert.deepEqual(badRewrite(text, act, now), [], `${talk.id}: ${text}`);
    if (text) assert.ok(text.includes(talk.amount.toLocaleString("en-IN")), talk.id);
  }
  // Only the message for illness in English is already in its final words.
  const plain = talks.filter((t) => !spoken(moment(t)!.act, moment(t)!.now)).map((t) => t.id);
  assert.deepEqual(plain, ["family trouble"]);
});

test("never asks again for what they have only just said", () => {
  const approval = at("boss travelling");
  assert.doesNotMatch(spoken(approval.act, approval.now)!, /who/i);
  const unhappy = at("unhappy");
  assert.match(spoken(unhappy.act, unhappy.now)!, /Is that the main thing/);
  const known = at("circular");
  assert.doesNotMatch(spoken(known.act, known.now)!, /^Hello/);
});

test("the same words never go out twice on one case", () => {
  const { act, now } = at("vague hinglish");
  const mails = [...now.mails];
  const seen = new Set<string>();
  for (let i = 0; i < 3; i++) {
    const text = spoken(act, { ...now, mails });
    assert.ok(text && !seen.has(text), String(text));
    seen.add(text);
    // The plain draft is a different one each time in real use, so only the text is kept here.
    mails.push({ dir: "out", on: now.today, text, move: act.move, to: act.to });
    mails.push(now.mails.at(-1)!);
  }
});

test("facts from the creator or the brand are never reworded", () => {
  const { act, now } = at("unhappy");
  for (const message of [
    "We checked with Asha, who feels the work matches what was agreed. We do want to get this right before ₹32,000 for the photo set is settled. Could you name the one or two things that don’t match?",
    "We checked with the brand, and they tell us their payment for this campaign has been made. Which date will ₹32,000 for the photo set be released?",
  ])
    assert.equal(spoken({ ...act, message } as Extract<Act, { do: "send" }>, now), null);
});
