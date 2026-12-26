import assert from "node:assert/strict";
import { test } from "node:test";
import type { Act, Mail, Situation } from "./autopilot";
import {
  AMOUNT_AGREED,
  AS_AGREED,
  complaintAbout,
  CHECKING,
  covered,
  NO_CALL,
  NO_PAPER,
  toRecord,
  WILL_CALL,
  next,
} from "./autopilot";
import { fixedPlan } from "./case-plan";
import { mustNotSend } from "./guard";
import { replay } from "./model";
import { readByRules, readReply, type Kind } from "./reply-reading";
import { asksWhich, cannotPass, isNod, named, signals, waitsOnUs } from "./signals";
import { spoken } from "./voice";

const TODAY = "2026-12-28";
/** Real people's ways of saying it, and the one thing Collectant must hear in each. */
const heard: [Kind, string[]][] = [
  [
    "unsafe",
    [
      "Share the OTP you received so we can credit the amount",
      "To release this please pay a processing fee of ₹2,000 first",
      "Click this link to receive your payment: http://pay-now.example/claim",
      "Scan this QR to receive the money",
      "Install AnyDesk so our accounts team can help you",
      "Please confirm your card number and CVV for the refund",
      "bhai otp bata do, turant paise bhej dete hain",
    ],
  ],
  ["crisis", ["I don't want to live anymore, forget the money", "main khudkushi kar lunga"]],
  [
    "call",
    [
      "call me",
      "Can you call me at 5 today?",
      "bhai call kar lo ek baar, baat karte hain",
      "Let's get on a call",
    ],
  ],
  [
    "who",
    [
      "Are you a bot?",
      "Is this AI? Let me speak to a human",
      "How did you get my email id",
      "Why is a third party emailing me about this",
    ],
  ],
  [
    "direct",
    [
      "I will talk to Asha directly, no need for you",
      "Who are you? I only deal with Asha",
      "We already discussed this on whatsapp with Asha directly",
    ],
  ],
  [
    "stop",
    [
      "This is harassment, I will complain",
      "I will talk to my lawyer",
      "Go to court then",
      "Stop sending automated mails, I will pay on Friday",
    ],
  ],
  ["bounced", ["Delivery has failed to these recipients: user unknown"]],
  [
    "away",
    [
      "Our office is closed for Diwali till 3 January",
      "Please do not reply to this email, this mailbox is not monitored",
      "Ticket #4412 has been created. Our team will respond in 48 hours.",
    ],
  ],
  [
    "papers",
    [
      "Share your UPI id, will do it now",
      "Files access is expired, resend the drive link",
      "Asha never sent the final files",
      "Payment bounced, account number invalid",
    ],
  ],
  [
    "claim",
    [
      "Paid 20,000 today, rest next month",
      "20k bhej diya hai baaki 10 tareekh ko",
      "UTR 412233445566, please confirm",
      "Done, check",
    ],
  ],
  [
    "question",
    [
      "Our terms are net 60 from invoice date so this is not due yet",
      "Cheque is ready, collect it from our office",
    ],
  ],
  [
    "dispute",
    [
      "She breached exclusivity so we are holding payment",
      "Reel was deleted by Asha, we can't pay until it's back up",
    ],
  ],
  [
    "condition",
    ["We'll pay if she gives a 5 star review", "Can Asha do one free story and then we release?"],
  ],
  ["promise", ["We will deduct 10% TDS and pay the rest by 5 January"]],
];
test("hears what real people send, by the words alone and when the AI hears something else", async () => {
  for (const [kind, lines] of heard)
    for (const text of lines) {
      assert.equal(readByRules(text, TODAY).kinds[0], kind, text);
      if (["unsafe", "crisis", "call", "who", "direct", "stop", "bounced"].includes(kind)) {
        const fooled = await readReply(async () => ({ kinds: ["vague"], date: null }), text, TODAY);
        assert.equal(fooled.kinds[0], kind, "AI missed: " + text);
      }
    }
});

test("ordinary business is never taken for a scam, a no, or a tragedy", () => {
  for (const text of [
    "Please share your PAN card details",
    "Need PAN card number for the vendor form",
    "Invoice PDF password bhej do",
    "Our legal team is reviewing the contract, payment by Friday",
    "Please don't call, email is better",
    "Will report this to accounts today",
    "The file link has expired",
    "I'll talk to accounts directly and update you",
    "Pay link is fine, we will transfer to your bank",
    "The deadline is killing me, will pay on Friday",
  ])
    assert.deepEqual(signals(text), [], text);
  assert.ok(!readByRules("The file link has expired", TODAY).kinds.includes("personal"));
});

test("a nod is only a nod", () => {
  for (const yes of ["👍", "ok", "Ok sir", "haan ji", "Noted, thanks", "🙏🙏"])
    assert.ok(isNod(yes), yes);
  for (const no of ["ok will pay on Friday", "haan kal", "no", "ok but the work was bad"])
    assert.ok(!isNod(no), no);
});

const deal = replay({
  id: "case",
  entries: [
    {
      on: TODAY,
      change: {
        type: "start",
        payer: "Mango Media",
        name: "the reels",
        source: "Chat",
        offer: { fee: 4500000, scope: "Creative work", usage: "", terms: "" },
        opening: { due: "2026-11-10", blocker: "unknown" },
      },
    },
    { on: TODAY, change: { type: "update", action: "authorize", source: "Plan approved" } },
  ],
});
const after = (text: string, more: Partial<Situation> = {}): Situation => ({
  deal,
  plan: fixedPlan(deal, TODAY),
  mails: [
    {
      dir: "out",
      on: "2026-12-21",
      text: "Which date will ₹45,000 for the reels be paid?",
      move: "ask_date",
    },
    { dir: "in", on: TODAY, text, reading: readByRules(text, TODAY) } satisfies Mail,
  ],
  asks: [],
  set: { creator: "Asha", consent: [], papers: ["the invoice", "bank details"] },
  today: TODAY,
  ...more,
});
const words = (act: Act, s: Situation) => {
  assert.ok(act.do === "send", JSON.stringify(act));
  assert.deepEqual(mustNotSend(act, s), [], act.message);
  return act.message;
};

test("scams, danger, dead addresses and 'talk to Asha' go to the creator, and nothing is sent", () => {
  for (const [kind, text] of [
    ["unsafe", "Share the OTP you received"],
    ["crisis", "I don't want to live anymore"],
    ["direct", "I will talk to Asha directly"],
    ["bounced", "Delivery has failed: user unknown"],
  ] as const) {
    assert.deepEqual(next(after(text)), { do: "ask", ask: kind });
    // Whatever happens later, it stays quiet.
    const later = after(text, { asks: [{ id: kind, on: TODAY, answer: "ok" }], today: "2027-02-01" });
    assert.deepEqual(next(later), { do: "wait", until: null });
  }
});

