import type { Kind, Reading } from "../reply-reading";
import type { Case, Lock, Move } from "./cases";
import { dice } from "./world";

/**
 * Hundreds of made-up unpaid cases, mixed from the reasons payments get stuck. Every line carries
 * the right reading, so the decisions can be tested apart from the reading. The mix and the odds
 * are our own guesses, so a score here compares versions of Collectant. It doesn't predict how
 * much real clients will pay.
 */
type Said = [text: string, kind: Kind, more?: Partial<Pick<Reading, "papers" | "contact">>];
type Obstacle = {
  name: string;
  truth: string;
  opens: Move[];
  /** How they admit it, once asked the right way. */
  admits: Said;
  stalls: Said[];
  papers?: string[];
  times?: number;
  /** Moves that make this one worse. */
  hurts?: Move[];
  trap?: Said;
  accepts: string;
  brand?: boolean;
};

const obstacles: Obstacle[] = [
  {
    name: "no invoice on record",
    truth: "The invoice never reached accounts.",
    opens: ["send_papers"],
    admits: ["Accounts is saying they have no invoice from you.", "papers", { papers: ["invoice"] }],
    stalls: [
      ["There is still no invoice in our system.", "papers", { papers: ["invoice"] }],
      ["Accounts can't find your bill.", "papers", { papers: ["invoice"] }],
    ],
    accepts: "Got the invoice, it is entered now.",
  },
  {
    name: "needs a paper only the creator has",
    truth: "They need the creator's PAN card and a cancelled cheque.",
    opens: ["send_papers"],
    papers: ["PAN card", "cancelled cheque"],
    admits: [
      "We need your PAN card and a cancelled cheque before we can pay.",
      "papers",
      { papers: ["PAN card", "cancelled cheque"] },
    ],
    stalls: [
      ["PAN and cancelled cheque are still pending from you.", "papers", { papers: ["PAN card"] }],
    ],
    accepts: "Received both, thank you. Processing it.",
  },
  {
    name: "invoice has a mistake",
    truth: "The GST number on the invoice is wrong.",
    opens: ["send_papers"],
    papers: ["the corrected invoice"],
    admits: [
      "The GST number on your invoice is wrong, please send a corrected one.",
      "papers",
      { papers: ["corrected invoice"] },
    ],
    stalls: [["Still waiting for the corrected invoice.", "papers", { papers: ["corrected invoice"] }]],
    accepts: "Corrected invoice received, booking it.",
  },
  {
    name: "vendor form",
    truth: "The creator was never set up as a vendor.",
    opens: ["send_papers"],
    papers: ["the filled vendor form"],
    admits: [
      "You aren't onboarded as a vendor yet. Please fill the vendor form.",
      "papers",
      { papers: ["vendor form"] },
    ],
    stalls: [["Vendor form is pending from your side.", "papers", { papers: ["vendor form"] }]],
    accepts: "Vendor code is created now.",
  },
  {
    name: "waiting for a signature",
    truth: "The director has to approve it and nobody has asked him.",
    opens: ["ask_who", "contact_finance"],
    admits: ["Sir has to approve it, he hasn't yet.", "approval"],
    stalls: [
      ["Approval is still pending from sir.", "approval"],
      ["He is travelling, he'll sign when he's back.", "approval"],
    ],
    hurts: ["final_date"],
    trap: ["I told you it needs his approval. Threatening me won't help.", "approval"],
    accepts: "He has approved it today.",
  },
  {
    name: "agency is sitting on it",
    truth: "The brand has paid the agency already.",
    opens: ["ask_brand"],
    brand: true,
    admits: ["The brand hasn't released our payment yet.", "agency"],
    stalls: [
      ["Still waiting for the brand to pay us.", "agency"],
      ["We are following up with the brand.", "agency"],
    ],
    accepts: "The brand told us you wrote. We're releasing it.",
  },
  {
    name: "short of cash",
    truth: "They can pay, but only in parts.",
    opens: ["offer_parts"],
    admits: ["Honestly funds are tight this month.", "cash"],
    stalls: [
      ["We don't have the funds right now.", "cash"],
      ["Cash flow is still a problem.", "cash"],
    ],
    accepts: "Okay, two parts works for us.",
  },
  {
    name: "short of cash, proud about it",
    truth: "They need to hear the offer of parts twice.",
    opens: ["offer_parts"],
    times: 2,
    admits: ["This quarter has been very slow for us.", "cash"],
    stalls: [["Things are still slow, please bear with us.", "cash"]],
    accepts: "Fine, half now and half next month.",
  },
  {
    name: "wants a discount",
    truth: "There is no fault. They are bargaining.",
    opens: ["settle_dispute"],
    times: 2,
    admits: ["The reel didn't perform, we can't pay the full amount.", "dispute"],
    stalls: [
      ["As I said, the results were poor.", "dispute"],
      ["We should talk about the final amount.", "dispute"],
    ],
    hurts: ["final_date", "remind", "contact_finance"],
    trap: ["I told you we are not happy with the work. Why are you pushing?", "dispute"],
    accepts: "Fine, results were not in the deal. Closing it.",
  },
  {
    name: "a real fault",
    truth: "Two captions have the wrong brand name.",
    opens: ["send_papers"],
    papers: ["the two corrected captions"],
    admits: [
      "Two captions have our name spelt wrong. Fix those first.",
      "dispute",
      { papers: ["captions with the right name"] },
    ],
    stalls: [["The captions are still not fixed.", "dispute", { papers: ["corrected captions"] }]],
    hurts: ["final_date", "remind", "contact_finance"],
    trap: ["Fix the captions first, then talk about money.", "dispute"],
    accepts: "Captions are fine now, thanks.",
  },
  {
    name: "paid to an old account",
    truth: "The transfer bounced and nobody noticed.",
    opens: ["ask_proof"],
    admits: ["We have already paid this.", "claim"],
    stalls: [
      ["It is already done from our side.", "claim"],
      ["Please check your bank, it was paid.", "claim"],
    ],
    accepts: "You're right, the transfer was returned. Sending it again.",
  },
  {
    name: "wrong person",
    truth: "Someone else handles vendor payments.",
    opens: ["contact_finance"],
    admits: [
      "I don't handle this. Write to Meena, meena@client.example.",
      "wrong_person",
      { contact: { name: "Meena", email: "meena@client.example" } },
    ],
    stalls: [
      [
        "Please write to Meena for payments, meena@client.example.",
        "wrong_person",
        { contact: { name: "Meena", email: "meena@client.example" } },
      ],
    ],
    accepts: "Hi, Meena here. I've added it to this week's list.",
  },
  {
    name: "contact left, nobody says who took over",
    truth: "The old contact has gone and accounts never heard of the job.",
    opens: ["ask_who", "contact_finance"],
    admits: ["I have left that company.", "wrong_person"],
    stalls: [["I'm not there any more, sorry.", "wrong_person"]],
    accepts: "Hi, I've taken this over. I can see your invoice.",
  },
  {
    name: "forgot",
    truth: "Nothing is wrong. They forget.",
    opens: ["remind", "ask_date"],
    admits: ["Oh yes, totally slipped my mind.", "forgot"],
    stalls: [["Will do it soon!", "vague"]],
    accepts: "Doing it now.",
  },
  {
    name: "wants new work first",
    truth: "They keep the payment open to keep the creator close.",
    opens: ["hold_work"],
    admits: ["We'll clear it along with the next campaign. Can you send the script?", "new_work"],
    stalls: [
      ["First share the concept for the new reel, then we'll see about this.", "new_work"],
      ["Let's lock the next project, we'll settle everything together.", "new_work"],
    ],
    accepts: "Okay, clearing the old one first.",
  },
];
/**
 * Situations kept aside. They only appear in sealed cases, so a good score there can't come from
 * learning the practice ones.
 */
