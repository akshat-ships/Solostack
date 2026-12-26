import { daysBetween } from "../collections/ageing";
import { remainingCash } from "../collections/collectant-workflow";
import {
  brandPaid,
  CHECKING,
  cleared,
  fromBrand,
  GAP,
  MOST,
  NOTES,
  sameOffice,
  soft,
  stands,
  SUGGEST,
  type Act,
  type Situation,
} from "./autopilot";
import { faults, rupees } from "./case-plan";
import { shortDate } from "./dates";
import { money } from "./model";
import { daysNamed } from "./reply-reading";
import { asksUsForDay, cannotPass } from "./signals";

type Send = Extract<Act, { do: "send" }>;

const shaming =
  /\b(?:shame(?:less|ful)?|expose|name and shame|go(?:ing)? public|post (?:this online|about you)|fraud|cheat(?:er|ed|ing)?|thie(?:f|ves)|scam(?:mer)?|liar|lying|blacklist|defaulter|consequences|or else|beg(?:ging)?)\b/i;

/**
 * The last check before an email leaves. Fixed rules, no AI, and it trusts nothing that came
 * before it. Returns every reason this message must not go, so an empty list means it may.
 */
export function mustNotSend(act: Send, s: Situation): string[] {
  const c = s.deal.recovery!;
  const left = remainingCash(c);
  const found: string[] = [];
  const ins = s.mails.filter((m) => m.dir === "in");
  const outs = s.mails.filter((m) => m.dir === "out");
  const last = s.mails.at(-1);

  // Whether to write at all.
  if (!left || c.closed) found.push("nothing is owed");
  if (c.contact !== "authorized") found.push("the creator hasn’t approved this case");
  if (c.policy.paused) found.push("this case is on hold");
  const theirs = ins.filter((m) => fromBrand(s.set, m) === (act.move === "ask_brand"));
  // One message may ask whether an unclear no was meant. Anything clearer, or a second time, may not.
  const asking =
    act.message.startsWith(CHECKING) &&
    !outs.some((m) => (m.draft ?? m.text).startsWith(CHECKING)) &&
    !!last &&
    soft(last);
  const over = (m: (typeof ins)[0]) => cleared(m, s.mails) || (asking && soft(m));
  if (
    c.refusal ||
    theirs.some((m) => !over(m) && m.reading?.kinds.some((k) => k === "stop" || k === "refusal"))
  )
    found.push("they said no, or asked for no more messages");
  if (ins.some((m) => !over(m) && m.reading?.kinds.includes("denies")))
    found.push("they say they don’t know the creator");
  if (ins.some((m) => !m.reading)) found.push("a reply hasn’t been read yet");
  if (c.intake.dueDate! >= s.today) found.push("it isn’t due yet");
  const notes = outs.filter((m) => m.note).length;
  if (outs.length - notes >= MOST || (act.note && notes >= NOTES))
    found.push("too many messages have gone out");
  if ([0, 6].includes(new Date(s.today + "T00:00:00Z").getUTCDay())) found.push("it’s the weekend");
  const lastTry = s.mails.findLast((m) => !m.note);
  if (lastTry?.dir === "out" && daysBetween(lastTry.on, s.today) < GAP)
    found.push("the last message is too recent");
  const answer = ins.findLast((m) => !fromBrand(s.set, m))?.reading;
  const waiting = answer?.kinds[0] === "promise" && !!answer.date && answer.date >= s.today;
  if (waiting && !act.note) found.push("they still have time to keep their promise");
  // A thank-you is only that. It can't be a way to chase somebody early.
  if (act.note && (!waiting || last?.dir !== "in" || act.message.includes("?")))
    found.push("isn’t only a thank-you");

  // Who it goes to.
  if ((act.move === "ask_brand" || act.move === "hold_work") && !s.set.consent.includes(act.move))
    found.push("the creator hasn’t agreed to this step");
  if (act.to.includes("@") && s.set.email) {
    const agreed = s.asks.some((a) => a.id === "contact" && /^yes/i.test(a.answer ?? ""));
    if (![s.set.email, s.set.brand ?? ""].some((e) => e && sameOffice(e, act.to)) && !agreed)
      found.push("the creator hasn’t approved this address");
  }
  if (act.move !== "ask_brand" && s.set.brand?.includes("@") && sameOffice(act.to, s.set.brand))
    if (!s.set.email || !sameOffice(s.set.email, s.set.brand))
      found.push("this message isn’t for the brand");

  // What it says. The creator's own answers are theirs to word, so only our words are checked.
  const words = s.asks.reduce(
    (text, a) => (a.answer && a.id !== "wordless" ? text.replaceAll(a.answer, " ") : text),
    act.message,
  );
  const facts = [money(left), money(c.intake.cashDueMinor), ...ins.map((m) => m.text)].join("\n");
  found.push(...faults(words, act.move, facts));
  // The creator's words go out in our name, so they can't threaten or insult anyone either.
  if (cannotPass(act.message)) found.push("carries a threat, an insult or a secret");
  if (/\b(?:otp|cvv|upi pin|password|card number)\b/i.test(words))
    found.push("asks for something secret");
  // Account numbers only ever come from the creator's own papers, never from our words.
  if (/\d{9,}|\b[A-Z]{4}0[A-Z0-9]{6}\b|[\w.-]+@[a-z]{2,}/i.test(words.replace(/\s(?=\d)/g, "")))
    found.push("has an account number or address in it");
  if (
    /\b(?:real person|not (?:a |an )?(?:bot|robot|ai|assistant)|(?:am|are) (?:a )?human)\b/i.test(words)
  )
    found.push("pretends to be a person");
  // While a complaint is open, the money waits until the complaint has an answer.
  const complaint = ins.findLast((m) => m.reading?.kinds.includes("dispute"));
  if (
    complaint &&
    complaint === ins.at(-1) &&
    act.move !== "ask_brand" &&
    !s.asks.some((a) => a.id === "dispute" && a.answer && !stands(a.answer) && a.on >= complaint.on) &&
    /\b(?:which|what|kis|kaun si|kaun sa) (?:exact )?(?:date|day|din)\b/i.test(words)
  )
    found.push("asks for a date while their complaint is still open");
  if (shaming.test(words)) found.push("shames or threatens them");
  if (outs.some((m) => m.text.startsWith(act.message) || m.draft?.startsWith(act.message)))
    found.push("this exact message has already gone out");
  const allowed = new Set([
    c.intake.dueDate!,
    ...ins.flatMap((m) => (m.reading?.date ? [m.reading.date] : [])),
    ...(c.policy.promise ? [c.policy.promise.date] : []),
  ]);
  const days = daysNamed(words.replaceAll(shortDate(c.intake.dueDate!), " "), s.today);
  // One day this week may be offered, only when they asked us to name it in their last message.
  const theyAsked =
    last?.dir === "in" &&
    asksUsForDay(last.text) &&
    act.message.startsWith(SUGGEST) &&
    days.length === 1 &&
    daysBetween(s.today, days[0]) <= 7;
  if (
    act.move !== "final_date" &&
    !act.planned &&
    !theyAsked &&
    days.some((d) => !allowed.has(d) && d !== s.today)
  )
    found.push("names a day that nobody has mentioned");
  if (/\byou had told us\b/i.test(words) && !answerDates(s).length)
    found.push("mentions a promise they never made");
  if (
    /\bthey tell us their payment\b/i.test(words) &&
    !ins.some((m) => fromBrand(s.set, m) && brandPaid(m.text))
  )
    found.push("says the brand has paid, and it hasn’t said so");
  if (/\bseveral times\b/i.test(words) && outs.length < 3)
    found.push("says we wrote several times, and we didn’t");
  if (/^thank/i.test(words) && last?.dir === "out") found.push("thanks somebody who hasn’t written");
  return [...new Set(found)];
}
const answerDates = (s: Situation) =>
  s.mails.filter((m) => m.dir === "in" && m.reading?.kinds.includes("promise") && m.reading.date);