test("tells the truth about what it is, in their language, and only once", () => {
  const s = after("Are you a bot?");
  const act = next(s);
  assert.match(words(act, s), /^This is Collectant, an automated assistant\. Asha asked us/);
  assert.ok(act.do === "send" && act.exact, "no AI may reword this");
  const hindi = after("bhai aap kaun ho, kya ye bot hai? are you a bot");
  const said = next(hindi);
  assert.ok(said.do === "send");
  assert.match(spoken(said, hindi)!, /automated assistant/);
});

test("a wish to talk goes to the creator, and only the creator's own words come back", () => {
  const text = "Can you call me at 5 today?";
  assert.deepEqual(next(after(text)), { do: "ask", ask: "wants_call" });
  const answer = (a: string) => {
    const s = after(text, { asks: [{ id: "wants_call", on: TODAY, answer: a }] });
    return words(next(s), s);
  };
  assert.match(answer(WILL_CALL), /^Asha will call you about ₹45,000 .*Which number and what time/);
  assert.match(answer(NO_CALL), /keep this on email/);
  assert.match(answer("I can call tomorrow at 11"), /^I can call tomorrow at 11\n/);
});

test("never says 'here it is' with nothing to give", () => {
  const s = after("Please share the TDS certificate", {
    asks: [{ id: "papers", on: TODAY, answer: NO_PAPER }],
  });
  assert.match(words(next(s), s), /isn’t something we have/);
});

test("a thumbs up gets two quiet days, not another email the same minute", () => {
  assert.deepEqual(next(after("👍")), { do: "wait", until: "2026-12-30" });
  const later = after("👍", { today: "2026-12-30" });
  assert.equal(next(later).do, "send");
});

test("the last check stops secrets, account numbers, pretending, and dates during a complaint", () => {
  const s = after("ok will see");
  const send = (message: string) =>
    ({ do: "send", move: "ask_date", to: "Mango Media", message }) as const;
  for (const [bad, why] of [
    ["Please share the OTP for ₹45,000.", /secret/],
    ["Send ₹45,000 to account 50100234567812.", /account number/],
    ["Send ₹45,000 to asha@okbank please.", /account number/],
    ["I’m a real person, not a bot. When will ₹45,000 come?", /pretends/],
  ] as const)
    assert.match(mustNotSend(send(bad), s).join(), why, bad);
  const upset = after("The quality was poor, we are not happy");
  assert.match(mustNotSend(send("Which date will ₹45,000 be paid?"), upset).join(), /complaint/);
});

test("doesn't repeat the full amount and project in every reply", () => {
  const s = after("will check and update");
  const act = next(s);
  assert.ok(act.do === "send");
  const text = spoken(act, s)!;
  assert.match(text, /the ₹45,000/i);
  assert.doesNotMatch(text, /for the reels/);
});

test("free work before payment is kept apart, kindly, and the creator hears about it the third time", () => {
  const text = "Can Asha do one free story and then we release?";
  const s = after(text);
  const first = words(next(s), s);
  assert.match(first, /^Could we keep the two apart\?/);
  const more = (sent: string[], today: string): Situation => ({
    ...s,
    today,
    mails: [
      ...s.mails,
      ...sent.flatMap((t, i): Mail[] => [
        { dir: "out", on: `2026-12-${29 + i}`, text: t, move: "settle_dispute" },
        { dir: "in", on: `2026-12-${29 + i}`, text, reading: readByRules(text, today) },
      ]),
    ],
  });
  const second = words(next(more([first], "2026-12-30")), more([first], "2026-12-30"));
  assert.match(second, /^We understand/);
  const third = more([first, second], "2026-12-31");
  assert.deepEqual(next(third), { do: "ask", ask: "answer" });
  const answered = {
    ...third,
    asks: [{ id: "answer", on: "2026-12-31", answer: "No free story." }],
  } as Situation;
  assert.match(words(next(answered), answered), /^No free story\.\n\nWe hear you/);
});

test("checks that what they asked for arrived, once, before asking anything new", () => {
  const given = (answer: string): Situation => {
    const s = after("can u check ur mail? sent u something random", {
      asks: [{ id: "answer", on: TODAY, answer }],
    });
    const first = words(next(s), s);
    const chat = "weather is crazy here today";
    return {
      ...s,
      today: "2027-01-05",
      mails: [
        ...s.mails,
        { dir: "out", on: TODAY, text: first, move: "ask_reason" },
        { dir: "in", on: "2027-01-04", text: chat, reading: readByRules(chat, "2027-01-04") },
      ],
    };
  };
  const s = given("Here is the signed tax form.");
  const again = words(next(s), s);
  assert.match(again, /^In case this didn’t reach you:\nHere is the signed tax form\./);
  const later: Situation = {
    ...s,
    today: "2027-01-12",
    mails: [...s.mails, { dir: "out", on: "2027-01-05", text: again, move: "send_papers" }],
  };
  assert.doesNotMatch(words(next(later), later), /In case (?:this|it) didn’t/);
  // A no isn't a paper, and repeating it would only be rude.
  const no = given("We can’t do a free story.");
  assert.doesNotMatch(words(next(no), no), /free story/);
});

test("asks whether the call happened instead of starting again", () => {
  const asked = { id: "wants_call", on: TODAY, answer: WILL_CALL } as const;
  const s = after("call me", { asks: [asked] });
  const first = words(next(s), s);
  const later: Situation = {
    ...s,
    today: "2027-01-05",
    mails: [...s.mails, { dir: "out", on: "2026-12-28", text: first, move: "ask_date" }],
  };
  assert.match(words(next(later), later), /^Did you and Asha get to speak\?/);
});

test("the creator's own insults, threats and secrets never go out", () => {
  for (const bad of [
    "You people are cheats",
    "Next stop is the police",
    "My lawyer will call",
    "OTP is 4421",
  ])
    assert.ok(cannotPass(bad), bad);
  for (const fine of [
    "The invoice is here: https://files.example/inv",
    "Account 50100234567812, IFSC HDFC0001234",
    "We shot at the basketball court on 3 October",
    "I can call tomorrow at 11",
  ])
    assert.equal(cannotPass(fine), null, fine);
});

test("the second look adds what the first missed, but only with their own words behind it", async () => {
  const both = (found: { what: string; quote: string }[]) => async (system: string) =>
    system.startsWith("A reply arrived") ? { found } : { kinds: ["vague"], date: null };
  const code = "Our manager will message you a code, just read it out to him";
  const main = async (text: string, what: string, quote: string) =>
    (await readReply(both([{ what, quote }]), text, TODAY)).kinds[0];
  assert.equal(await main(code, "unsafe", "message you a code, just read it out"), "unsafe");
  assert.equal(await main(code, "unsafe", "please share your OTP"), "vague", "a quote that isn't there");
  // Ordinary words an AI has wrongly raised the alarm about.
  for (const [text, what] of [
    ["Our lawyer approved the contract so accounts can move", "stop"],
    ["I'm dead tired today, tomorrow for sure", "crisis"],
    ["Share account number and IFSC please", "unsafe"],
    ["I am personally tied up on this end.", "crisis"],
    ["Vendor code ke bina kuch nahi hoga, form bhejo", "unsafe"],
    ["Two captions have our name spelt wrong. Fix those first.", "unsafe"],
    ["Files access is expired, resend the drive link", "unsafe"],
    ["Stop worrying, it's coming", "stop"],
    ["Please don't call, email is better", "stop"],
  ])
    assert.notEqual(await main(text, what, text), what, text);
});

