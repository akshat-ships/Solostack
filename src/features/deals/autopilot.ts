import { daysBetween } from "../collections/ageing";
import { remainingCash } from "../collections/collectant-workflow";
import { markSent, wording, type Plan } from "./case-plan";
import type { Move } from "./collect-rules";
import { shortDate } from "./dates";
import { money, validateNewAction, type Change, type Deal } from "./model";
import type { Kind, Reading } from "./reply-reading";

/**
 * Runs an approved case by itself. It only decides: the AI reads replies and writes the plan, but
 * which step comes next, how often, and when to stop are fixed here and easy to test.
 */

export type Mail = {
  dir: "out" | "in";
  on: string;
  text: string;
  move?: Move;
  to?: string;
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
} as const;
export type AskId = keyof typeof questions;
export type Asked = { id: AskId; on: string; answer?: string };
/** Everything waits for these. The others run alongside, so a busy creator never holds up the money. */
export const blocking: AskId[] = ["contact", "papers", "dispute", "answer", "stopped", "over"];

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
  | { do: "send"; move: Move; to: string; message: string; planned?: boolean }
  | { do: "ask"; ask: AskId }
  | { do: "wait"; until: string | null };

const plus = (date: string, days: number) => {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
/** Steps that sound like pressure, so they wait while there is an honest problem on the table. */
const pressing: Move[] = ["final_date"];
/** Days without an answer before the next message. */
export const GAP = 5;
/** Days of trying before Collectant says plainly that it isn't working. */
export const LONGEST = 56;
/** Never more than this many messages on one case. */
export const MOST = 14;

type Words = {
  what: string;
  due: string;
  who: string;
  last: string;
  brand: string;
  papers: string;
  /** They have just written, so thanking them is true. */
  heard: boolean;
  /** They said themselves that money is short. */
  short: boolean;
};
/** The creator's quick answer to a complaint. */
export const AS_AGREED = "The work is as we agreed";
/** Two wordings each, so a second try never reads like the same reminder again. */
const say: Partial<Record<Move, ((w: Words) => string)[]>> = {
  ask_date: [
    (w) =>
      w.heard
        ? `Thanks for the update. So we can plan around it, which exact date will ${w.what} be paid?`
        : `Which exact date will ${w.what} be paid? One date you are sure of is enough.`,
    (w) =>
      `We still don’t have a date for ${w.what}, due since ${w.due}. Please pick one you are sure of, even if it is a little later, and we’ll leave you alone until then.`,
  ],
  ask_reason: [
    (w) =>
      `${w.what} has been open since ${w.due}. What is actually holding it up? If something is missing from our side, we’ll send it today.`,
    (w) =>
      `We’d like to clear whatever is blocking ${w.what}. Is it an approval, a paper, or the budget?`,
  ],
  ask_who: [
    (w) =>
      `${w.heard ? "Thanks for telling us. " : ""}Who has to release ${w.what}, and by which date can they do it? If you add them to this email, we’ll take it up with them so it’s off your plate.`,
    (w) =>
      `Could you connect us with the person who approves or releases payments? We’ll explain ${w.what} to them directly.`,
  ],
  contact_finance: [
    (w) =>
      `Hello, we’re writing about ${w.what}, which was due on ${w.due}. Is it entered in your system, and which date is it set to be paid? We can resend the invoice and bank details if anything is missing or wrong.`,
    (w) =>
      `Hello, could your payments team check ${w.what}, due since ${w.due}? Please tell us if it is approved, and the date it goes out.`,
  ],
  send_papers: [
    (w) =>
      `Here is ${w.papers} again for ${w.what}. Is anything else needed, and which date will it be paid?`,
    (w) =>
      `Sharing ${w.papers} once more. Please confirm it’s all in order now, and the date ${w.what} will be paid.`,
  ],
  ask_brand: [
    (w) =>
      `Hello, we’re writing for ${w.who}, who made content for your campaign. The agency says it is waiting for your payment before paying ${w.what}. Could you tell us if you have already paid them?`,
    (w) =>
      `Hello, following up on our note about ${w.who}’s unpaid campaign work. Is the agency’s payment for this campaign settled from your side?`,
  ],
  offer_parts: [
    (w) =>
      `${w.short ? "We understand money is tight. " : "If the full amount is difficult right now, we can split it. "}Would two parts work for ${w.what}? Tell us what you can pay this week, and a date for the rest.`,
    (w) =>
      `Even a small first part would help on ${w.what}. What amount can you manage now, and on which dates can the rest come?`,
  ],
  settle_dispute: [
    (w) =>
      `Thank you for being open about it. What exactly needs to change? Please list the specific points, so we can sort them out and close ${w.what}.`,
    (w) =>
      `We want to settle this fairly. Which part of the work is the problem, and is the rest of ${w.what} fine to release now?`,
    (w) =>
      `Is anything still open apart from what we’ve covered? If so, please name it. If not, which date will ${w.what} be paid?`,
  ],
  ask_proof: [
    (w) =>
      `Thank you. We can’t see ${w.what} in the bank yet. Could you share the UTR number and the date, so we can trace it?`,
    (w) =>
      `It still hasn’t arrived. Please check with your bank whether the transfer for ${w.what} went through, and send us the UTR number.`,
  ],
  hold_work: [
    (w) =>
      `Glad you want to work together again. ${w.who} will start on it as soon as ${w.what} from the last project is paid. Which date can that be?`,
    (w) =>
      `New work is on hold until ${w.what} is cleared. Once it’s in, we can move quickly. When will it be paid?`,
  ],
  final_date: [
    (w) =>
      `${w.what} has been due since ${w.due}, and we’ve written several times. Please pay it by ${w.last}, or tell us today what is stopping it.`,
  ],
};
const broken = (w: Words, on: string) =>
  `You had told us ${shortDate(on)} for ${w.what}, and we don’t see it in the bank yet. If it’s already sent, please share the UTR number. If not, which date can we count on this time?`;

/** What to do about each kind of reply, first try to last. */
const ladder: Record<Exclude<Kind, "stop" | "refusal" | "away" | "promise" | "question">, Move[]> = {
  vague: ["ask_date", "ask_who", "contact_finance", "ask_reason"],
  other: ["ask_date", "ask_reason", "contact_finance"],
  claim: ["ask_proof", "ask_proof", "contact_finance"],
  papers: ["send_papers", "send_papers", "contact_finance"],
  approval: ["ask_who", "ask_date", "ask_who", "contact_finance"],
  agency: ["ask_date", "ask_brand", "ask_brand", "contact_finance"],
  cash: ["offer_parts", "offer_parts", "ask_date", "offer_parts"],
  wrong_person: ["contact_finance", "ask_who", "contact_finance"],
  dispute: ["settle_dispute", "settle_dispute"],
  new_work: ["hold_work", "hold_work", "ask_date"],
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
  if (!left || s.deal.recovery!.closed) return { do: "wait", until: null };
  // A no ends it for good. Only the creator can decide what comes after that.
  if (s.mails.some((m) => m.reading?.kinds.some((k) => k === "stop" || k === "refusal")))
    return isAsked(s, "stopped") ? { do: "wait", until: null } : { do: "ask", ask: "stopped" };
  // The creator put this on hold, or somebody there objected. Reading replies still goes on.
  if (c.policy.paused || c.contact === "objected" || c.refusal) return { do: "wait", until: null };
  // A reply nobody has understood yet might be a promise, so nothing goes out before it's read.
  if (s.mails.some((m) => m.dir === "in" && !m.reading)) return { do: "wait", until: plus(s.today, 1) };
  const waiting = open(s);
  if (waiting) return { do: "wait", until: null };
  const out = s.mails.filter((m) => m.dir === "out");
  const lastOut = out.at(-1);
  const lastIn = s.mails.findLast((m) => m.dir === "in");
  const words = (): Words => ({
    what: `${money(left)} for ${s.deal.name}`,
    due: shortDate(c.intake.dueDate!),
    who: s.set.creator,
    last: shortDate(plus(s.today, 7)),
    brand: s.set.brand ?? "",
    papers: s.set.papers.join(" and "),
    heard: !!fresh,
    short:
      !!s.mails.some((m) => m.reading?.kinds.includes("cash")) || c.policy.blocker === "cash_shortfall",
  });
  const times = (move: Move) => out.filter((m) => m.move === move).length;
  const allowed = (move: Move) =>
    (move !== "ask_brand" || (s.set.consent.includes(move) && !!s.set.brand)) &&
    (move !== "hold_work" || s.set.consent.includes(move)) &&
    (move !== "send_papers" || s.set.papers.length > 0) &&
    (move !== "final_date" || (out.length >= 3 && !times("final_date"))) &&
    times(move) < (move === "send_papers" ? 8 : 4);
  const given = lastIn?.reading?.contact?.email;
  // A new address is fine inside the same office. Anywhere else, the creator decides.
  const known = (email: string) =>
    !s.set.email ||
    sameOffice(email, s.set.email) ||
    s.asks.some((a) => a.id === "contact" && /^yes/i.test(a.answer ?? ""));
  const send = (move: Move, message?: string): Act => {
    const lines = say[move]!;
    const to =
      move === "ask_brand"
        ? s.set.brand!
        : move === "contact_finance"
          ? ((given && known(given) ? given : undefined) ?? `Accounts at ${s.deal.payer}`)
          : s.deal.payer;
    return { do: "send", move, to, message: message ?? lines[times(move) % lines.length](words()) };
  };

  if (out.length >= MOST)
    return isAsked(s, "over") ? { do: "wait", until: null } : { do: "ask", ask: "over" };
  // Nothing is chased before it is due.
  if (c.intake.dueDate! >= s.today) return { do: "wait", until: plus(c.intake.dueDate!, 1) };

  const position = (m?: Mail) => (m ? s.mails.indexOf(m) : -1);
  const fresh = lastIn && position(lastIn) > position(lastOut) ? lastIn : undefined;
  const reading = lastIn?.reading;
  const main = reading?.kinds[0];
  const already = (id: AskId) => !!lastIn && s.asks.some((a) => a.id === id && a.on >= lastIn.on);

  // A promise is left alone until the day after it, then checked at once.
  const promised = main === "promise" ? reading!.date : null;
  if (promised && fresh) {
    if (s.today <= promised) return { do: "wait", until: plus(promised, 1) };
    if (!already("arrived") && !s.asks.some((a) => a.id === "arrived" && a.on > promised))
      return { do: "ask", ask: "arrived" };
    // The creator gets one day to say it came. After that the message itself allows for it.
    const asked = s.asks.findLast((a) => a.id === "arrived")!;
    if (asked.answer === undefined && s.today <= asked.on)
      return { do: "wait", until: plus(asked.on, 1) };
    const misses = s.mails.filter((m) => m.reading?.kinds[0] === "promise").length;
    if (misses >= 3 && allowed("final_date")) return send("final_date");
    if (misses === 2) return send("contact_finance");
    return send("ask_date", broken(words(), promised));
  }

  // While they are unhappy with the work, asking for a date only makes it worse.
  const quarrel = s.mails.findLastIndex((m) => m.dir === "in" && m.reading?.kinds.includes("dispute"));
  const heard = s.asks.findLast((a) => a.id === "dispute" && a.answer !== undefined);
  const disputed = quarrel >= 0 ? !heard || heard.on < s.mails[quarrel].on : c.policy.disputed && !heard;
  const ended: Act = isAsked(s, "over") ? { do: "wait", until: null } : { do: "ask", ask: "over" };
  if (disputed && main !== "away") {
    const tries = times("settle_dispute");
    if (lastOut && !fresh && daysBetween(lastOut.on, s.today) < GAP)
      return { do: "wait", until: plus(lastOut.on, GAP) };
    // Ask what is wrong. Once they answer that, only the creator can put it right or say it's fine as
    // it is, so the same question never goes to the client twice in a row.
    const rounds = s.asks.filter((a) => a.id === "dispute").length;
    // When the creator stands by the work, Collectant holds that line once before asking them again.
    const stands = heard?.answer === AS_AGREED && lastOut?.move !== "settle_dispute";
    if (tries && (!rounds || (fresh && rounds < 3 && !already("dispute") && !stands)))
      return { do: "ask", ask: "dispute" };
    return tries < 3 ? send("settle_dispute") : ended;
  }
  // The creator has just answered, so pass it on.
  const soon = !fresh && !!lastOut && daysBetween(lastOut.on, s.today) < GAP;
  if (
    heard &&
    !soon &&
    heard.on >= (lastOut?.on ?? "") &&
    !s.mails.some(
      (m) =>
        m.dir === "out" &&
        m.on >= heard.on &&
        m.text.includes(heard.answer === AS_AGREED ? "says the work is as agreed" : heard.answer!),
    )
  )
    return send(
      "send_papers",
      heard.answer === AS_AGREED
        ? `${s.set.creator} says the work is as agreed. If one specific thing doesn’t match, please name it. If not, which date will ${words().what} be paid?`
        : `${heard.answer}\n\nPlease confirm this settles it, and the date ${words().what} will be paid.`,
    );

  if (fresh && given && !known(given) && !already("contact")) return { do: "ask", ask: "contact" };

  if (fresh && main) {
    if (main === "away") {
      const back = plus(reading!.date ?? plus(fresh.on, 3), 1);
      if (s.today < back) return { do: "wait", until: back };
    } else if (main === "question") {
      if (!already("answer")) return { do: "ask", ask: "answer" };
      const told = s.asks.findLast((a) => a.id === "answer")!.answer!;
      return send(
        "ask_reason",
        `${told}\n\nWith that cleared up, which date will ${words().what} be paid?`,
      );
    } else {
      if (main === "papers") {
        const missing = reading!.papers.filter((p) => !covered(p, s.set.papers));
        const given = s.asks.filter((a) => a.id === "papers" && a.answer !== undefined);
        const sends = out.filter(
          (m) => m.move === "send_papers" && m.on >= (given.at(-1)?.on ?? ""),
        ).length;
        // What the creator already gave is sent twice before they are bothered again.
        const need = given.length
          ? sends >= 2
          : missing.length > 0 || !s.set.papers.length || sends >= 1;
        if (need && !already("papers")) return given.length < 3 ? { do: "ask", ask: "papers" } : ended;
      }
      if (main === "claim" && !already("arrived")) return { do: "ask", ask: "arrived" };
      // The same excuse again means the last step didn't work, so take the next one.
      const seen = s.mails.filter((m) => m.dir === "in" && m.reading?.kinds[0] === main).length;
      // Once there was a complaint, go back to it. Pressure would only restart the argument.
      const steps =
        (quarrel >= 0 || c.policy.disputed) && (main === "vague" || main === "other")
          ? (["ask_date", "settle_dispute", "ask_date", "settle_dispute"] as Move[])
          : ladder[main as keyof typeof ladder].filter(allowed);
      if (main === "vague" && seen >= 6 && !isAsked(s, "over")) return { do: "ask", ask: "over" };
      const move =
        main === "wrong_person" && !reading!.contact && !times("ask_who") && allowed("ask_who")
          ? "ask_who"
          : steps[(seen - 1) % Math.max(1, steps.length)];
      if (move) return send(move);
    }
  }

  // Two months without a date is the honest point to tell the creator.
  if (out.length && daysBetween(out[0].on, s.today) >= LONGEST && !(promised && s.today <= promised))
    return ended;
  // Nobody has answered the last message.
  const quiet = out.slice(
    position(lastIn) < 0 ? 0 : out.findIndex((m) => position(m) > position(lastIn)),
  ).length;
  // The longer they stay silent, the longer the wait.
  const gap = quiet < 3 ? GAP : quiet < 5 ? 7 : 10;
  if (lastOut && daysBetween(lastOut.on, s.today) < gap)
    return { do: "wait", until: plus(lastOut.on, gap) };
  if (quiet >= 2 && !isAsked(s, "call")) return { do: "ask", ask: "call" };
  const last = main === "cash" || main === "approval" || quarrel >= 0 || c.policy.disputed;
  const step = s.plan.steps.find(
    (x) =>
      x.state === "waiting" &&
      x.move !== "change_channel" &&
      allowed(x.move) &&
      !(last && pressing.includes(x.move)),
  );
  if (step) {
    // The creator approved these days, so they hold until a reply changes things.
    if (!lastIn && step.on > s.today) return { do: "wait", until: step.on };
    return {
      do: "send",
      move: step.move,
      to: step.move === "ask_brand" ? s.set.brand! : step.to,
      message: wording({ ...step, on: s.today }),
      planned: true,
    };
  }
  if (quiet < 6)
    for (const move of [
      "ask_who",
      "contact_finance",
      "ask_brand",
      "offer_parts",
      "ask_date",
      "final_date",
    ] as Move[])
      if (
        allowed(move) &&
        times(move) < 3 &&
        lastOut?.move !== move &&
        !(last && pressing.includes(move))
      )
        return send(move);
  return ended;
}
const shared =
  /@(?:gmail|googlemail|yahoo|ymail|outlook|hotmail|live|icloud|proton|protonmail|rediffmail|zoho)\./i;
/** The same address, or the same company's domain. Free mailboxes only match exactly. */
export function sameOffice(a: string, b: string) {
  const [x, y] = [a.trim().toLowerCase(), b.trim().toLowerCase()];
  return x === y || (!shared.test(x) && x.split("@")[1] === y.split("@")[1]);
}

/** Whether a paper they named is one Collectant already holds. */
export function covered(asked: string, have: string[]) {
  const kinds: [RegExp, RegExp][] = [
    [/invoice|bill/i, /invoice|bill/i],
    [/bank|account|ifsc|upi/i, /bank|account/i],
  ];
  if (/sign|hard|physical|revis|correct|gst|p\.?o\.?\b|wrong/i.test(asked))
    return have.some((h) => h.toLowerCase() === asked.toLowerCase());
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
    if (kind === "refusal") return [{ type: "update", action: "refusal", amount: left, source }];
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