const words = (t: string): string[] => t.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
/** The share of three-word runs that were already used in an earlier email. */
export function echo(text: string, before: string[]) {
  const runs = (t: string) => {
    const w = words(t);
    return w.slice(2).map((_, i) => w.slice(i, i + 3).join(" "));
  };
  const mine = runs(text);
  const old = new Set(before.flatMap(runs));
  return mine.length ? mine.filter((r) => old.has(r)).length / mine.length : 0;
}
const numbers = (t: string) => t.replace(/(\d),(?=\d)/g, "$1").match(/\d+/g) ?? [];

/** Every fixed reason a rewritten message can't replace the plain one. */
export function badRewrite(text: string, act: Send, s: Situation): string[] {
  const found = mustNotSend({ ...act, message: text }, s);
  const draft = act.message;
  if (rupees(draft).some((n) => !rupees(text).includes(n))) found.push("leaves out the amount");
  const days = daysNamed(text, s.today);
  // The old due date can go unsaid. A day that is still coming can't.
  if (daysNamed(draft, s.today).some((d) => d > s.today && !days.includes(d)))
    found.push("leaves out a date");
  if (days.some((d) => !daysNamed(draft, s.today).includes(d))) found.push("adds a date");
  const known = new Set(numbers([draft, ...s.mails.map((m) => m.text)].join("\n")));
  if (numbers(text).some((n) => !known.has(n))) found.push("adds a number");
  if (/\bUTR\b/i.test(draft) && !/\bUTR\b/i.test(text)) found.push("leaves out the UTR request");
  if (/\?/.test(draft) && !/\?/.test(text)) found.push("asks nothing");
  if ((text.match(/\?/g) ?? []).length > 2) found.push("asks too much");
  const size = words(text).length;
  if (size < 10 || size > 95) found.push("is the wrong length");
  if (/^\s*\p{Ll}/u.test(text)) found.push("starts without a capital");
  if (/https?:|www\.|\*\*|^\s*[-•]/m.test(text)) found.push("has a link or formatting");
  if (/\p{Extended_Pictographic}/u.test(text)) found.push("has an emoji");
  if (/\b(?:kindly|gentle reminder|hope this (?:email )?finds|earliest convenience)\b/i.test(text))
    found.push("has a stock phrase");
  // "main" is only Hindi for "I" with a verb to match. In English it is an ordinary word.
  const lone =
    /\b(?:I|I['’]m|[Mm]y|[Mm]ine|[Mm]era|[Mm]eri|[Mm]ujhe|[Mm]ain(?=\b.{0,60}\b(?:hoon|hun|raha|rahi|chaht[ai]|karung[ai])))\b/;
  if (lone.test(text) && !lone.test(draft)) found.push("speaks as the creator");
  if (/\b(?:tu|tera|tujhe|abe|yaar)\b/i.test(text)) found.push("is too familiar");
  if (
    echo(
      text,
      s.mails.filter((m) => m.dir === "out").map((m) => m.text),
    ) > 0.5
  )
    found.push("repeats an earlier email");
  return found;
}