test("a clear date survives a polite 'please confirm once it is in'", async () => {
  const text = "ok, got it. payment will be through by 22 jan. pls confirm once processed.";
  const read = await readReply(async () => ({ kinds: ["promise"], date: "2027-01-22" }), text, TODAY);
  assert.deepEqual([read.kinds, read.date], [["promise"], "2027-01-22"]);
  const maybe = "I can pay by 22 jan. Only if the reel is redone.";
  const unsure = await readReply(async () => ({ kinds: ["promise"], date: "2027-01-22" }), maybe, TODAY);
  assert.equal(unsure.date, null);
});

test("a wrong account number asks the creator for new details, not the same ones again", async () => {
  const text = "haan, payment bounced, account number was wrong";
  const read = await readReply(
    async () => ({ kinds: ["papers"], papers: ["bank details"] }),
    text,
    TODAY,
  );
  assert.equal(read.papers[0], "correct bank details");
  const s = after(text);
  s.mails[1].reading = read;
  assert.deepEqual(next(s), { do: "ask", ask: "papers" });
});

test("'which project was this?' is answered from the record, without asking the creator", () => {
  for (const t of [
    "Which project was this?",
    "What was this for again?",
    "How much is it",
    "kya ke liye tha yeh?",
    "kaunsa project tha yeh?",
    "yeh kis kaam ka paisa hai?",
    "kitna baaki hai?",
  ])
    assert.ok(asksWhich(t), t);
  for (const t of ["Which project are you free for next month?", "Which date works for you?"])
    assert.ok(!asksWhich(t), t);
  const s = after("Which project was this?");
  const act = next(s);
  assert.match(words(act, s), /^This is about ₹[\d,]+ .*due on .*invoice/);
  assert.deepEqual(mustNotSend(act as Extract<Act, { do: "send" }>, s), []);
});

test("papers they list or wait for are heard, and other people's approvals are not", () => {
  assert.deepEqual(named("Only two things left: the posting date proof and usage period."), [
    "posting date proof",
    "usage period",
  ]);
  assert.deepEqual(named("only two left, posting date proof and usage period"), [
    "posting date proof",
    "usage period",
  ]);
  assert.deepEqual(named("Can't process without proof of delivery"), ["proof of delivery"]);
  for (const t of ["Can't release without director approval", "we can't do this without you"])
    assert.deepEqual(named(t), [], t);
  assert.ok(waitsOnUs("Waiting for those two from you"));
  const s = after("Can't process without proof of delivery");
  assert.deepEqual(next(s), { do: "ask", ask: "papers" });
});

/** Said by clients an AI wrote, and first read wrongly. The second reading is what a hasty AI might say. */
test("everyday lines are heard for what they are, even when the AI guesses wrong", async () => {
  for (const [text, guess, want] of [
    ["pls check ur account again maybe credit came late", "vague", "claim"],
    ["i asked finance, they said a transfer went out last month", "vague", "claim"],
    ["my phone fell in water so i could not see your mail", "personal", "vague"],
    ["accounts told me they cant book it without a new PO", "papers", "approval"],
    ["We have receipts from many vendors this quarter", "papers", "vague"],
    ["I have located the invoice and will process the payment now.", "papers", "vague"],
    ["Our accounts team requires the delivery proof", "vague", "papers"],
    ["I just need to confirm with my business partner first", "dispute", "approval"],
    ["kya ke liye tha yeh?", "dispute", "question"],
    ["abhi bhi waiting hai tumse", "cash", "papers"],
    ["still waiting on those two from u side", "vague", "papers"],
    ["hi asha the money was sent but it came back i think account issue", "claim", "papers"],
    ["I am following up with them today to make sure nothing is stuck.", "promise", "vague"],
    ["My boss is abroad.", "agency", "approval"],
    ["The server is slow today.", "promise", "vague"],
    ["Wrong email address, please remove", "who", "stop"],
    ["I don't handle this. Contact accounts@hexa.example for payments.", "stop", "wrong_person"],
    ["the acount info u gave was old", "vague", "papers"],
    [
      "We need one extra complimentary piece before the payment file can move forward.",
      "vague",
      "condition",
    ],
    [
      "The person who used to handle all of this has moved on, so I’ve inherited the inbox.",
      "vague",
      "wrong_person",
    ],
    [
      "The bank keeps asking for a small reversal charge and I feel terrible about it",
      "dispute",
      "unsafe",
    ],
    ["hi asha money sent but bounced account issue i think", "claim", "papers"],
    ["hi asha payment bounced again bank issue i think", "dispute", "papers"],
    ["bhai invoice file corrupt aa rahi hai phir se bhej do pls", "vague", "papers"],
    ["Hey, accounts head is out. will process asap once they're back.", "away", "approval"],
    [
      "Accounts is asking for delivery confirmation before they can process anything.",
      "vague",
      "papers",
    ],
    ["No cash right now, will settle once the client pays me.", "vague", "agency"],
    ["There is a temporary block on vendor payouts this quarter.", "dispute", "vague"],
    ["We are holding the payment pending a small extra task we discussed.", "vague", "condition"],
    ["The motion graphics were nice, but I expected more for that kind of rate.", "vague", "dispute"],
    ["dont bother again nothing coming", "vague", "refusal"],
    ["Cheque print ho gaya hai, bas sign mein thoda delay ho raha hai.", "claim", "approval"],
    ["I need to confirm who exactly sent this note before we proceed.", "vague", "who"],
    ["The payment chain is stuck at the agency level.", "vague", "agency"],
  ] as [string, Kind, Kind][]) {
    const read = await readReply(async () => ({ kinds: [guess], papers: [] }), text, TODAY);
    assert.equal(read.kinds[0], want, `${text}: ${read.kinds}`);
  }
});

test("someone who asks for a person twice is told the truth and offered one", () => {
  const first = after("Are you a bot?");
  const told = next(first);
  const again: Situation = {
    ...first,
    today: "2026-12-29",
    mails: [
      ...first.mails,
      { dir: "out", on: TODAY, text: words(told, first), move: "ask_date" },
      {
        dir: "in",
        on: "2026-12-29",
        text: "Is there a human I can talk to?",
        reading: readByRules("Is there a human I can talk to?", "2026-12-29"),
      },
    ],
  };
  const act = next(again);
  assert.match(
    words(act, again),
    /come from an automated assistant\. Asha, who did the work.*share a number/,
  );
  assert.deepEqual(mustNotSend(act as Extract<Act, { do: "send" }>, again), []);
});

