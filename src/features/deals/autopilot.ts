import { speaks } from "./voice";
import { daysBetween } from "../collections/ageing";
import { remainingCash } from "../collections/collectant-workflow";
import { markSent, wording, type Plan } from "./case-plan";
import { GAP, type Move } from "./collect-rules";
import { shortDate } from "./dates";
import { blockers, money, validateNewAction, type Change, type Deal } from "./model";
import type { Kind, Reading } from "./reply-reading";
import {
  asksUsForDay,
  unreadable,
  asksWhich,
  isNod,
  saysWhat,
  named as namesIn,
  ourNames,
} from "./signals";

/**
 * Runs an approved case by itself. It only decides: the AI reads replies and writes the plan, but
 * which step comes next, how often, and when to stop are fixed here and easy to test.
 */

export type Mail = {
  dir: "out" | "in";
  on: string;
  text: string;
  /** The plain wording behind a message that was put in better words. */
  draft?: string;
  move?: Move;
  /** Only thanks them and confirms their day, so it isn't one of the tries. */
  note?: boolean;
  to?: string;
  /** The address a reply came from. */
  from?: string;
  reading?: Reading;
};
/** The few things only the creator can settle. */
export const questions = {
  arrived: "Has the money reached your bank?",
  papers: "They need a paper I don’t have.",
  contact: "They gave me a new address. Can I write there?",
  call: "Emails aren’t getting through. One call from you may do it.",
  dispute: "They have a complaint about the work or the amount.",
  answer: "They asked something only you can answer.",
  stopped: "They said no, or asked for no more messages.",
  over: "I’ve done what emails can do here.",
  denied: "They say they don’t know you or this work.",
  proof: "I need something that backs up this claim before I can write to them.",
  limit: "I can’t start this one yet.",
  wants_call: "They’d like to talk on the phone.",
  direct: "They want to sort this out with you directly.",
  unsafe: "Be careful. This reply looks like a scam.",
  crisis: "Please check on this person yourself.",
  bounced: "That email address doesn’t work.",
  wordless: "They replied, but the words didn’t reach me. What did they say?",
  held: "I stopped before sending, because the next message didn’t pass my own checks.",
} as const;
export type AskId = keyof typeof questions;
export type Asked = { id: AskId; on: string; answer?: string };
/** Everything waits for these. The others run alongside, so a busy creator never holds up the money. */
export const blocking: AskId[] = [
  "contact",
  "papers",
  "dispute",
  "answer",
  "stopped",
  "over",
  "held",
  "denied",
  "wants_call",
  "direct",
  "unsafe",
  "crisis",
  "bounced",
  "proof",
  "limit",
  "wordless",
];

/** After these there is nothing to type. The creator decides what happens to the case. */
export const closing: AskId[] = [
  "over",
  "stopped",
  "held",
  "denied",
  "proof",
  "limit",
  "direct",
  "unsafe",
  "crisis",
  "bounced",
];

export type Settings = {
  creator: string;
  /** Steps that could upset the client, which the creator has said yes to by name. */
  consent: Move[];
  /** What Collectant can send again when asked. */
  papers: string[];
  brand?: string;
  /** The address the creator approved. */
  email?: string;
};
export type Situation = {
  deal: Deal;
  plan: Plan;
  mails: Mail[];
  asks: Asked[];
  set: Settings;
  today: string;
};
export type Act =
  | {
      do: "send";
      move: Move;
      to: string;
      message: string;
      planned?: boolean;
      note?: boolean;
      exact?: boolean;
    }
  | { do: "ask"; ask: AskId }
  | { do: "wait"; until: string | null };

