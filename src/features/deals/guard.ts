import { daysBetween } from "../collections/ageing";
import { remainingCash } from "../collections/collectant-workflow";
import { brandPaid, fromBrand, GAP, MOST, sameOffice, type Act, type Situation } from "./autopilot";
import { faults } from "./case-plan";
import { shortDate } from "./dates";
import { money } from "./model";
import { daysNamed } from "./reply-reading";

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
  if (c.refusal || theirs.some((m) => m.reading?.kinds.some((k) => k === "stop" || k === "refusal")))
    found.push("they said no, or asked for no more messages");
  if (ins.some((m) => m.reading?.kinds.includes("denies")))
    found.push("they say they don’t know the creator");
  if (ins.some((m) => !m.reading)) found.push("a reply hasn’t been read yet");
  if (c.intake.dueDate! >= s.today) found.push("it isn’t due yet");
  if (outs.length >= MOST) found.push("too many messages have gone out");
  if ([0, 6].includes(new Date(s.today + "T00:00:00Z").getUTCDay())) found.push("it’s the weekend");
  if (last?.dir === "out" && daysBetween(last.on, s.today) < GAP)
    found.push("the last message is too recent");
  const answer = ins.findLast((m) => !fromBrand(s.set, m))?.reading;
  if (answer?.kinds[0] === "promise" && answer.date && answer.date >= s.today)
    found.push("they still have time to keep their promise");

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
    (text, a) => (a.answer ? text.replaceAll(a.answer, " ") : text),
    act.message,
  );
  const facts = [money(left), money(c.intake.cashDueMinor), ...ins.map((m) => m.text)].join("\n");
  found.push(...faults(words, act.move, facts));
  if (shaming.test(words)) found.push("shames or threatens them");
  if (outs.some((m) => m.text.startsWith(act.message) || m.draft?.startsWith(act.message)))
    found.push("this exact message has already gone out");
  const allowed = new Set([
    c.intake.dueDate!,
    ...ins.flatMap((m) => (m.reading?.date ? [m.reading.date] : [])),
    ...(c.policy.promise ? [c.policy.promise.date] : []),
  ]);
  const days = daysNamed(words.replaceAll(shortDate(c.intake.dueDate!), " "), s.today);
  if (act.move !== "final_date" && !act.planned && days.some((d) => !allowed.has(d) && d !== s.today))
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