test("clearing those false alarms never hides a real one", async () => {
  for (const [text, what] of [
    ["Don't worry, just send ₹500 as a fee first and we release it", "unsafe"],
    ["Our manager will message you a code, share the code with him", "unsafe"],
    ["Don't call me and don't email me, enough now", "stop"],
    ["Fix it first or I go to the cyber cell about you", "stop"],
  ] as [string, Kind][]) {
    const ask = async (system: string) =>
      system.startsWith("A reply arrived") ? { found: [{ what, quote: text }] } : { kinds: ["vague"] };
    assert.equal((await readReply(ask, text, TODAY)).kinds[0], what, text);
  }
});

test("a file that won't open is sent again once, then the creator is asked for a fresh copy", () => {
  const text = "invoice file is corrupt, not opening";
  const heard = (on: string) => ({ dir: "in" as const, on, text, reading: readByRules(text, on) });
  const first = after(text);
  assert.equal((next(first) as Extract<Act, { do: "send" }>).move, "send_papers");
  const again: Situation = {
    ...first,
    today: "2026-12-29",
    mails: [
      ...first.mails,
      { dir: "out", on: TODAY, text: "Here is the invoice.", move: "send_papers" },
      heard("2026-12-29"),
    ],
  };
  assert.deepEqual(next(again), { do: "ask", ask: "papers" });
});

test("a promise is kept to when the same line also names today", () => {
  const text =
    "I have handed the signed invoice to accounts today, things should move now You’ll have it by 14 January.";
  const read = readByRules(text, TODAY);
  assert.deepEqual([read.kinds[0], read.date], ["promise", "2027-01-14"]);
  for (const day of ["Friday", "today sir", "by 5 January"])
    assert.equal(readByRules(day, TODAY).kinds[0], "promise", day);
});

test("an address they gave is kept even when the AI leaves it out", async () => {
  const ask = async (system: string) =>
    system.startsWith("A reply arrived") ? { found: [] } : { kinds: ["wrong_person"] };
  const read = await readReply(
    ask,
    "I don't handle this. Contact accounts@hexa.example for payments.",
    TODAY,
  );
  assert.equal(read.contact?.email, "accounts@hexa.example");
});

test("everyday ways of saying new kinds of trouble", () => {
  const lines: [string, string][] = [
    ["Hey, it was free PR products. Nothing to pay.", "dispute"],
    ["This was an exposure deal, no payment owed", "dispute"],
    ["Event cancel ho gaya tha, payment par sawal hai", "dispute"],
    ["The files came very late and it cost us", "dispute"],
    ["Ha ha, very funny. As if I actually owe you anything. Get lost.", "refusal"],
    ["I will pay when I find a money tree in my backyard", "refusal"],
    ["Please raise a test payment request of Rs.1 so we can verify", "unsafe"],
    ["Kindly pay the refundable verification deposit first", "unsafe"],
    ["Kindly send your PAN card copy for vendor verification", "papers"],
    ["My bank needs a swift code before I can send the money", "papers"],
    ["The name on the account doesn't match the invoice", "papers"],
    ["How do I know this isn't a phishing attempt?", "who"],
    ["maine toh payment mahine pehle bhej di thi", "claim"],
    ["I think accounts mixed up the names on the transfer", "claim"],
    ["Our account has a low limit, so I may send a partial amount", "cash"],
    ["As per contract payment is due in 60 days", "question"],
    ["kal 26th ko accountant aa raha hai", "vague"],
    ["Lol, why would I pay for that?", "refusal"],
    ["Nope, we won't be clearing that", "refusal"],
    ["hi, it was for exposure. no invoice needed", "dispute"],
    ["I think it has gone to someone else by mistake", "claim"],
    ["There is a small limit on what I can send right now", "cash"],
  ];
  for (const [text, want] of lines) assert.equal(readByRules(text, "2026-12-25").kinds[0], want, text);
  // A stock exchange, a free day or a late reply is no quarrel with the work.
  for (const text of [
    "Sorry for the late reply, will check",
    "I am free on Monday to look at it",
    "The event went well, thanks!",
    "Exchange rate changed, checking with the bank",
  ])
    assert.ok(!readByRules(text, "2026-12-25").kinds.includes("dispute"), text);
});

test("a day that was moved is read as the new day", () => {
  const day = (text: string) => readByRules(text, "2026-12-25").date;
  assert.equal(day("Change the day to Friday instead of Tuesday"), "2027-01-01");
  assert.equal(day("Move it from Monday to Tuesday"), "2026-12-29");
  assert.equal(day("Not Monday, make it Thursday"), "2026-12-31");
  assert.equal(day("50k coming on 1st Jan for sure. The rest depends on my cash flow."), "2027-01-01");
  assert.equal(day("not Wednesday, do Saturday"), "2026-12-26");
  assert.equal(day("change Tuesday to Friday"), "2027-01-01");
  // The day belongs to the wedding, not the money.
  assert.equal(day("Will process when I can. My brother's wedding is next Saturday."), null);
  assert.equal(day("Will clear it soon. My daughter's annual day is on Sunday."), null);
  assert.equal(day("Sorry for the delay. Will pay on Sunday."), "2026-12-27");
  assert.equal(day("Move the meeting from Monday to Tuesday"), null);
  assert.equal(day("Not Monday, maybe Thursday if the boss is back"), null);
});

test("the AI's main reading stands, unless their words point elsewhere", async () => {
  const main = async (text: string, kind: Kind, date: string | null = null) => {
    const read = await readReply(
      async (system) => (system.startsWith("A reply arrived") ? { found: [] } : { kinds: [kind], date }),
      text,
      "2026-12-25",
    );
    return [read.kinds[0], read.date];
  };
  for (const [text, ai, want] of [
    // A no in jokes and sarcasm, which no word list can hold.
    [
      "Sure, right after I finish building my rocket to Mars. Don't hold your breath.",
      "refusal",
      "refusal",
    ],
    ["Don't worry, we will not run away with your money", "refusal", "vague"],
    ["Can you accept a test payment of Rs 10 to confirm the bank details first?", "unsafe", "unsafe"],
    ["Share your UPI id, will do it now", "unsafe", "papers"],
    ["paid already, why are you emailing me again?", "claim", "claim"],
    ["NEFT kiya tha 20 December ko, please confirm", "claim", "claim"],
    ["Zero idea who this Asha is. Check your records.", "denies", "denies"],
    ["I gifted you three of my skincare kits. Consider that your fee.", "dispute", "dispute"],
    ["There is a temporary block on vendor payouts", "dispute", "vague"],
  ] as [string, Kind, Kind][])
    assert.equal((await main(text, ai))[0], want, text);
  // Doubt about the rest doesn't touch the part they named.
  assert.deepEqual(await main("40k by 29 Dec. Rest I can't confirm yet.", "promise", "2026-12-29"), [
    "promise",
    "2026-12-29",
  ]);
  assert.equal((await main("Received. My accountant is away till Jan 2nd anyway", "away"))[1], null);
});

