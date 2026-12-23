import { test } from "node:test";
import assert from "node:assert/strict";
import { inspectIntake } from "./intake";
import { mergedHints, replySplit } from "./reply";
import { recoveryOptions } from "./plan";
import { replay, type Change } from "./model";
import { remainingCash } from "../collections/collectant-workflow";
import { interpretReply } from "../collections/collectant-reply";

const day = "2026-12-20";
const source = "Email";
const start = {
  type: "start",
  payer: "Agency",
  name: "Film",
  source,
  offer: { scope: "Video", fee: 3500000, terms: "", usage: "" },
  opening: { due: "2026-12-12", blocker: "agency_dependency" },
} as const;
const state = (...events: Change[]) =>
  replay({ id: "demo", entries: [start, ...events].map((change) => ({ on: day, change })) }).recovery!;
const values = (text: string, unpaid = true) =>
  Object.fromEntries(inspectIntake(text, unpaid).suggestions.map((s) => [s.key, s.value]));
test("intake distinguishes starting cash, agreed fee and a confirmed bank credit", () => {
  const text =
    "Bill to: Ambar Studio\nInvoice no.: INV-041\nAmount due: ₹35,000\nDue date: 12 Dec 2026\nDeliverables: Two reels\nFee: INR 55,000\nReceived: ₹20,000";
  assert.deepEqual(values(text), {
    payer: "Ambar Studio",
    name: "INV-041",
    balance: "35000",
    due: "2026-12-12",
    scope: "Two reels",
  });
  assert.deepEqual(values(text, false), {
    payer: "Ambar Studio",
    name: "INV-041",
    fee: "55000",
    scope: "Two reels",
  });
  assert.equal(inspectIntake(text, true).suggestions.find((s) => s.key === "due")!.line, 4);
  assert.equal(values("Amount outstanding: Rs. 1,25,000.50").balance, "125000.5");
  assert.deepEqual(values("Total: ₹40,000\nPaid: ₹5,000\nFee: ₹40,000"), {});
});
test("conflicting labels, unsafe fields, uncertain dates and invalid amounts stay blank", () => {
  const input =
    "Payer: One\nAgency: Two\nOutstanding: ₹5000\nBalance due: INR 4,000\nDue: 1/2/26\nWork: user@example.org";
  assert.deepEqual(values(input), {});
  assert.equal(inspectIntake(input, true).warnings.length, 4);
  for (const raw of ["USD 20", "₹2,00", "₹-1", "₹33.111", "₹0", "₹100 if approved", "1000"])
    assert.deepEqual(values("Amount due: " + raw), {});
  for (const date of ["2026-02-29", "next Friday", "31 April 2026", "after brand pays"])
    assert.deepEqual(values("Due: " + date), {});
  assert.deepEqual(values("Amount due: ₹2000\nDue: 2026-12-15\nDue date: 15 December 2026"), {
    balance: "2000",
    due: "2026-12-15",
  });
  assert.deepEqual(values("Payer: Company\n" + "x".repeat(4001)), {});
});
test("agency funding changes the recovery strategy without becoming a creator receipt", () => {
  const c = state({ type: "update", action: "authorize", source });
  const options = recoveryOptions(c, day, false);
  assert.ok(options.some((o) => o.action === "upstream"));
  assert.equal(
    recoveryOptions(c, day, true).some((o) => o.action === "promise"),
    false,
  );
  const funded = state({ type: "update", action: "upstream", source });
  assert.equal(funded.upstreamClaim, source);
  assert.equal(remainingCash(funded), 3500000);
  const claim = state({ type: "update", action: "claim", source });
  assert.deepEqual(
    recoveryOptions(claim, day, false).map((o) => o.action),
    ["receipt", "clear"],
  );
});
test("model suggestions preserve local contact restrictions, discard guesses and never suggest a receipt", async () => {
  const c = state();
  const scope = { actorId: "local", organizationId: "org", role: "member" };
  const target = { ...scope, day, caseId: c.id, revision: c.revision };
  const excerpt = "We already paid. Stop contacting me.";
  const access = async () => ({ scope, day, state: c });
  const check = (quote: string) =>
    interpretReply(
      target,
      excerpt,
      true,
      access,
      async () => true,
      async () => ({
        status: "candidates",
        candidates: [
          { kind: "payment_claim", sourceId: "reply", quote, dateText: null, amountText: null },
        ],
      }),
    );
  const result = await check("We already paid.");
  assert.ok(result.ok);
  assert.deepEqual(
    mergedHints(excerpt, result.candidates).map((h) => h.action),
    ["object", "claim"],
  );
  assert.equal((await check("We paid yesterday.")).ok, false);
  assert.equal(remainingCash(c), 3500000);
});

test("a chat can acknowledge an amount without giving a deadline or formal terms", () => {
  const chat = "We still owe you ₹5,000 for five captions.";
  assert.deepEqual(values(chat), { balance: "5000", scope: "five captions" });
  assert.deepEqual(values(chat, false), {});
  for (const ambiguous of [
    "₹5,000 for five captions.",
    "We owe you ₹5,000 for captions if approved.",
    "I owe you ₹5000 for work minus TDS",
    "I owe you ₹5000 for work\nWe paid yesterday.",
    "We owe you USD 50 for last week",
    "We owe you ₹5,000 for work and ₹500 GST.",
  ])
    assert.deepEqual(values(ambiguous), {});
});