const plus = (date: string, days: number) => {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
/** Days without an answer before the next message. */
export { GAP };
/** Days between one call from the creator and asking for another. Never more than two. */
const CALL_AGAIN = 14;
/** Days of trying before Collectant says plainly that it isn't working. */
export const LONGEST = 56;
/** While they are still answering, it keeps going a little longer. */
const LONGER = 84;
/** Never more than this many messages asking about one case. */
export const MOST = 14;
/** And never more than this many that only thank them for a date. */
export const NOTES = 3;

type Words = {
  what: string;
  due: string;
  who: string;
  last: string;
  papers: string;
  /** They have just written, so thanking them is true. */
  heard: boolean;
  /** They said themselves that money is short. */
  short: boolean;
  /** They said themselves that they are waiting for the brand. */
  waiting: boolean;
};
/** The creator's quick answer to a complaint. */
export const AS_AGREED = "The work is as we agreed";
export const AMOUNT_AGREED = "The amount is as we agreed";
/** The creator changes nothing. Only the reason is passed on, never a new offer. */
export const stands = (answer: string) => answer === AS_AGREED || answer === AMOUNT_AGREED;
/** What a complaint is about, because "the price is wrong" and "we never used it" need their own answer. */
export function complaintAbout(text: string): "price" | "unused" | "work" {
  if (
    /\b(?:never|not|n['’]t|nahi|nahin|nhi)\b.{0,20}\b(?:us(?:e|ed|ing)|publish\w*|post(?:ed|ing)|launch\w*|went live|gone live)\b|\b(?:shelved|scrapped|dropped|cancel+ed) (?:the |our |that )?(?:campaign|project|launch|plan|idea)\b/i.test(
      text,
    )
  )
    return "unused";
  return /\b(?:amount|price|pricing|rate|figure|total|cost|fee|quoted?|overcharg\w*|expensive|discount|lower|too (?:much|high)|half|settlement|\d ?%)\b/i.test(
    text,
  ) &&
    !/\b(?:quality|mistakes?|errors?|blurry|wrong (?:colou?r|size|file|version)|redo|revis\w*|late)\b/i.test(
      text,
    )
    ? "price"
    : "work";
}
/** The creator's quick answers when somebody wants to talk, or wants a paper that doesn't exist. */
export const WILL_CALL = "I’ll call them";
export const NO_CALL = "Keep it on email";
export const NO_PAPER = "I don’t have that";
/** Answers that hand over nothing, so nothing may be announced or sent. */
export const emptyHanded = (answer: string) =>
  stands(answer) ||
  answer === NO_PAPER ||
  /^(?:no|nope|none|nothing(?: more to add)?|nahi|n\/?a|(?:i )?(?:don['’]?t|do not) have (?:it|that|this|one|any))[\s.!]*$/i.test(
    answer.trim(),
  );
/** After one of these, nobody is written to again until the creator has decided. */
const handsOff = ["crisis", "unsafe", "bounced", "direct"] as const;
/** Several wordings each. One is never used twice, so no message reads like the same reminder again. */
const say: Partial<Record<Move, ((w: Words) => string)[]>> = {
  ask_date: [
    (w) =>
      w.heard
        ? `Thanks for the update. So we can plan around it, which exact date will ${w.what} be paid?`
        : `Which exact date will ${w.what} be paid? One date you are sure of is enough.`,
    (w) =>
      `We still don’t have a date for ${w.what}, due since ${w.due}. Please pick one you are sure of, even if it is a little later, and we’ll leave you alone until then.`,
    (w) =>
      `A quick one on ${w.what}. Is this week possible? If not, just reply with the day that works.`,
  ],
  remind: [
    (w) =>
      `A small reminder on ${w.what}. Could you send it now, while it’s in front of you? Once it’s done, just reply with the UTR number.`,
    (w) => `${w.what} is still open. If today is busy, who else on your team could send it for you?`,
    (w) => `Putting ${w.what} back at the top of your inbox. Can it go out today?`,
  ],
  ask_reason: [
    (w) =>
      `${w.what} has been open since ${w.due}. What is actually holding it up? If something is missing from our side, we’ll send it today.`,
    (w) =>
      `We’d like to clear whatever is blocking ${w.what}. Is it an approval, a paper, or the budget?`,
    (w) =>
      `Please tell us plainly where ${w.what} is stuck, even if it’s awkward. Most things can be sorted once we know.`,
  ],
  ask_who: [
    (w) =>
      `${w.heard ? "Thanks for telling us. " : ""}Who has to release ${w.what}, and by which date can they do it? If you add them to this email, we’ll take it up with them so it’s off your plate.`,
    (w) =>
      `Could you connect us with the person who approves or releases payments? We’ll explain ${w.what} to them directly.`,
    (w) => `Whose desk is ${w.what} on right now? A name or an email address is enough.`,
  ],
  contact_finance: [
    (w) =>
      `Hello, we’re writing about ${w.what}, which was due on ${w.due}. Is it entered in your system, and which date is it set to be paid? We can resend the invoice and bank details if anything is missing or wrong.`,
    (w) =>
      `Hello, could your payments team check ${w.what}, due since ${w.due}? Please tell us if it is approved, and the date it goes out.`,
    (w) =>
      `Hello, a note for accounts: ${w.what} is still unpaid. Is anything wrong or missing on the invoice, such as a number, a form or an approval?`,
  ],
  send_papers: [
    (w) => `Sending ${w.papers} for ${w.what}. Is anything else needed, and which date will it be paid?`,
    (w) =>
      `Sharing ${w.papers} once more. Please confirm it’s all in order now, and the date ${w.what} will be paid.`,
    (w) =>
      `Did ${w.papers} reach the right person? We’re adding them here again, so ${w.what} can be processed.`,
    (w) =>
      `Here are ${w.papers} one more time for ${w.what}. If accounts needs them in another form, tell us which.`,
  ],
  ask_brand: [
    (w) =>
      `Hello, we’re writing for ${w.who}, who made content for your campaign. ${w.waiting ? `The agency says it is waiting for your payment before paying ${w.what}.` : `The agency hasn’t paid ${w.what} yet.`} Could you tell us if you have already paid them?`,
    (w) =>
      `Hello, following up on our note about ${w.who}’s unpaid campaign work. Is the agency’s payment for this campaign settled from your side?`,
    (w) =>
      `Hello, ${w.who} is still waiting for ${w.what}. Who on your team looks after this agency’s payments, so we can check with them?`,
  ],
  offer_parts: [
    (w) =>
      `${w.short ? "We understand money is tight. " : "If the full amount is difficult right now, we can split it. "}Would two parts work for ${w.what}? Tell us what you can pay this week, and a date for the rest.`,
    (w) =>
      `Even a small first part would help on ${w.what}. What amount can you manage now, and on which dates can the rest come?`,
    (w) =>
      `We don’t want ${w.what} to weigh on you. Would smaller monthly parts be easier? Suggest an amount and a day of the month, and we’ll take it to ${w.who}.`,
    (w) =>
      `What is one amount you could send this week towards ${w.what}, however small? We’ll agree the rest once that is in.`,
  ],
  settle_dispute: [
    (w) =>
      `${w.heard ? "Thank you for being open about it. " : ""}What exactly needs to change? Please list the specific points, so we can sort them out and close ${w.what}.`,
    (w) =>
      `We want to settle this fairly. Which part of the work is the problem, and is the rest of ${w.what} fine to release now?`,
    (w) =>
      `Is anything still open apart from what we’ve covered? If so, please name it, so ${w.what} can be closed properly.`,
    (w) =>
      `We don’t want this to drag on for either side. What is the one thing that would let you release ${w.what}? We’ll take it to ${w.who} today.`,
  ],
  ask_proof: [
    (w) =>
      `${w.heard ? "Thank you. " : ""}We can’t see ${w.what} in the bank yet. Could you share the UTR number and the date, so we can trace it?`,
    (w) =>
      `It still hasn’t arrived. Please check with your bank whether the transfer for ${w.what} went through, and send us the UTR number.`,
    (w) =>
      `Could the transfer have come back, or gone to an older account? Please match the account number with the one on the invoice for ${w.what}.`,
  ],
  hold_work: [
    (w) =>
      `Glad you want to work together again. ${w.who} will start on it as soon as ${w.what} from the last project is paid. Which date can that be?`,
    (w) =>
      `New work is on hold until ${w.what} is cleared. Once it’s in, we can move quickly. When will it be paid?`,
    (w) =>
      `We’d like to get to the new project too. The only thing in the way is ${w.what}. Can it go out this week?`,
  ],
  final_date: [
    (w) =>
      `${w.what} has been due since ${w.due}, and we’ve written several times. Please pay it by ${w.last}, or tell us today what is stopping it.`,
  ],
};
const broken = (w: Words, on: string) =>
  `You had told us ${shortDate(on)} for ${w.what}, and we don’t see it in the bank yet. If it’s already sent, please share the UTR number. If not, which date can we count on this time?`;

/** What to do about each kind of reply, first try to last. */
const ladder: Record<
  Exclude<
    Kind,
    | "stop"
    | "refusal"
    | "denies"
    | "closed"
    | "away"
    | "call"
    | "condition"
    | "who"
    | "direct"
    | "unsafe"
    | "crisis"
    | "bounced"
    | "promise"
    | "question"
    | "dispute"
    | "vague"
    | "other"
  >,
  Move[]
> = {
  claim: ["ask_proof", "ask_proof", "contact_finance", "ask_proof"],
  papers: ["send_papers", "send_papers", "contact_finance", "send_papers", "ask_date"],
  // "It needs a signature" for weeks often means there isn’t enough money for all of it.
  approval: [
    "ask_who",
    "contact_finance",
    "send_papers",
    "ask_who",
    "offer_parts",
    "ask_reason",
    "ask_date",
  ],
  agency: ["ask_date", "ask_brand", "ask_brand", "contact_finance", "ask_brand", "ask_reason"],
  cash: ["offer_parts", "offer_parts", "ask_date", "offer_parts", "contact_finance"],
  // The invoice often never reached the new person, so it goes along once.
  wrong_person: ["contact_finance", "ask_who", "send_papers", "contact_finance", "ask_who"],
  new_work: ["hold_work", "hold_work", "ask_date", "hold_work", "contact_finance"],
  // Forgetting three times usually means something else, so it asks what.
  forgot: ["ask_date", "remind", "ask_reason", "offer_parts", "contact_finance", "ask_date"],
  personal: ["ask_who", "contact_finance", "ask_date", "ask_who"],
};
type Blocker = keyof typeof blockers;
type Known = keyof typeof ladder | "dispute";
/** Reasons that say what is really in the way. The rest only say that nothing has happened yet. */
const reasons = [...Object.keys(ladder), "dispute"] as Kind[];
/** What the creator or the shared chat had already recorded. */
const told: Partial<Record<Blocker, Known>> = {
  missing_document: "papers",
  approval_pending: "approval",
  agency_dependency: "agency",
  cash_shortfall: "cash",
};

const isAsked = (s: Situation, id: AskId) => s.asks.some((a) => a.id === id);
const open = (s: Situation) => s.asks.find((a) => a.answer === undefined && blocking.includes(a.id));

/** The one thing to do now. Pure, so the same situation always gives the same answer. */
export function next(s: Situation): Act {
  const act = decide(s);
  const weekday = new Date(s.today + "T00:00:00Z").getUTCDay();
  // Nobody releases a payment on a weekend, and a message then only annoys.
  if (act.do === "send" && (weekday === 0 || weekday === 6))
    return { do: "wait", until: plus(s.today, weekday === 6 ? 2 : 1) };
  return act;
}
function decide(s: Situation): Act {
  const c = s.deal.recovery!;
  const left = remainingCash(c);
  if (!left || c.closed) return { do: "wait", until: null };
  // The brand answers a different question, so its replies never count as the client's.
  const theBrand = s.mails.filter((m) => fromBrand(s.set, m));
  const mails = s.mails.filter((m) => !theBrand.includes(m) && !m.note);
  const heardIn = mails.filter((m) => m.dir === "in");
  // A no that only the AI heard is checked once before the case ends, because "it hasn't gone out,
  // sorry" can sound like one. "Stop" is never checked. It is simply obeyed.
  const checked = mails.some((m) => m.dir === "out" && plain(m).startsWith(CHECKING));
  const settledSince = (m: Mail) => cleared(m, mails);
  const no = (m: Mail) =>
    !settledSince(m) && !!m.reading?.kinds.some((k) => k === "stop" || k === "refusal");
  for (const kind of handsOff)
    if (s.mails.some((m) => m.reading?.kinds.includes(kind)))
      return isAsked(s, kind) ? { do: "wait", until: null } : { do: "ask", ask: kind };
  const doubted = heardIn.at(-1);
  if (
    doubted &&
    soft(doubted) &&
    !checked &&
    !open(s) &&
    !c.policy.paused &&
    c.contact !== "objected" &&
    s.mails.every((m) => m.reading || m.dir === "out") &&
    !heardIn.some((m) => no(m) && !soft(m))
  ) {
    const denied = doubted.reading!.kinds.includes("denies");
    const what = `${money(left)} for ${s.deal.name}`;
    return {
      do: "send",
      move: denied && s.set.papers.length ? "send_papers" : "ask_reason",
      to: doubted.from ?? s.deal.payer,
      message: denied
        ? `${CHECKING} This is about ${what}, which ${s.set.creator} did for ${s.deal.payer}. It was due on ${shortDate(c.intake.dueDate!)}. ${s.set.papers.length ? `Here are ${list(s.set.papers)}, so you can check. ` : ""}Does it ring a bell, or is there someone else who would know? If it truly isn’t yours, tell us and we won’t write again.`
        : `${CHECKING} Do you mean ${what} won’t be paid, or that it just hasn’t gone out yet? One line is enough, and we’ll go by what you say.`,
      exact: true,
    };
  }
  // They get a week to answer that. Silence after it is taken as the no it sounded like.
  if (doubted && soft(doubted) && checked && !open(s)) {
    const asked = mails.findLast((m) => m.dir === "out" && plain(m).startsWith(CHECKING))!;
    if (mails.indexOf(asked) > mails.indexOf(doubted) && daysBetween(asked.on, s.today) < 7)
      return { do: "wait", until: plus(asked.on, 7) };
  }
  // A no ends it for good. Only the creator can decide what comes after that.
  if (heardIn.some(no))
    return isAsked(s, "stopped") ? { do: "wait", until: null } : { do: "ask", ask: "stopped" };
  // Writing again to somebody who says it isn't theirs would be harassment, whoever is right.
  if (s.mails.some((m) => m.reading?.kinds.includes("denies") && !settledSince(m)))
    return isAsked(s, "denied") ? { do: "wait", until: null } : { do: "ask", ask: "denied" };
  // The creator put this on hold, or somebody there objected. Reading replies still goes on.
  if (c.policy.paused || c.contact === "objected" || c.refusal) return { do: "wait", until: null };
  // A reply nobody has understood yet might be a promise, so nothing goes out before it's read.
  if (s.mails.some((m) => m.dir === "in" && !m.reading)) return { do: "wait", until: plus(s.today, 1) };
  if (open(s)) return { do: "wait", until: null };
  const ended: Act = isAsked(s, "over") ? { do: "wait", until: null } : { do: "ask", ask: "over" };
  // A business that has shut down won't pay because of one more email.
  if (heardIn.some((m) => m.reading!.kinds[0] === "closed")) return ended;

  const out = mails.filter((m) => m.dir === "out");
  const lastOut = out.at(-1);
  const lastIn = heardIn.at(-1);
  const position = (m?: Mail) => (m ? mails.indexOf(m) : -1);
  const fresh = lastIn && position(lastIn) > position(lastOut) ? lastIn : undefined;
  const reading = lastIn?.reading;
  const main = reading?.kinds[0];
  const already = (id: AskId) => !!lastIn && s.asks.some((a) => a.id === id && a.on >= lastIn.on);
  const answers = (id: AskId) => s.asks.filter((a) => a.id === id && a.answer !== undefined);

  /** The last real reason they gave. It stays true through silence and vague answers. */
  const reasonAt = heardIn.findLastIndex((m) => [...reasons, "promise"].includes(m.reading!.kinds[0]));
  const said = heardIn[reasonAt]?.reading!.kinds[0];
  const reason = said === "promise" ? undefined : ((said as Known) ?? told[c.policy.blocker]);
  // How many messages have gone out since they first gave this reason.
  let since = reasonAt;
  while (since > 0 && (heardIn[since - 1].reading!.kinds[0] === said || !isReason(heardIn[since - 1])))
    since--;
  // "Hello" before it was no reason, so the steps for this one start from the first.
  while (since >= 0 && since < reasonAt && heardIn[since].reading!.kinds[0] !== said) since++;
  const tried =
    reasonAt < 0 ? out.length : out.filter((m) => position(m) > position(heardIn[since])).length;

  // A new address is fine inside the same office. Anywhere else, the creator decides.
  const known = (email: string) =>
    !s.set.email ||
    sameOffice(email, s.set.email) ||
    answers("contact").some((a) => /^yes/i.test(a.answer!));
  const given = lastIn?.reading?.contact?.email;
  /** Whoever took this over, or wrote last, is the person to write to from then on. */
  const person = heardIn
    .flatMap((m) => [m.from, m.reading!.contact?.email])
    .findLast((e) => !!e && known(e));

  const words = (): Words => ({
    what: `${money(left)} for ${s.deal.name}`,
    due: shortDate(c.intake.dueDate!),
    who: s.set.creator,
    last: shortDate(plus(s.today, 7)),
    papers: list(s.set.papers),
    heard: !!fresh,
    short: reason === "cash",
    waiting: reason === "agency" || c.policy.blocker === "agency_dependency",
  });
  const times = (move: Move) => out.filter((m) => m.move === move).length;
  const gone = (text: string) => out.some((m) => plain(m).startsWith(text));
  /** The first wording that hasn't gone out yet, so nobody ever gets the same email twice. */
  const unused = (move: Move) => say[move]?.map((line) => line(words())).find((text) => !gone(text));
  const allowed = (move: Move) =>
    !!unused(move) &&
    (move !== "ask_brand" || (s.set.consent.includes(move) && !!s.set.brand && !theBrand.some(no))) &&
    (move !== "hold_work" || s.set.consent.includes(move)) &&
    (move !== "send_papers" || s.set.papers.length > 0) &&
    (move !== "final_date" || (out.length >= 3 && !times("final_date"))) &&
    times(move) < (move === "send_papers" ? 10 : 5);
  /** Papers that have gone out are asked about, not started again from the beginning. */
  const landed = () => {
    const sent = out.findLast((m) => m.move === "send_papers");
    const what = heardIn.findLast((m) => m.reading!.papers.length)?.reading!.papers[0];
    if (!sent || reason !== "papers") return undefined;
    const which = !what
      ? "the papers"
      : covered(what, ["the invoice", "bank details"])
        ? "the invoice and bank details"
        : what === "corrected invoice"
          ? "the corrected invoice"
          : "the papers you asked for";
    const text = `We’ve already sent ${which} for ${words().what}. Has everything reached accounts, and is anything still missing before it can be paid?`;
    return gone(text.slice(0, 40)) ? undefined : text;
  };
  const send = (move: Move, given?: string): Act => {
    const message = given ?? (move === "contact_finance" ? landed() : undefined);
    return {
      do: "send",
      move,
      to:
        move === "ask_brand"
          ? s.set.brand!
          : (person ?? (move === "contact_finance" ? `Accounts at ${s.deal.payer}` : s.deal.payer)),
      message:
        (message ? [message, `To confirm: ${message}`] : []).find((t) => !gone(t)) ??
        unused(move) ??
        message!,
    };
  };
  /** Two reminders to the same silence need days between them. An answer can be answered at once. */
  const tooSoon = (gap: number) => !fresh && !!lastOut && daysBetween(lastOut.on, s.today) < gap;

  if (s.mails.filter((m) => m.dir === "out" && !m.note).length >= MOST) return ended;
  // Nothing is chased before it is due.
  if (c.intake.dueDate! >= s.today) return { do: "wait", until: plus(c.intake.dueDate!, 1) };

  // A promise is left alone until the day after it, then checked at once.
  // Once their paper has just gone out, a day given along with the same request is the thing to respect.
  const justSent =
    main === "papers" &&
    reading!.kinds.includes("promise") &&
    out.some((m) => m.move === "send_papers" && m.on < lastIn!.on && daysBetween(m.on, lastIn!.on) <= 7);
  const promised = main === "promise" || justSent ? reading!.date : null;
  if (promised && fresh) {
    // They named a day, so they hear that it was noted. Once for each day, and never as a question.
    const before = heardIn.slice(0, -1).some((m) => m.reading!.date === promised);
    const notes = s.mails.filter((m) => m.note).length;
    if (
      s.today < promised &&
      !justSent &&
      notes < NOTES &&
      !before &&
      !s.mails.slice(s.mails.indexOf(lastIn!)).some((m) => m.note)
    )
      return {
        do: "send",
        move: "ask_date",
        note: true,
        to: person ?? s.deal.payer,
        message:
          reading!.amount && reading!.amount < left
            ? `Thank you. We’ve noted ${shortDate(promised)} for the first part of ${words().what}. We’ll leave you alone until then, and sort out the rest after that.`
            : `Thank you. We’ve noted ${shortDate(promised)} for ${words().what}, and we’ll leave you alone until then.`,
      };
    if (s.today <= promised) return { do: "wait", until: plus(promised, 1) };
    if (!already("arrived") && !s.asks.some((a) => a.id === "arrived" && a.on > promised))
      return { do: "ask", ask: "arrived" };
    // The creator gets one day to say it came. After that the message itself allows for it.
    const asked = s.asks.findLast((a) => a.id === "arrived")!;
    if (asked.answer === undefined && s.today <= asked.on)
      return { do: "wait", until: plus(asked.on, 1) };
    // A day they moved before it came isn't a day they broke.
    const days = heardIn.filter((m) => m.reading!.kinds[0] === "promise" && m.reading!.date);
    const misses = days.filter((m, i) => m.reading!.date! < (days[i + 1]?.on ?? s.today)).length;
    if (misses >= 3 && allowed("final_date")) return send("final_date");
    if (misses === 2 && allowed("contact_finance")) return send("contact_finance");
    return send("ask_date", broken(words(), promised));
  }

  // The brand says it has paid them, which takes away their reason to wait.
  const brandSays = theBrand.findLast((m) => brandPaid(m.text));
  if (brandSays && !tooSoon(2)) {
    const text = `We checked with the brand, and they tell us their payment for this campaign has been made. Which date will ${words().what} be released?`;
    if (!out.some((m) => plain(m) === text)) return send("ask_date", text);
  }

  // They can't place it. The record has the answer, so they get it at once and the creator isn't asked.
  if (fresh && asksWhich(fresh.text) && !["claim", "dispute", "condition", "call"].includes(main!)) {
    const have = s.set.papers.length > 0;
    const about = [
      `This is about ${words().what}. ${s.set.creator} did this work for ${s.deal.payer}, and the payment was due on ${words().due}. ${have ? `Here are ${words().papers} again, so you can match it. ` : ""}Does that help, and which date will it be paid?`,
      `Sorry if that wasn’t clear. ${s.set.creator} did ${s.deal.name} for ${s.deal.payer}, and ${money(left)} was due on ${words().due}. ${have ? `The details are on ${words().papers}. ` : ""}Is there anything else you need to find it?`,
    ].find((t) => !gone(t));
    if (about) {
      const act = send(have ? "send_papers" : "ask_reason", about);
      return act.do === "send" ? { ...act, exact: true } : act;
    }
  }

  // "The auditors want extra papers" doesn't say which, so it asks before the creator goes looking.
  if (
    fresh &&
    ["vague", "other", "papers"].includes(main!) &&
    !namesIn(fresh.text).length &&
    /\b(?:extra|more|some|additional|other|few|certain) (?:papers?|paperwork|documents?|docs)\b/i.test(
      fresh.text,
    )
  ) {
    const text = `Happy to help with that. Which papers exactly are needed for ${words().what}? Once we know, we’ll get them to you.`;
    if (!gone(text) && allowed("ask_reason")) {
      const act = send("ask_reason", text);
      return act.do === "send" ? { ...act, exact: true } : act;
    }
    // They still can't say which. The creator may know, so they hear it in the client's words.
    if (!s.asks.some((a) => a.id === "papers")) return { do: "ask", ask: "papers" };
  }

  // They left the day to us, so they get one to say yes to.
  if (fresh && asksUsForDay(fresh.text) && !["claim", "promise", "call"].includes(main!)) {
    let day = plus(s.today, 3);
    while ([0, 6].includes(new Date(day + "T00:00:00Z").getUTCDay())) day = plus(day, 1);
    const text = `${SUGGEST} Would ${shortDate(day)} work for ${words().what}? If another day is easier, just tell us which.`;
    if (!out.some((m) => plain(m).startsWith(SUGGEST))) {
      const act = send("ask_date", text);
      return act.do === "send" ? { ...act, exact: true } : act;
    }
  }

  const dispute = settle(s, { heardIn, out, fresh, disputed: c.policy.disputed });
  if (dispute === "ended") return ended;
  if (dispute && main !== "away") {
    if (tooSoon(GAP)) return { do: "wait", until: plus(lastOut!.on, GAP) };
    if (dispute.do === "ask") return { do: "ask", ask: "dispute" };
    if (dispute.text) return send(dispute.move, dispute.text(words()));
    if (allowed("settle_dispute")) return send("settle_dispute");
    return answers("dispute").length < 2 ? { do: "ask", ask: "dispute" } : ended;
  }

  // Someone in trouble gets one kind note, then real time. It is still asked about, just not of them.
  const kind = `We’re sorry to hear that. Please look after things at home first. Is there someone else who could handle ${words().what} meanwhile? If not, we’ll check in with you in a while.`;
  if (fresh && main === "personal" && !out.some((m) => plain(m).startsWith("We’re sorry to hear that")))
    return send("ask_who", kind);

  if (fresh && given && !known(given) && !already("contact")) return { do: "ask", ask: "contact" };

  // "Ok" is not an answer, but it isn't silence either. A person would give it a day or two.
  if (fresh && isNod(fresh.text) && main !== "claim" && daysBetween(fresh.on, s.today) < 2)
    return { do: "wait", until: plus(fresh.on, 2) };

  // Someone asking who we are gets the truth first, every time.
  if (fresh && main === "who") {
    const told = out.some((m) => plain(m).startsWith("This is Collectant"));
    // They want a person, and there is one. The creator hears about it, and they are told so.
    const person = `These emails come from an automated assistant. ${s.set.creator}, who did the work, sees every reply here. If you’d rather speak to ${s.set.creator}, share a number and a time that suit you. If not, which date works for ${words().what}?`;
    if (told && !gone("These emails come from")) {
      const act = send("ask_date", person);
      return act.do === "send" ? { ...act, exact: true } : act;
    }
    if (told && !already("answer")) return { do: "ask", ask: "answer" };
    if (!told) {
      const honest = send(
        "ask_date",
        `This is Collectant, an automated assistant. ${s.set.creator} asked us to follow up on ${words().what}, due on ${words().due}, and sees every reply here. You’re welcome to check this with ${s.set.creator} directly. If it all looks right, which date suits you for the payment?`,
      );
      return honest.do === "send" ? { ...honest, exact: true } : honest;
    }
  }
  // They want to talk, or have just sent the number and time we asked for.
  const offered = (m?: Mail) => !!m && plain(m).includes(" will call you about ");
  const calling = (m: Mail) =>
    m.reading!.kinds[0] === "call" ||
    (["other", "vague", "question"].includes(m.reading!.kinds[0]) &&
      offered(mails.slice(0, position(m)).findLast((x) => x.dir === "out")));
  if (fresh && calling(fresh)) {
    const wishes = heardIn.filter(calling).length;
    const said = answers("wants_call");
    if (said.length < Math.min(wishes, 3)) return { do: "ask", ask: "wants_call" };
    const answer = said.at(-1)!.answer!;
    // The creator has their number now. Nobody is emailed in the days when two people are talking.
    if (answer === WILL_CALL && wishes > 1) {
      if (daysBetween(fresh.on, s.today) < 4) return { do: "wait", until: plus(fresh.on, 4) };
    } else if (!out.some((m) => position(m) > position(fresh))) {
      const act = send(
        "ask_date",
        answer === WILL_CALL
          ? `${s.set.creator} will call you about ${words().what}. Which number and what time suit you best?`
          : answer === NO_CALL
            ? `Could we keep this on email, so nothing gets missed on either side? If anything about ${words().what} is unclear, tell us here. Otherwise, which date will it be paid?`
            : `${answer}\n\nThis is about ${words().what}. Please tell us if that works for you.`,
      );
      // The creator's own word on a call goes out as it is.
      return act.do === "send" ? { ...act, exact: true } : act;
    }
  }

  // Free work or a good review was never part of this. Said kindly, with one word from the creator,
  // and then somebody else is asked. The same demand is never argued about for weeks.
  if (fresh && main === "condition") {
    const lines = [
      `Could we keep the two apart? ${words().what} is for work that was agreed earlier, so let’s close that first. ${s.set.creator} can look at your idea separately after that. Which date works for the payment?`,
      `We understand, and ${s.set.creator} sees every reply here. ${words().what} doesn’t depend on anything new, though. Is something about the original work still open? If not, which date can we note?`,
      `We hear you, and we’d like to keep this simple. ${words().what} stays due for the original work either way. Could you give us a date, or tell us who can decide this today?`,
    ];
    const said = lines.filter((t) => out.some((m) => plain(m).includes(t.slice(0, 28)))).length;
    const heard = answers("answer").at(-1)?.answer;
    if (said === 2 && heard === undefined) return { do: "ask", ask: "answer" };
    if (said < lines.length) {
      const act = send(
        "settle_dispute",
        said === 2 && heard && !emptyHanded(heard) ? `${heard}\n\n${lines[2]}` : lines[said],
      );
      return act.do === "send" ? { ...act, exact: true } : act;
    }
    if (allowed("contact_finance")) return send("contact_finance");
    return ended;
  }

  // The paper doesn't exist, so say that, and ask what else would do.
  const last = answers("papers").at(-1);
  if (
    last?.answer === NO_PAPER &&
    main === "papers" &&
    !tooSoon(GAP) &&
    !out.some((m) => m.on >= last.on)
  )
    return send(
      "ask_reason",
      `We checked with ${s.set.creator}, and that isn’t something we have. What else would let you process ${words().what}?`,
    );
  // A paper the creator has just handed over goes out before anything else. Never an empty hand.
  const handed = last && !emptyHanded(last.answer!) ? last : undefined;
  // Named only in words the client used, because the AI's own label could be wrong.
  const wanted = heardIn
    .findLast((m) => m.on <= (handed?.on ?? "") && m.reading!.papers.length)
    ?.reading!.papers.slice(0, 2)
    .map((p) => p.replace(/^(?:the|an?|your|our|my)\s+/i, "").trim());
  const asked = heardIn.map((m) => m.text.toLowerCase()).join("\n");
  const named =
    !!wanted?.length &&
    wanted.every((p) => p.length <= 40 && /^[\p{L} .-]+$/u.test(p) && asked.includes(p.toLowerCase()));
  const paper =
    named ||
    (!!wanted?.length &&
      wanted.every((p) => ourNames.has(p) && heardIn.some((m) => namesIn(m.text).includes(p))))
      ? list(wanted!.map((p) => "the " + p))
      : "";
  if (
    handed &&
    !tooSoon(GAP) &&
    !out.some((m) => m.move === "send_papers" && m.on >= handed.on) &&
    main !== "away"
  )
    return send(
      "send_papers",
      [
        `${paper ? `Here ${wanted!.length > 1 || /s$/.test(paper) ? "are" : "is"} ${paper}` : "Here is what you asked for"} ${paper ? "for" : "on"} ${words().what}. Is everything in order now, and which date will it be paid?`,
        `Here is the other paper you needed for ${words().what}. Does that complete it, and which date will it be paid?`,
        `Sending the latest paper you asked for on ${words().what}. If this is all, please reply with the payment date.`,
      ][(answers("papers").length - 1) % 3],
    );

  // They got what they asked for and then said nothing clear. It may never have reached the right
  // person, so it goes once more before anything new is asked.
  const gave = s.asks.findLast(
    (x) =>
      !!x.answer &&
      !emptyHanded(x.answer) &&
      (x.id === "papers" ||
        (x.id === "answer" &&
          /\b(?:here (?:is|are)|here['’]s|attached|sending|sharing)\b/i.test(x.answer))),
  );
  const passed = gave && out.find((m) => m.on >= gave.on);
  const heardSince = passed ? heardIn.filter((m) => position(m) > position(passed)) : [];
  if (
    passed &&
    !tooSoon(GAP) &&
    heardSince.every((m) => ["vague", "other"].includes(m.reading!.kinds[0])) &&
    allowed("send_papers")
  ) {
    const again =
      gave.id === "answer"
        ? `In case this didn’t reach you:\n${gave.answer}\n\nDid it get to the person who needs it? Please tell us if anything else is missing before ${words().what} can be paid.`
        : `In case it didn’t reach the right person, we’re sending ${paper || "what you asked for"} again for ${words().what}. Did it arrive, and is anything else missing before this can be paid?`;
    // Only as the very next message, so it never comes back weeks later.
    if (lastOut === passed && !gone(again)) return send("send_papers", again);
  }

  // What to say about the reason, first try to last. Every few messages it changes the person.
  const onReason = () => {
    if (!reason || reason === "dispute") return undefined;
    const steps =
      reason === "wrong_person" && !person ? (["ask_who", ...ladder[reason]] as Move[]) : ladder[reason];
    const from = tried % steps.length;
    return [...steps.slice(from), ...steps.slice(0, from)].find(allowed);
  };
  /** The step used least so far, in this order when several are level. */
  const least = (moves: Move[]) =>
    moves
      .filter((m) => allowed(m) && m !== lastOut?.move)
      .sort((a, b) => times(a) - times(b) || moves.indexOf(a) - moves.indexOf(b))[0];

  if (fresh && main) {
    if (main === "away") {
      // Leave months from now is no reason to wait months from today.
      const far = !!reading!.date && daysBetween(fresh.on, reading!.date) > 28;
      const back = plus(reading!.date && !far ? reading!.date : plus(fresh.on, 3), 1);
      if (s.today < back) return { do: "wait", until: back };
    } else if (main === "question") {
      // Three answers that didn't settle it mean a fourth won't either.
      if (!already("answer")) return answers("answer").length < 3 ? { do: "ask", ask: "answer" } : ended;
      const reply = answers("answer").at(-1)!.answer!;
      if (emptyHanded(reply)) {
        const move = least([...stalling]);
        return move ? send(move) : ended;
      }
      return send(
        "ask_reason",
        `${reply}\n\nWith that cleared up, which date will ${words().what} be paid?`,
      );
    } else {
      if (main === "papers") {
        const gave = answers("papers");
        // Papers they asked for before the creator's last answer have been dealt with.
        const before = heardIn
          .filter((m) => m.on <= (gave.at(-1)?.on ?? "") && m !== lastIn)
          .flatMap((m) => m.reading!.papers);
        const missing = reading!.papers.filter(
          (p) => !covered(p, s.set.papers) && !before.some((b) => samePaper(p, b)),
        );
        const sends = out.filter(
          (m) =>
            m.move === "send_papers" &&
            m.on >= (gave.at(-1)?.on ?? "") &&
            position(m) > position(heardIn[0]),
        ).length;
        // A paper Collectant holds goes out three times before the creator is bothered about it. When
        // they don't say which one, it is probably something else.
        // A file that won't open is sent again once, then the creator makes a fresh copy.
        const enough = unreadable(lastIn!.text) ? 1 : reading!.papers.length ? 3 : gave.length ? 2 : 1;
        const need = missing.length > 0 || !s.set.papers.length || sends >= enough;
        if (need && !already("papers")) return gave.length < 3 ? { do: "ask", ask: "papers" } : ended;
        // They need a paper and named the day, so they get the paper and nobody asks for a day again.
        const day = reading!.kinds.includes("promise") && reading!.date;
        const text = `Of course. Here are ${words().papers} for ${words().what}. We’ve noted ${shortDate(day || s.today)}, thank you.`;
        if (day && day >= s.today && allowed("send_papers") && !gone(text)) {
          const act = send("send_papers", text);
          return act.do === "send" ? { ...act, exact: true } : act;
        }
        if (allowed("send_papers")) return send("send_papers");
      }
      if (main === "claim" && !already("arrived")) return { do: "ask", ask: "arrived" };
      const empty = main === "vague" || main === "other";
      const vague = heardIn.filter((m) => ["vague", "other"].includes(m.reading!.kinds[0])).length;
      if (vague >= 8) return ended;
      // An agency that keeps saying nothing is often waiting for its brand and shy to say so. The
      // creator has already agreed to this one friendly question.
      if (empty && !reason && vague >= 2 && !times("ask_brand") && allowed("ask_brand"))
        return send("ask_brand");
      // Still no reason after a few answers, or the one they gave led nowhere. People rarely say
      // out loud that they weren't happy, or that the invoice never came. So it asks, once each.
      if (empty && (!reason ? vague >= 3 : tried >= 3 && (reason === "cash" || reason === "forgot"))) {
        const text = doubts(words(), speaks(mails)).find(
          ([move, t]) => allowed(move) && move !== lastOut?.move && reason !== about[move] && !gone(t),
        );
        if (text) {
          const act = send(text[0], text[1]);
          return act.do === "send" ? { ...act, exact: true } : act;
        }
      }
      // A cheque has no UTR. Its number and the courier slip are what can be traced.
      if (main === "claim" && /\b(?:cheque|courier)\b/i.test(lastIn!.text)) {
        const text = `Thank you. The cheque for ${words().what} hasn’t reached us. Could you share the cheque number, the day it was sent and the courier slip? If it’s lost, a bank transfer may be quicker, and we can send the details again.`;
        if (!gone(text) && allowed("ask_proof")) {
          const act = send("ask_proof", text);
          return act.do === "send" ? { ...act, exact: true } : act;
        }
      }
      const move =
        // Something moved, so a date is the natural next thing. If that got nothing, back to the reason.
        empty && reason && lastOut?.move !== "ask_date" && allowed("ask_date")
          ? "ask_date"
          : (onReason() ??
            (allowed(stalling[(vague - 1) % 4]) && stalling[(vague - 1) % 4] !== lastOut?.move
              ? stalling[(vague - 1) % 4]
              : least([...stalling])));
      if (move) return send(move);
    }
  }

  // Two months without a date is the honest point to tell the creator, unless they are still talking.
  const talking = !!lastIn && daysBetween(lastIn.on, s.today) <= 14;
  // Friendly replies that never hold a day or a next step are still not a payment.
  const moving = heardIn.some(
    (m) =>
      daysBetween(m.on, s.today) <= 28 &&
      m.reading!.kinds.some((k) => ["promise", "claim", "papers", "approval", "call"].includes(k)),
  );
  if (out.length && daysBetween(out[0].on, s.today) >= (talking && moving ? LONGER : LONGEST))
    return ended;
  // Nobody has answered the last message.
  const quiet = out.filter((m) => position(m) > position(lastIn)).length;
  // The longer they stay silent, the longer the wait.
  const gap = main === "personal" && quiet < 2 ? 10 : quiet < 3 ? GAP : 7;
  if (tooSoon(gap)) return { do: "wait", until: plus(lastOut!.on, gap) };
  if (quiet && lastOut && plain(lastOut).includes(" will call you about ") && allowed("ask_date"))
    return send(
      "ask_date",
      `Did you and ${s.set.creator} get to speak? If yes, which date was agreed for ${words().what}? If not, please share a number and a time that suit you.`,
    );
  const calls = s.asks.filter((a) => a.id === "call");
  if (
    quiet >= 2 &&
    (!calls.length || // A creator who never got to the first call isn't handed a second one.
      (calls.length === 1 &&
        calls[0].answer !== undefined &&
        daysBetween(calls[0].on, s.today) >= CALL_AGAIN))
  )
    return { do: "ask", ask: "call" };
  const step = s.plan.steps.find(
    (x) => x.state === "waiting" && x.move !== "change_channel" && allowed(x.move),
  );
  // The approved messages were written for a client who says nothing. Once they've talked, they're stale.
  if (step && !lastIn) {
    // The creator approved these days, so they hold until a reply changes things.
    if (step.on > s.today) return { do: "wait", until: step.on };
    return {
      do: "send",
      move: step.move,
      to: step.move === "ask_brand" ? s.set.brand! : step.to,
      message: wording({ ...step, on: s.today }),
      planned: true,
    };
  }
  if (quiet >= 6) return ended;
  const move =
    onReason() ??
    least(["ask_reason", "contact_finance", "ask_who", "offer_parts", "ask_brand", "ask_date"]) ??
    (allowed("final_date") ? "final_date" : undefined);
  // One clear last date is fair when nobody has named a problem.
  if (!reason && quiet >= 3 && allowed("final_date")) return send("final_date");
  return move ? send(move) : ended;
}

/**
 * While they are unhappy with the work, asking for a date only makes it worse. This finds out what
 * is wrong, takes it to the creator once, and passes the answer on.
 */
function settle(
  s: Situation,
  now: { heardIn: Mail[]; out: Mail[]; fresh?: Mail; disputed: boolean },
): null | "ended" | { do: "ask" } | { do: "send"; move: Move; text?: (w: Words) => string } {
  const { heardIn, out, fresh } = now;
  const at = heardIn.findLastIndex((m) => m.reading!.kinds.includes("dispute"));
  const last = heardIn[at];
  // They have named a day, or a different reason, since then.
  if (last && heardIn.slice(at + 1).some((m) => isReason(m) || m.reading!.kinds[0] === "promise"))
    return null;
  if (!last && !now.disputed) return null;
  const asked = s.asks.filter((a) => a.id === "dispute");
  const heard = asked.findLast((a) => a.answer !== undefined);
  const news = !!last && fresh === last && !asked.some((a) => a.on >= last.on);
  // They named the exact thing, so only the creator can put it right or say it's fine as it is.
  const exact = news && (last.reading!.papers.length > 0 || saysWhat(last.text));
  if (!heard) {
    const tries = out.filter((m) => m.move === "settle_dispute").length;
    return exact || (news && tries) || tries >= 2
      ? { do: "ask" }
      : { do: "send", move: "settle_dispute" };
  }
  const answer = heard.answer!;
  const agreed = stands(answer);
  const topic = answer === AMOUNT_AGREED ? "price" : complaintAbout(last?.text ?? "");
  // The same answer given twice still counts as passed on.
  const shared = out.filter((m) =>
    agreed ? STOOD.some((t) => plain(m).includes(t)) : ("\n" + plain(m)).includes(`\n${answer}\n`),
  ).length;
  if (!shared)
    return {
      do: "send",
      move: agreed ? "settle_dispute" : "send_papers",
      text: (w) =>
        agreed
          ? topic === "price"
            ? `We checked with ${w.who}, and ${w.what} ${STOOD[1]}. If you remember a different figure, what was it, and where was it agreed? A message or an email is enough, and we’ll go through it together.`
            : topic === "unused"
              ? `We checked with ${w.who}. We understand plans change, but the work ${STOOD[2]}, so ${w.what} covers making it even if it wasn’t used. Is anything about the work itself still open, or does someone else need to decide this?`
              : `We checked with ${w.who}, who ${STANDS}. We do want to get this right before ${w.what} is settled. Could you name the one or two things that don’t match?`
          : `${answer}\n\nCould you take a look and tell us if this settles it, so ${w.what} can be closed?`,
    };
  // They have already said exactly what is wrong. Asking again would only show nobody listened.
  const clear =
    !agreed || heardIn.some((m) => m.reading!.kinds.includes("dispute") && m.reading!.papers.length > 0);
  if (agreed) {
    // Still unhappy after hearing that, so the creator decides again before anybody gives up.
    if (news) return asked.length < 3 ? { do: "ask" } : "ended";
    // They have answered since and named nothing more. The case goes on instead of asking for weeks.
    const passed = out.findLast((m) => STOOD.some((t) => plain(m).includes(t)))!;
    if (fresh && fresh !== last && s.mails.indexOf(fresh) > s.mails.indexOf(passed)) return null;
    return { do: "send", move: "settle_dispute" };
  }
  // The fix may have been missed, so it goes twice more before the creator is asked again.
  if (shared < 3)
    return {
      do: "send",
      move: "send_papers",
      text: (w) =>
        shared === 1
          ? `Sending this again in case it was missed:\n${answer}\n\nCould you check it, and tell us if anything is still not right? If it’s fine, we can close ${w.what}.`
          : `This is what was changed for you:\n${answer}\n\nIs it settled now? A yes is enough, or tell us the one thing that is still open, so we can close ${w.what}.`,
    };
  if (news && asked.length < 3) return { do: "ask" };
  return clear ? "ended" : { do: "send", move: "settle_dispute" };
}
/** For someone who answers and says nothing. */
const about: Partial<Record<Move, Known>> = {
  settle_dispute: "dispute",
  send_papers: "papers",
  ask_proof: "claim",
};
/** Quiet reasons nobody likes to name, asked in a way that is easy to say yes to. */
const doubts = (w: Words, lang: "en" | "hi"): [Move, string][] =>
  lang === "hi"
    ? [
        [
          "settle_dispute",
          `Ek seedha sawaal: kaam mein kuch aisa tha jo aapko theek nahi laga, ya amount par kuch baat karni hai? Khul kar bata dijiye, usse ${w.what} ki baat jaldi suljhegi.`,
        ],
        [
          "send_papers",
          `Ho sakta hai invoice sahi jagah pahuncha hi na ho, isliye ${w.what} ke liye ${w.papers} phir se bhej rahe hain. Naam, amount ya kisi aur cheez mein kuch badalna hai kya?`,
        ],
        [
          "ask_proof",
          `Kya aapki team mein kisi ko laga ki ${w.what} ja chuke hain? Agar haan, to UTR number bhej dijiye. Agar nahi, to bas bata dijiye, koi baat nahi.`,
        ],
      ]
    : [
        [
          "settle_dispute",
          `Can we ask something directly? Was there anything about the work, or the amount, that didn’t sit right with you? It’s fine to say so, and it would help us close ${w.what} fairly.`,
        ],
        [
          "send_papers",
          `In case the invoice never reached the right person, here are ${w.papers} again for ${w.what}. Does anything on them need to change, such as the name, the amount or a missing form?`,
        ],
        [
          "ask_proof",
          `Could it be that someone on your team thinks ${w.what} has already gone out? If so, the UTR number would settle it. If not, just say so, and that’s completely fine.`,
        ],
      ];
const stalling: Move[] = ["ask_reason", "ask_date", "contact_finance", "ask_who"];
/** A no that only the AI heard. */
export const soft = (m: Mail) => !!m.reading?.unsure && !m.reading.kinds.includes("stop");
/** They were asked whether they really meant no, and have answered something since. */
export function cleared(m: Mail, mails: Mail[]) {
  const at = mails.findIndex((x) => x.dir === "out" && plain(x).startsWith(CHECKING));
  return soft(m) && at > mails.indexOf(m) && mails.slice(at).some((x) => x.dir === "in");
}
export const SUGGEST = "Happy to suggest one.";
export const CHECKING = "We don’t want to misread you, so just to be sure.";
const STANDS = "feels the work matches what was agreed";
const STOOD = [STANDS, "is the amount on record", "was made and delivered for you"];
const plain = (m: Mail) => m.draft ?? m.text;
const isReason = (m: Mail) => reasons.includes(m.reading!.kinds[0]);
/** Only a plain statement that the brand has paid. Anything else is left for the creator to read. */
export const brandPaid = (text: string) =>
  /\b(?:paid|cleared|released|settled|transferred|processed)\b/i.test(text) &&
  !/\b(?:not|n['’]t|yet|pending|will|would|soon|once|after|if|when|whether|to be|partly|partial|nahi|nahin)\b|\?/i.test(
    text,
  );
const list = (items: string[]) =>
  items.length < 3 ? items.join(" and ") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
const shared =
  /@(?:gmail|googlemail|yahoo|ymail|outlook|hotmail|live|icloud|proton|protonmail|rediffmail|zoho)\./i;
export const sharedMailbox = (email: string) => shared.test(email);
/** The same address, or the same company's domain. Free mailboxes only match exactly. */
export function sameOffice(a: string, b: string) {
  const [x, y] = [a.trim().toLowerCase(), b.trim().toLowerCase()];
  return x === y || (!shared.test(x) && x.split("@")[1] === y.split("@")[1]);
}

const fixed =
  /sign|hard|confirm|cancel|match|swift|purpose|physical|revis|correct|gst|tds|p\.?o\.?\b|wrong/i;
/** The same paper asked for again, perhaps in other words. A corrected one is a different paper. */
export function samePaper(a: string, b: string) {
  const terms = (t: string): string[] => t.toLowerCase().match(/[a-z]{3,}/g) ?? [];
  return fixed.test(a) === fixed.test(b) && terms(a).some((t) => terms(b).includes(t));
}

/** The brand behind an agency answers a different question from the client. */
export const fromBrand = (set: Settings, m: Mail) =>
  m.dir === "in" &&
  !!m.from &&
  !!set.brand?.includes("@") &&
  sameOffice(m.from, set.brand) &&
  !(set.email && sameOffice(set.email, set.brand));

/** Whether a paper they named is one Collectant already holds. */
export function covered(asked: string, have: string[]) {
  // A bill in another name has to be made again, and nobody here holds their electricity bill.
  if (
    /\bin (?:my|our|the|your|his|her|a|an?other|new|correct|right|company)\b.{0,25}\bname\b|\b(?:electricity|light|phone|water|gas|rent)\b.{0,10}\bbill\b/i.test(
      asked,
    )
  )
    return have.some((h) => h.toLowerCase() === asked.toLowerCase());
  const kinds: [RegExp, RegExp][] = [
    [/invoice|bill/i, /invoice|bill/i],
    [/bank|account|ifsc|upi/i, /bank|account/i],
  ];
  // "Your GST number" is on the bill that has the tax number.
  if (/^(?:the |your )?(?:gst(?:in)?|tax)(?: number| no\.?| id)?$/i.test(asked.trim()))
    return have.some((h) => /\b(?:gst(?:in)?|tax)\b/i.test(h));
  // "Signed invoice/signature" is "the signed invoice" the creator has already sent.
  const name = (p: string) =>
    p
      .toLowerCase()
      .replace(/^\s*(?:the|your|a|an) /, "")
      .trim();
  if (fixed.test(asked))
    return have.some((h) =>
      [asked, ...asked.split(/\s*\/\s*|\s+or\s+/)].some((p) => name(p) === name(h)),
    );
  return have.some(
    (h) =>
      h.toLowerCase().includes(asked.toLowerCase()) ||
      kinds.some(([a, b]) => a.test(asked) && b.test(h)),
  );
}

/** What a reply puts on the case. Money is never recorded from words, only from the creator. */
export function toRecord(reading: Reading, deal: Deal, today: string): Change[] {
  const c = deal.recovery!;
  const left = remainingCash(c);
  const source = "Their email reply";
  const blocker = {
    papers: "missing_document",
    approval: "approval_pending",
    agency: "agency_dependency",
    cash: "cash_shortfall",
  } as const;
  const changes: Change[] = reading.kinds.flatMap((kind): Change[] => {
    if (kind === "promise" && reading.date)
      return [
        {
          type: "update",
          action: "promise",
          amount: Math.min(reading.amount ?? left, left),
          date: reading.date,
          source,
        },
      ];
    if (kind === "claim") return [{ type: "update", action: "claim", source }];
    if (kind === "dispute") return [{ type: "update", action: "dispute", source }];
    if (kind === "refusal" && !reading.unsure)
      return [{ type: "update", action: "refusal", amount: left, source }];
    if (kind === "stop") return [{ type: "update", action: "object", source }];
    if (kind in blocker && c.policy.blocker !== blocker[kind as keyof typeof blocker])
      return [
        { type: "update", action: "blocker", blocker: blocker[kind as keyof typeof blocker], source },
      ];
    return [];
  });
  return changes.filter((change) => {
    try {
      validateNewAction(deal, { on: today, change });
      return true;
    } catch {
      return false;
    }
  });
}

/** Marks the first waiting step of this kind, wherever it is in the plan. */
export function sentStep(plan: Plan, move: Move, today: string): Plan {
  const at = plan.steps.findIndex((s) => s.state === "waiting" && s.move === move);
  if (at < 0) return plan;
  // Skipped steps before it stay out of the way: markSent always takes the first one waiting.
  const steps = plan.steps.filter((s, i) => i >= at || s.state === "sent");
  return markSent({ ...plan, steps }, today);
}