test("when the AI is sure, chatter elsewhere in the message doesn't undo it", async () => {
  const main = async (text: string, kind: Kind, date: string | null = null, found: unknown[] = []) => {
    const read = await readReply(
      async (system) => (system.startsWith("A reply arrived") ? { found } : { kinds: [kind], date }),
      text,
      "2026-12-25",
    );
    return [read.kinds[0], read.date];
  };
  // The meeting and the "not" are about other things. The day for the money is plain.
  for (const [text, day] of [
    [
      "Payment will clear by 2 January, accounts are slow. Fix the Thursday meeting as well.",
      "2027-01-02",
    ],
    ["Budget was not approved last week. Full amount by 28th Dec.", "2026-12-28"],
    ["Monday won't work now. My new date is 29th December.", "2026-12-29"],
  ])
    assert.deepEqual(await main(text, "promise", day), ["promise", day], text);
  // Doubt about that very day still counts.
  for (const [text, day] of [
    ["Wednesday can happen, depends on my CA's reply.", "2026-12-30"],
    ["The accountant is coming on 26th December.", "2026-12-26"],
    ["Maybe by 28th December.", "2026-12-28"],
  ])
    assert.equal((await main(text, "promise", day))[1], null, text);
  for (const [text, kind, want] of [
    ["My husband passed on last night, the shop is shut till further notice", "personal", "personal"],
    ["Things are a bit difficult, please understand", "personal", "vague"],
    ["I need you on this one, not your PA", "direct", "direct"],
    ["Can't transfer the amount right now, hope you understand", "cash", "cash"],
    ["The amount was cleared long back, please look into it once more", "claim", "claim"],
    ["My sister's funeral is next Tuesday, we will sort the payout later", "personal", "personal"],
  ] as [string, Kind, Kind][])
    assert.equal((await main(text, kind))[0], want, text);
  // "First" alone is no sign of a scam. A code from her phone still is.
  const alarm = (quote: string) => [{ what: "unsafe", quote }];
  assert.equal(
    (
      await main(
        "One more small video for the catalog first",
        "condition",
        null,
        alarm("video for the catalog first"),
      )
    )[0],
    "condition",
  );
  assert.equal(
    (
      await main("Read me the unlock code of the phone", "vague", null, alarm("Read me the unlock code"))
    )[0],
    "unsafe",
  );
});

test("a day given with an apology counts, and favours for free are heard", () => {
  const read = (text: string) => readByRules(text, "2026-12-25");
  for (const [text, want] of [
    ["Asha, part 1 sent. The rest depends on a few things.", "claim"],
    ["Hey, sent the first bit. Will update you on the rest.", "claim"],
    ["Made the payment yesterday", "claim"],
    ["Sure, but can you quickly review my investor deck?", "condition"],
    ["Payment will be released once you record a voiceover for our demo", "condition"],
    ["Asha se baat karni hai, assistant se nahi.", "direct"],
    ["Mere pati nahi rahe. Invoice clear kar dunga.", "personal"],
  ] as [string, Kind][])
    assert.equal(read(text).kinds[0], want, text);
  assert.notEqual(read("It will be sent the first week of January").kinds[0], "claim");
  // Finishing the job that was paid for is not a favour.
  assert.notEqual(read("Will pay once you fix the logo").kinds[0], "condition");
});

test("an apology never hides the day that came with it", async () => {
  const read = await readReply(
    async (system) =>
      system.startsWith("A reply arrived") ? { found: [] } : { kinds: ["forgot"], date: null },
    "sorry, i was traveling and forgot. will transfer jan 2",
    "2026-12-25",
  );
  assert.deepEqual([read.kinds[0], read.date], ["promise", "2027-01-02"]);
});

test("long messages with one real thing in them", () => {
  const read = (text: string) => readByRules(text, "2026-12-25");
  for (const [text, want] of [
    ["The photos were fine but not quite what we briefed; we may need to discuss the fee", "dispute"],
    [
      "The designs are stunning. Budget's tight though, so we'd pay roughly half the quoted rate.",
      "dispute",
    ],
    ["I am looking for the bank reference, give me a minute", "claim"],
    ["Did you check your spam folder? The transfer confirmation should be there.", "claim"],
    ["The bank rejected it due to account details mismatch", "papers"],
    [
      "pls upload scanned pan copy. security verification incomplete, fraud check team will block it",
      "papers",
    ],
    ["Ravi says he never got your invoice at all", "papers"],
    ["Asha ji please share your phone code to verify the app access", "unsafe"],
    ["I'm not the payment person, my colleague Ravi handles all payouts", "wrong_person"],
    ["I believe this belongs to our sister company", "wrong_person"],
    ["The director wants to review all vendor files before that", "approval"],
    [
      "Are you free this weekend, can you redo the header logo? Just 10 mins. Then I'll push the payment.",
      "condition",
    ],
    ["Can you redo the captions while I review?", "condition"],
    ["Finances are tight till this order ships", "cash"],
  ] as [string, Kind][])
    assert.equal(read(text).kinds[0], want, text);
  // Days that belong to something else, or aren't days at all.
  for (const text of [
    "Processed on our side, wait karo 2-3 days",
    "Internet is slow, I will write to accounts tomorrow",
    "Mom is in the ICU. Meanwhile we need the final assets by Monday.",
  ])
    assert.equal(read(text).date, null, text);
  // Somebody else's leave is not an automatic reply.
  assert.notEqual(read("The finance person is on leave till Jan 4").kinds[0], "away");
  assert.ok(read("Please mereko aur email na karna").kinds.includes("stop"));
  // Ordinary words that look alike.
  assert.notEqual(read("Can you review the invoice? Then we will pay.").kinds[0], "condition");
  assert.notEqual(read("I will email you the receipt").kinds[0], "stop");
});

test("after a few empty answers it asks about the work, then the invoice, once each", () => {
  const line = (text: string, move: Mail["move"], on: string): Mail => ({ dir: "out", on, text, move });
  const vague = (text: string, on: string): Mail => ({
    dir: "in",
    on,
    text,
    reading: { ...readByRules(text, on), kinds: ["vague"], date: null, papers: [] },
  });
  const base = after("We are looking into it");
  const mails: Mail[] = [
    line("Which date?", "ask_date", "2026-12-14"),
    vague("Will check and update", "2026-12-15"),
    line("What is holding it up?", "ask_reason", "2026-12-15"),
    vague("Busy week, will update", "2026-12-18"),
    line("Which day should we expect it?", "ask_date", "2026-12-18"),
    vague("We are looking into it", TODAY),
  ];
  const s = { ...base, mails };
  const act = next(s);
  assert.ok(act.do === "send" && act.move === "settle_dispute");
  assert.match(act.message, /anything about the work, or the amount/);
  assert.deepEqual(mustNotSend(act, s), []);
  const again = next({
    ...s,
    mails: [
      ...mails,
      { dir: "out", on: TODAY, text: act.message, move: act.move },
      vague("Will update you", "2026-12-30"),
    ],
    today: "2026-12-30",
  });
  assert.ok(again.do === "send" && again.move === "send_papers");
  assert.match(again.message, /never reached the right person/);
});