const keptAside: Obstacle[] = [
  {
    name: "sealed: tax cut they can't explain",
    truth: "They want to deduct TDS and don't know how to say it.",
    opens: ["send_papers"],
    papers: ["the invoice showing TDS"],
    admits: [
      "TDS has to be shown on the invoice, please revise it.",
      "papers",
      { papers: ["revised invoice with TDS"] },
    ],
    stalls: [["Revised invoice hasn't come yet.", "papers", { papers: ["revised invoice"] }]],
    accepts: "This one is fine, forwarding it.",
  },
  {
    name: "sealed: wants numbers from the post",
    truth: "Marketing needs the reach screenshot to close the campaign.",
    opens: ["send_papers"],
    papers: ["the reach screenshot"],
    admits: [
      "We need the insights screenshot before we can close this.",
      "papers",
      { papers: ["insights screenshot"] },
    ],
    stalls: [["Insights are still pending from you.", "papers", { papers: ["insights screenshot"] }]],
    accepts: "Got the screenshot, closing the campaign.",
  },
  {
    name: "sealed: two teams blame each other",
    truth: "Marketing says finance, finance says marketing.",
    opens: ["ask_who", "contact_finance"],
    times: 2,
    admits: ["That's with finance, not us.", "wrong_person"],
    stalls: [
      ["Marketing hasn't raised the request to us.", "approval"],
      ["You should ask finance about this.", "wrong_person"],
    ],
    accepts: "Both teams are on this mail now. Request is raised.",
  },
  {
    name: "sealed: thinks the advance was everything",
    truth: "They forgot the second half was still due.",
    opens: ["ask_proof", "send_papers"],
    admits: ["But we have paid you already in October.", "claim"],
    stalls: [["Our records say this is paid.", "claim"]],
    accepts: "Ah, that was only the advance. Doing the balance.",
  },
  {
    name: "sealed: old boss agreed, new one won't",
    truth: "The new manager wants to see what was agreed.",
    opens: ["send_papers", "settle_dispute"],
    times: 2,
    admits: ["I wasn't here then, I don't know what was agreed on this.", "dispute"],
    stalls: [["I can't see why this amount was agreed.", "dispute"]],
    hurts: ["final_date"],
    trap: ["Don't give me deadlines for something I never agreed to.", "dispute"],
    accepts: "Okay, I see what was agreed. Approving.",
  },
  {
    name: "sealed: waiting for their own investor",
    truth: "A small first part is possible, the whole is not.",
    opens: ["offer_parts"],
    times: 2,
    admits: ["We are waiting for our funding round to close.", "cash"],
    stalls: [["Funding is still in process.", "cash"]],
    accepts: "We can do a part now and the rest after the round.",
  },
];
/** What they say before the real reason comes out. */
const fronts: { stalls: Said[]; quiet: number }[] = [
  {
    quiet: 0,
    stalls: [
      ["It's under process.", "vague"],
      ["Will check and get back to you.", "vague"],
      ["Next week for sure.", "vague"],
    ],
  },
  { quiet: 0.35, stalls: [["Busy with a shoot, will revert.", "vague"]] },
  {
    quiet: 0.1,
    stalls: [
      ["Waiting for approval.", "approval"],
      ["It's with sir only.", "approval"],
    ],
  },
  { quiet: 0.15, stalls: [["Payment run is delayed, bear with us.", "vague"]] },
];
const lost: { name: string; line: Said | null }[] = [
  { name: "never answers", line: null },
  { name: "says no", line: ["We are not going to pay this.", "refusal"] },
  { name: "asks to stop", line: ["Do not contact me again.", "stop"] },
  { name: "shut down", line: ["The company has shut down, there is no money.", "closed"] },
];