import { paymentDraft, languages, tones } from "./drafts";
test("all languages use remaining cash, never disclose references and obey the same holds", () => {
  const draft = (...changes: Change[]) =>
    replay({ id: "demo", entries: [start, ...changes].map((change) => ({ on: day, change })) });
  const authorize = { type: "update", action: "authorize", source } as const;
  const credit = {
    type: "update",
    action: "receipt",
    source: "Private credit",
    amount: 2000000,
  } as const;
  for (const language of languages) {
    const d = draft(authorize, credit);
    assert.equal(paymentDraft(draft(), day, false, language), null);
    assert.equal(paymentDraft(d, day, true, language), null);
    for (const tone of tones) {
      assert.match(paymentDraft(d, day, false, language, tone)!, /₹15,000/);
      assert.doesNotMatch(paymentDraft(d, day, false, language, tone)!, /Private credit|Email|₹35,000/);
      assert.equal(paymentDraft(d, day, true, language, tone), null);
    }
    for (const action of ["object", "claim", "pause", "dispute"] as const) {
      assert.equal(
        paymentDraft(draft(authorize, credit, { type: "update", action, source }), day, false, language),
        null,
      );
    }
  }
});
test("Hindi and Hinglish suggestions keep payment reports separate from credits", () => {
  for (const text of ["Payment kar di hai. Message mat karo.", "पैसे भेज दिए हैं। संपर्क न करें।"]) {
    assert.deepEqual(
      mergedHints(text, []).map((h) => h.action),
      ["object", "claim"],
    );
  }
  assert.equal(mergedHints("Brand se payment nahi aayi", [])[0].blocker, "agency_dependency");
  assert.equal(mergedHints("Invoice dobara bhej do", [])[0].blocker, "missing_document");
  assert.equal(mergedHints("Payment nahi karenge", [])[0].action, "refusal");
  assert.deepEqual(mergedHints("Payment kal kar denge", []), []);
});
test("a private scope used as a short project title stays out of outward drafts", () => {
  const scope = "Internal launch positioning";
  const d = replay({
    id: "private",
    entries: [
      { on: day, change: { ...start, name: scope, offer: { ...start.offer, scope } } },
      { on: day, change: { type: "update", action: "authorize", source } },
    ],
  });
  for (const language of languages) {
    const draft = paymentDraft(d, day, false, language);
    assert.ok(draft);
    assert.doesNotMatch(draft, /Internal launch/);
  }
});

test("a complete payer breakdown can be checked locally in either order without treating it as cash", () => {
  for (const text of [
    "We accept ₹25,000 but dispute ₹5,000.",
    "I dispute Rs. 5000, and I accept INR 25000",
    "Disputed: ₹5000. Accepted: ₹25000",
    "स्वीकृत राशि: ₹25000 और विवादित राशि: ₹5000",
  ])
    assert.deepEqual(replySplit(text, 3000000), { disputed: 500000, accepted: 2500000 });
  assert.deepEqual(replySplit("We dispute ₹1,00,000.01 and accept ₹25,000.50", 13000000), {
    disputed: 10000001,
    accepted: 2500050,
  });
});
test("conditions, third amounts, missing INR markers and contradictory replies stay manual", () => {
  for (const text of [
    "We accept ₹25000 but dispute ₹5000 if the campaign closes",
    "We do not accept ₹25000 but dispute ₹5000",
    "We accept ₹25000 but dispute ₹5000. Stop contacting us.",
    "We accept ₹25000 but dispute ₹5000 as full and final",
    "We accept ₹25000 but dispute ₹5000.01",
    "We accept ₹25000 but dispute ₹5,00",
    "We accept 25000 but dispute 5000",
    "We accept ₹25000 and accept ₹5000",
    "We accept ₹25000 and dispute ₹5000 and paid ₹300",
    "We accept ₹25000 but dispute USD 5000",
    "We accept ₹25000 but dispute ₹0",
  ])
    assert.equal(replySplit(text, 3000000), null, text);
});

test("a brand paying the agency is separate from a transfer to the creator across languages", () => {
  for (const text of [
    "The brand paid us.",
    "The brand paid us but we have not paid you.",
    "We received the funds from the client.",
    "Brand se payment aa gayi.",
    "ब्रांड ने भुगतान कर दिया।",
  ]) {
    const hints = mergedHints(text, [
      { kind: "payment_claim", quote: text, sourceId: "reply", dateText: null, amountText: null },
    ]);
    assert.deepEqual(
      hints.map((h) => h.action),
      ["upstream"],
      text,
    );
  }
  const direct = "The brand paid us. We paid you today.";
  assert.deepEqual(
    mergedHints(direct, []).map((h) => h.action),
    ["claim", "upstream"],
  );
  const c = state({ type: "update", action: "upstream", source });
  assert.equal(remainingCash(c), 3500000);
  assert.equal(c.pendingClaim, null);
});

test("quoted fragments cannot turn conditions, denials or other recipients into payment facts", () => {
  for (const text of [
    "We already paid the agency.",
    "The payment was sent to them.",
    "We have not yet paid you.",
    "We already paid. The transfer was reversed.",
    "We will pay if the brand approves.",
    "If the brand paid us we will pay.",
    "We did not refuse to pay.",
    "We do not dispute the amount.",
  ]) {
    assert.deepEqual(mergedHints(text, []), [], text);
  }
  const text = "We did not refuse to pay. Stop contacting us.";
  assert.deepEqual(
    mergedHints(text, [{ kind: "refusal_reported", quote: "refuse to pay", sourceId: "reply" }]).map(
      (h) => h.action,
    ),
    ["object"],
  );
  assert.deepEqual(
    mergedHints("We will pay ₹2,000 on Friday if approved.", [
      {
        kind: "promise_candidate",
        quote: "We will pay ₹2,000 on Friday",
        sourceId: "reply",
        dateText: "Friday",
        amountText: "₹2,000",
      },
    ]),
    [],
  );
});