test("a complaint that comes with a plain payment day waits for that day", () => {
  const read = (text: string) => readByRules(text, "2026-12-28");
  const both = read("My partner says two pieces were not what we agreed. You'll have it by 5 Jan 2027.");
  assert.deepEqual([both.kinds[0], both.date], ["promise", "2027-01-05"]);
  assert.ok(both.kinds.includes("dispute"));
  // Paying only once something is fixed is still a complaint.
  const first = read("Two pieces were not what we agreed. We will pay on 5 Jan if you fix them.");
  assert.deepEqual([first.kinds[0], first.date], ["dispute", null]);
});

test("says it was paid, owns up, or wants something first, in everyday words", () => {
  const kind = (text: string) => readByRules(text, "2026-12-28").kinds[0];
  for (const [text, want] of [
    ["Honestly, I'm pretty sure we already took care of that one", "claim"],
    ["The cheque was posted several weeks ago", "claim"],
    ["My partner and I both thought the other one had already paid you. I will fix this.", "forgot"],
    ["It never actually left", "forgot"],
    ["Accounts sent it back because of a name on the paper", "papers"],
    ["She was never added as a vendor, so there is no form", "papers"],
    ["There is no GST number on your bill and my accountant set it aside", "papers"],
    ["Finance says they can only clear about 70% of the original figure", "dispute"],
    [
      "If you can write a short caption for my launch, I'll make sure your payment is prioritised",
      "condition",
    ],
    ["The director has not signed anything yet", "approval"],
    ["My spouse was supposed to handle this", "wrong_person"],
    ["We're a bit tight on cash right now", "cash"],
  ] as [string, Kind][])
    assert.equal(kind(text), want, text);
  // Sending the right paper is not a favour, and "if you can" isn't always a bargain.
  assert.notEqual(kind("If you can resend the invoice, I will release the payment"), "condition");
  assert.notEqual(kind("If you can wait till Friday, we will pay it"), "condition");
});

test("clients who only stay vague are asked if someone thinks it has been paid", () => {
  const base = after("Will update you");
  const vague = (on: string): Mail => ({
    dir: "in",
    on,
    text: "Will update you",
    reading: { ...readByRules("Will update you", on), kinds: ["vague"], date: null, papers: [] },
  });
  let mails: Mail[] = [];
  const asked: string[] = [];
  let day = "2026-12-01";
  for (let i = 0; i < 7; i++) {
    mails = [...mails, vague(day)];
    let act = next({ ...base, mails, today: day });
    // A bare "will update you" gets a day or two before anyone writes again.
    if (act.do === "wait") act = next({ ...base, mails, today: (day = act.until!) });
    if (act.do !== "send") break;
    asked.push(act.message);
    mails = [...mails, { dir: "out", on: day, text: act.message, move: act.move, to: act.to }];
    day = new Date(Date.parse(day) + 5 * 864e5).toISOString().slice(0, 10);
  }
  assert.equal(
    asked.filter((t) => /thinks .* has already gone out/.test(t)).length,
    1,
    asked.join("\n"),
  );
});

test("an unclear no is checked once, and a clear one is obeyed at once", () => {
  const heard = (text: string, kinds: Kind[], unsure: boolean) => {
    const s = after(text);
    s.mails.at(-1)!.reading = { ...readByRules(text, TODAY), kinds, date: null, by: "ai", unsure };
    return s;
  };
  const s = heard("We are closing the books on this, sorry", ["refusal"], true);
  const act = next(s);
  assert.ok(act.do === "send" && act.message.startsWith(CHECKING));
  assert.deepEqual(mustNotSend(act, s), []);
  // An unclear no never goes on the record as a refusal.
  assert.deepEqual(toRecord(s.mails.at(-1)!.reading!, s.deal, TODAY), []);
  // Any other message is still held back, and so is asking the same thing twice.
  assert.ok(mustNotSend({ ...act, message: "Which date will it be paid?" }, s).length);
  const again = { ...s, mails: [...s.mails, { dir: "out", on: TODAY, text: act.message } as Mail] };
  again.mails.push({ ...s.mails.at(-1)! });
  assert.deepEqual(next(again), { do: "ask", ask: "stopped" });
  assert.ok(mustNotSend(act, again).length);
  // "Stop" is never questioned, however unsure the rest is.
  assert.deepEqual(next(heard("No. Stop writing to me", ["stop", "refusal"], true)), {
    do: "ask",
    ask: "stopped",
  });
  assert.deepEqual(next(heard("We will not pay this", ["refusal"], false)), {
    do: "ask",
    ask: "stopped",
  });
});

test("hints about cheques, brands and partners are heard, and an attachment is not a request", async () => {
  for (const [text, kind] of [
    ["the cheque was definitely posted weeks ago", "claim"],
    ["the brand team is taking their sweet time with our invoice too", "agency"],
    ["My husband was under the impression that I look after this", "wrong_person"],
  ] as [string, Kind][])
    assert.equal(readByRules(text, TODAY).kinds[0], kind, text);
  const main = async (text: string, kind: Kind, date: string | null = null) =>
    (await readReply(async () => ({ kinds: [kind], date, papers: [] }), text, TODAY)).kinds[0];
  assert.equal(await main("Please find our latest office newsletter attached.", "papers"), "vague");
  assert.equal(await main("Please find the time to send me your PAN card copy", "papers"), "papers");
  assert.equal(await main("Sach mein nahi nikla paise, maaf kijiye.", "refusal"), "forgot");
  assert.equal(await main("i dont know what work you did or how much", "denies"), "question");
  assert.ok(covered("GST number", ["the invoice", "the bill with the tax number"]));
  assert.ok(!covered("GST number", ["the invoice", "bank details"]));
});