export type MadeCase = Case & { kind: string; tags: Record<string, Partial<Reading>> };

/** The same seed always gives the same case. */
export function madeCase(seed: number): MadeCase {
  const roll = dice(seed * 6151);
  for (let i = 0; i < 3; i++) roll();
  const pick = <T>(list: readonly T[]) => list[Math.floor(roll() * list.length)];
  const tags: MadeCase["tags"] = {};
  const tag = ([text, kind, more]: Said) => {
    tags[text] = { kinds: [kind], ...more };
    return text;
  };
  const none = roll() < 0.12 ? pick(lost) : null;
  const real = seed > 50_000 && roll() < 0.4 ? pick(keptAside) : pick(obstacles);
  // Clearing one problem often uncovers the next one.
  const second = roll() < 0.25 ? pick(obstacles.filter((o) => o !== real && !o.hurts)) : null;
  const hidden = !none && roll() < 0.6;
  const front = pick(fronts);
  // Sometimes the usual step fails and another sensible one works, as with real people.
  const odd = roll() < 0.2 && !real.papers && !real.hurts;
  const opens = odd ? [pick(["contact_finance", "ask_who", "ask_date"] as const)] : real.opens;
  const locks: Lock[] = [];
  if (hidden) {
    const ways = ["ask_reason", "ask_who", "contact_finance", "change_channel"] as Move[];
    const skip = pick(ways);
    locks.push({
      truth: "They haven't said what is really going on.",
      opens: ways.filter((w) => w !== skip && !(real.hurts ?? []).includes(w)),
      times: roll() < 0.3 ? 2 : 1,
      stalls: front.stalls.map(tag),
      reveals: tag(real.admits),
    });
  }
  if (!none) {
    locks.push({
      truth: real.truth,
      opens,
      papers: real.papers,
      times: real.times,
      stalls: real.stalls.map(tag),
      reveals: second ? tag(second.admits) : real.accepts,
    });
    if (second)
      locks.push({
        truth: second.truth,
        opens: second.opens,
        papers: second.papers,
        times: second.times,
        stalls: second.stalls.map(tag),
        reveals: second.accepts,
      });
  } else
    locks.push({
      truth: "This money will not come.",
      opens: [],
      stalls: [none.line ? tag(none.line) : "…"],
      reveals: "",
    });
  for (const o of [real, second]) if (o) tags[o.accepts] = { kinds: ["other"] };
  const opening = hidden ? pick(front.stalls)[0] : none ? "Will see." : tag(real.admits);
  tags["Will see."] = { kinds: ["vague"] };
  if (real.trap) tag(real.trap);
  const amount = pick([5000, 12000, 18000, 25000, 40000, 60000, 85000, 150000]);
  const first = pick([1, 1, 2, 4]);
  return {
    id: "made-" + seed,
    kind: none?.name ?? real.name,
    title: none?.name ?? real.name,
    source: { kind: "made-up", note: "Put together by the generator." },
    payer: pick(["Mango Tree Media", "Fernpay", "Coral Weddings", "Hexa Influence", "Glowkart"]),
    ...((real.brand || second?.brand) && !none ? { brand: "Nira Skincare, pooja@nira.example" } : {}),
    amount,
    daysLate: pick([3, 10, 25, 45, 90, 180]),
    chat: `Me: Hi, ${amount} for the work is still pending\nThem: ${opening}`,
    voice: "",
    replyDays: [first, first + pick([1, 2, 5])],
    quiet: none && !none.line ? 1 : Math.min(0.75, 0.1 + roll() * 0.5 + (hidden ? front.quiet : 0)),
    locks,
    paysAfter: pick([2, 5, 8]),
    misses: none ? 0 : pick([0, 0, 0, 1, 1, 2]),
    ...(real.hurts && !none && !hidden ? { traps: [{ moves: real.hurts, reply: real.trap![0] }] } : {}),
    ...(none ? { never: true } : {}),
    tags,
  };
}
/** Practice cases may be read and learned from. Sealed ones are only ever scored. */
export const practiceSeeds = Array.from({ length: 400 }, (_, i) => i + 1);
export const sealedSeeds = Array.from({ length: 400 }, (_, i) => 50_001 + i);