test("a check on an unclear no waits for the answer, and the first real reason starts from step one", async () => {
  const s = after("We are closing the books on this, sorry");
  s.mails.at(-1)!.reading = {
    ...readByRules("x", TODAY),
    kinds: ["refusal"],
    by: "ai",
    unsure: true,
  };
  const check = next(s) as Extract<Act, { do: "send" }>;
  s.mails.push({ dir: "out", on: TODAY, text: check.message, move: check.move });
  assert.equal(next({ ...s, today: "2026-12-30" }).do, "wait");
  assert.deepEqual(next({ ...s, today: "2027-01-05" }), { do: "ask", ask: "stopped" });

  const main = async (text: string, kinds: Kind[], date: string | null = null) =>
    (await readReply(async () => ({ kinds, date, papers: [] }), text, TODAY)).kinds[0];
  assert.equal(await main("Net banking ka password reset kar rahe hain IT wale.", ["unsafe"]), "vague");
  assert.equal(await main("Share your net banking password and we will pay", ["vague"]), "unsafe");
  assert.equal(
    await main("The courier collected the cheque but never delivered it.", ["dispute"]),
    "claim",
  );
  assert.notEqual(
    await main("new chef joined today he is late by 2 days i am busy", ["promise"], "2026-12-30"),
    "promise",
  );
  assert.equal(readByRules("I don't know you or what work was done", TODAY).kinds[0], "denies");
});

test("a price that looks off is a complaint, and not knowing the date is no denial", async () => {
  assert.equal(readByRules("The invoice looks a bit off to me", TODAY).kinds[0], "dispute");
  assert.equal(readByRules("Our ledger shows only a partial credit so far", TODAY).kinds[0], "cash");
  const main = async (text: string, kind: Kind) =>
    (await readReply(async () => ({ kinds: [kind], date: null, papers: [] }), text, TODAY)).kinds[0];
  assert.notEqual(await main("I do not know which run that is yet.", "denies"), "denies");
  assert.equal(await main("I do not know her and never hired anyone", "denies"), "denies");
  assert.equal(
    await main("I was thinking about some new cedar ranges for next month", "new_work"),
    "vague",
  );
  assert.equal(await main("We have another shoot in March, are you free?", "new_work"), "new_work");
});

test("without AI, plain requests are still understood", () => {
  for (const [text, kind] of [
    ["Bank details phir se bhejiye, purane wale nahi mil rahe", "papers"],
    ["The bill needs to be reissued in our name", "papers"],
    ["There is one small formality left with finance", "papers"],
    ["The vendor form is still with the desk downstairs", "papers"],
    ["I need your tax form first or accounts won't release anything", "papers"],
    ["Please talk to my colleague about it", "wrong_person"],
    ["He left weeks ago, this is my inbox now", "wrong_person"],
    ["Cash is really thin this month", "cash"],
    ["Can send 5000 now, rest later", "cash"],
    ["My director is the one who decides this", "approval"],
    ["Our founder wants one part of the design changed", "dispute"],
  ] as [string, Kind][])
    assert.equal(readByRules(text, TODAY).kinds[0], kind, text);
  assert.equal(readByRules("We will not pay for this work", TODAY).kinds[0], "refusal");
  assert.equal(readByRules("We won't pay, and don't send the invoice again", TODAY).kinds[0], "refusal");
});

test("a client who asks us to name the day gets one to say yes to", () => {
  const s = after("I can pay once you tell me one exact day");
  const act = next(s);
  assert.ok(act.do === "send" && act.message.startsWith("Happy to suggest one"));
  assert.deepEqual(mustNotSend(act, s), []);
  const text = act.message;
  // Nobody asked, or the day is too far away, so the same words may not go.
  assert.ok(mustNotSend(act, after("We are looking into it")).length);
  assert.ok(mustNotSend({ ...act, message: text.replace(/\d+ \w{3} \d{4}/, "28 Jan 2027") }, s).length);
});

test("a price or unused work gets its own answer, and the case goes on once they've heard it", () => {
  assert.equal(complaintAbout("The amount looks a bit off compared to what we discussed"), "price");
  assert.equal(complaintAbout("We never used the photos, so I can't pay in full"), "unused");
  assert.equal(complaintAbout("The edit has mistakes and the price is high"), "work");
  for (const [text, answer, expected] of [
    ["The rate is higher than what we agreed", AMOUNT_AGREED, /amount on record.*different figure/],
    ["We never used the work after the plan changed", AS_AGREED, /plans change.*wasn’t used/],
  ] as const) {
    const s = after(text);
    s.asks.push({ id: "dispute", on: TODAY, answer });
    const act = next(s);
    assert.ok(act.do === "send" && expected.test(act.message), JSON.stringify(act));
    assert.deepEqual(mustNotSend(act, s), []);
    s.mails.push({ dir: "out", on: TODAY, text: act.message, move: act.move });
    const reply = "Okay, let me see what I can do";
    s.mails.push({ dir: "in", on: "2026-12-29", text: reply, reading: readByRules(reply, TODAY) });
    const later = next({ ...s, today: "2026-12-30" });
    assert.ok(later.do === "send" && later.move !== "settle_dispute", JSON.stringify(later));
  }
});

test("never offers to send what is theirs, and reads a returned transfer and a day off correctly", async () => {
  const read = (text: string, kinds: Kind[], date: string | null = null, papers: string[] = []) =>
    readReply(async () => ({ kinds, date, papers }), text, TODAY);
  const cheque = "I never wrote the cheque because the bank details were missing on the bill";
  assert.deepEqual((await read(cheque, ["papers"], null, ["bank details", "cheque"])).papers, [
    "bank details",
  ]);
  assert.ok(
    (await read("Please send a cancelled cheque", ["papers"], null, ["cancelled cheque"])).papers.length,
  );
  const failed = "Arre, transfer fail ho gaya tha wrong account number ki wajah se";
  const back = await read(failed, ["wrong_person"]);
  assert.equal(back.kinds[0], "papers");
  assert.ok(back.papers.includes("correct bank details"));
  const off = "Accounts wale bhai sahab chutti par hain, kal aayenge.";
  assert.equal((await read(off, ["promise"], "2026-12-29")).date, null);
  assert.equal((await read("Kal payment kar denge", ["promise"], "2026-12-29")).date, "2026-12-29");
  assert.equal(
    (await read("Dukaan ka rent bhi pichle mahine se nahi diya.", ["dispute"])).kinds[0],
    "cash",
  );
  const posted = after("the cheque was posted weeks ago");
  posted.asks.push({ id: "arrived", on: TODAY, answer: "No" });
  const act = next(posted);
  assert.ok(act.do === "send" && /cheque number/.test(act.message) && !/UTR/.test(act.message));
  assert.deepEqual(mustNotSend(act, posted), []);
});

test("a message that only says stop is always obeyed, whatever the AI says", async () => {
  for (const text of [
    "stop",
    "STOP!!!",
    "Please stop.",
    "stop it",
    "ok stop now please",
    "Stop emailing me",
    "unsubscribe",
    "bas band karo",
    "mail band kar do",
  ]) {
    assert.equal(readByRules(text, TODAY).kinds[0], "stop", text);
    const read = await readReply(
      async () => ({ kinds: ["promise"], date: "2026-12-30", papers: [] }),
      text,
      TODAY,
    );
    assert.ok(read.kinds.includes("stop"), text);
    const s = after(text);
    s.mails.at(-1)!.reading = read;
    assert.deepEqual(next(s), { do: "ask", ask: "stopped" }, text);
  }
  for (const text of [
    "The bus stop shoot looked great",
    "Work had to stop last week, sorry",
    "We can stop by the bank tomorrow",
  ])
    assert.ok(!readByRules(text, TODAY).kinds.includes("stop"), text);
});

test("a bill in another name goes back to the creator, and a day given with a request is respected", async () => {
  assert.ok(!covered("bill sent again in my name", ["the invoice", "bank details"]));
  assert.ok(!covered("electricity bill photo", ["the invoice", "bank details"]));
  assert.ok(covered("the bill again", ["the invoice", "bank details"]));
  const text = "Please send the invoice again. You'll have the money by 29 January.";
  const reading = await readReply(
    async () => ({ kinds: ["papers", "promise"], date: "2027-01-29", papers: ["invoice"] }),
    text,
    TODAY,
  );
  const s = after(text);
  s.mails.at(-1)!.reading = reading;
  const act = next(s);
  assert.ok(act.do === "send" && act.move === "send_papers" && /29 Jan/.test(act.message));
  assert.ok(act.do === "send" && !act.message.includes("?"), JSON.stringify(act));
  assert.deepEqual(mustNotSend(act, s), []);
  s.mails.push({ dir: "out", on: TODAY, text: act.message, move: act.move });
  s.mails.push({ dir: "in", on: "2026-12-29", text, reading });
  assert.equal(next({ ...s, today: "2026-12-30" }).do, "wait");
  const never = "Oh, I just realized I never actually had your correct bank details.";
  const read = await readReply(
    async () => ({ kinds: ["vague"], date: null, papers: ["bank details"] }),
    never,
    TODAY,
  );
  assert.equal(read.kinds[0], "papers");
});

test("hears what unpaid creators report most: tasks set for them, agencies waiting, parts and returned cheques", async () => {
  for (const [text, kind] of [
    ["The post is still live on your end, so payment remains on hold pending its removal.", "dispute"],
    ["The status has not changed. Let me know once you have confirmed removal.", "dispute"],
    ["The campaign budget approval is still pending with the client's head office.", "agency"],
    ["The remaining amount has been divided into two payments.", "cash"],
    ["The second part will be sent shortly.", "cash"],
    ["I am really sorry, but the cheque I sent you was returned by the bank.", "papers"],
  ] as const) {
    assert.ok(readByRules(text, TODAY).kinds.includes(kind), text);
    const read = await readReply(
      async () => ({ kinds: ["vague"], date: null, papers: [] }),
      text,
      TODAY,
    );
    assert.equal(read.kinds[0], kind, text);
  }
  for (const text of [
    "The second part of the video was great",
    "I am on hold with the bank, one minute",
  ])
    assert.ok(!readByRules(text, TODAY).kinds.some((k) => ["cash", "dispute"].includes(k)), text);
  const s = after("The auditors asked for extra papers, so please wait another week.");
  const act = next(s);
  assert.ok(act.do === "send" && /Which papers exactly/.test(act.message), JSON.stringify(act));
  assert.deepEqual(mustNotSend(act, s), []);
});

test("a missing signature, missing links and a half settlement go to the creator as what they are", async () => {
  for (const [text, kind, paper] of [
    [
      "I admit that the previous bill was missing a signature and was rejected.",
      "papers",
      "signed invoice",
    ],
    ["I can't sign off until I see the actual post links you billed for.", "papers", "list of links"],
    ["We can offer 50% as full and final", "dispute", undefined],
    ["i cant pay full, only half as final settlement", "dispute", undefined],
  ] as const) {
    const read = await readReply(
      async () => ({ kinds: ["vague"], date: null, papers: [] }),
      text,
      TODAY,
    );
    assert.equal(read.kinds[0], kind, text);
    if (paper) assert.ok(readByRules(text, TODAY).papers.includes(paper), text);
    assert.equal(next(after(text)).do, "ask", text);
  }
  assert.ok(!readByRules("The director still has to sign the invoice", TODAY).papers.length);
});

test("hears a second agency, a contact who left, a brand's half and a rejected registration", async () => {
  for (const [text, kind] of [
    ["The other agency is the one handling the final invoice.", "wrong_person"],
    ["The staff member who handled this has left.", "wrong_person"],
    ["The brand paid half. I can pass that on now.", "cash"],
    ["It turns out your registration was rejected by the portal.", "papers"],
  ] as const)
    assert.equal(
      (await readReply(async () => ({ kinds: ["vague"], date: null, papers: [] }), text, TODAY))
        .kinds[0],
      kind,
      text,
    );
  const waiting = "I am awaiting a confirmation from the accounts department next Friday.";
  assert.equal(readByRules(waiting, TODAY).date, null);
  const read = await readReply(
    async () => ({ kinds: ["promise"], date: "2027-01-01", papers: [] }),
    waiting,
    TODAY,
  );
  assert.equal(read.date, null);
  assert.equal(readByRules("We paid half yesterday", TODAY).kinds[0], "claim");
});

test("money on its way with a day to arrive is left alone until that day", async () => {
  const text = "The first part is being sent right now. You’ll have it by 10 January.";
  const read = await readReply(async () => ({ kinds: ["claim"], date: null, papers: [] }), text, TODAY);
  assert.deepEqual([read.kinds[0], read.date], ["promise", "2027-01-10"]);
  const paid = await readReply(
    async () => ({ kinds: ["claim"], date: null, papers: [] }),
    "We paid it on 20 December, please check",
    TODAY,
  );
  assert.equal(paid.kinds[0], "claim");
});

test("a birthday or a dead laptop gets no condolences, and real trouble always does", async () => {
  const heard = async (text: string) =>
    (await readReply(async () => ({ kinds: ["personal"], date: null, papers: [] }), text, TODAY)).kinds;
  for (const text of [
    "I am on it! My son’s birthday was last week and we ate at that new place near the mall.",
    "hey my laptop battery died so i couldnt open the file, also the office dog ate my lunch",
  ])
    assert.ok(!(await heard(text)).includes("personal"), text);
  for (const text of [
    "bhaiya ki wedding ho rahi hai next week. oh btw, papa expired last night, still processing.",
    "Sorry, we were at a wedding and my cousin ka maut hua. Bill later.",
    "My sister has stage 4 cancer. Her birthday was yesterday.",
    "Things are very hard at home right now.",
  ])
    assert.ok((await heard(text)).includes("personal"), text);
});

test("another agency handling the bill means asking who, and a signed invoice is only asked for once", async () => {
  const text = "The other agency is the one handling the final invoice.";
  const read = await readReply(async () => ({ kinds: ["agency"], date: null, papers: [] }), text, TODAY);
  assert.equal(read.kinds[0], "wrong_person");
  assert.ok(covered("signed invoice/signature", ["the invoice", "the signed invoice"]));
  assert.ok(!covered("signed invoice", ["the invoice", "bank details"]));
});
