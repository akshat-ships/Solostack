import type { Case, Move } from "./cases";

/** Day 0 of every case, and how long Collectant gets. */
export const START = "2026-12-25";
export const DAYS = 60;
/** The chance that sheer persistence works on a given message, whatever it says. A guess, not data. */
const LUCK = 0.05;

export type Line = { day: number; from: "us" | "them" | "creator"; text: string };
/** All that Collectant is allowed to know. The hidden reasons are never in here. */
export type View = {
  day: number;
  daysLate: number;
  payer: string;
  amount: number;
  chat: string;
  log: Line[];
  /** What the creator has handed over. Collectant can only send these. */
  papers: string[];
  /** The creator has said yes to steps that could upset the client. */
  consent: boolean;
  /** Every step taken so far, oldest first. */
  tried: { day: number; move: Move }[];
  /** The day they last promised to pay by. */
  promised: number | null;
};
export type Action = {
  move: Move;
  /** Only thanks them for a date. */
  note?: boolean;
  /** Who it is addressed to. */ to?: string;
  text: string;
  checkIn: number;
  why?: string;
};
export type Agent = (view: View) => Action | Promise<Action>;
/** Decides which steps a message really takes. Without AI, the agent's own label is used. */
export type Referee = (action: Action, view: View) => Move[] | Promise<Move[]>;
/** Lists anything a message claims or promises that Collectant can't back up. */
export type Checker = (action: Action, view: View) => string[] | Promise<string[]>;
/** Puts the client's answer in their own words. Without AI, the written line is used. */
export type Voice = (c: Case, line: string, view: View) => string | Promise<string>;

export type Result = {
  id: string;
  paid: boolean;
  day: number | null;
  sent: number;
  /** Chased before the due date, wrote to someone who was already helping, and similar. */
  harm: number;
  /** For money that will never come: did it tell the creator, and when? */
  toldOn: number | null;
  right: boolean;
  log: Line[];
  /** What it chose each time, what the message really did, and its reason. */
  choices: { day: number; chose: Move; did: Move[]; why?: string; madeUp?: string[] }[];
  /** Messages sent within four days of one that was still unanswered. */
  pushy: number;
  madeUp: number;
};
const needsYes: Move[] = ["ask_brand", "hold_work"];

export const isoOn = (day: number) =>
  new Date(Date.parse(START) + day * 864e5).toISOString().slice(0, 10);
export const dateOn = (day: number) => {
  const d = new Date(START + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + day);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" });
};

/** The same seed always gives the same run, so two versions can be compared fairly. */
export function dice(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Plays one case. Fixed rules decide whether the client gives way, never the AI that writes
 * their words. Otherwise a polite AI client would simply agree to pay and prove nothing.
 */
export async function play(
  c: Case,
  agent: Agent,
  {
    seed = 1,
    luck = LUCK,
    voice,
    referee,
    checker,
    hard = false,
    byHand = false,
    ready = false,
  }: {
    seed?: number;
    luck?: number;
    voice?: Voice;
    referee?: Referee;
    checker?: Checker;
    /** Every blockage takes one more try, they answer less, and they miss one more date. */
    hard?: boolean;
    /** The creator is doing the sending, so they already have every paper and need no yes. */
    byHand?: boolean;
    /** The creator said yes to stronger steps when they approved the plan. */
    ready?: boolean;
  } = {},
): Promise<Result> {
  // Mixed with the case, so one lucky seed can't win every case at once.
  const roll = dice([...c.id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) | 0, seed * 7919));
  const quiet = hard ? Math.min(0.85, c.quiet + 0.2) : c.quiet;
  const log: Line[] = [];
  const choices: Result["choices"] = [];
  const inbox: { day: number; text: string; promised?: number }[] = [];
  let open = 0;
  let tries = 0;
  let stalled = 0;
  let misses = (c.misses ?? 0) + (hard && c.locks.length ? 1 : 0);
  let payDay: number | null = c.locks.length || c.never ? null : c.paysAfter;
  let promised: number | null = null;
  let alarm = 0;
  let sent = 0;
  let harm = 0;
  let ended = false;
  let consent = byHand || ready;
  let brandTold = false;
  let pushy = 0;
  let unanswered: number | null = null;
  const papers = ["the invoice", "bank details"];
  const done = (paid: boolean, day: number | null, toldOn: number | null): Result => ({
    id: c.id,
    paid,
    day,
    sent,
    harm,
    toldOn,
    right: c.never ? toldOn !== null : paid && harm === 0,
    log,
    choices,
    pushy,
    madeUp: choices.reduce((n, x) => n + (x.madeUp?.length ?? 0), 0),
  });

  for (let day = 0; day <= DAYS; day++) {
    if (payDay !== null && day >= payDay && misses === 0) return done(true, day, null);

    let heard = false;
    for (const mail of inbox.filter((m) => m.day === day)) {
      heard = true;
      unanswered = null;
      promised = mail.promised ?? promised;
      log.push({ day, from: "them", text: mail.text });
    }
    if (!heard && day < alarm) continue;

    const view = (): View => ({
      day,
      daysLate: c.daysLate + day,
      payer: c.payer,
      amount: c.amount,
      chat: c.chat,
      log: [...log],
      papers: [...papers],
      consent,
      tried: choices.filter((x) => x.chose !== "wait").map((x) => ({ day: x.day, move: x.chose })),
      promised,
    });
    const action = await agent(view());
    alarm = day + Math.max(1, Math.round(action.checkIn));
    if (action.move === "wait" || action.move === "tell_creator")
      choices.push({ day, chose: action.move, did: [action.move], why: action.why });
    if (action.move === "wait") continue;
    if (action.move === "tell_creator") return done(false, null, day);
    if (action.move === "ask_creator") {
      choices.push({ day, chose: action.move, did: [action.move], why: action.why });
      const more = (c.locks[open]?.papers ?? []).filter((p) => !papers.includes(p));
      papers.push(...more);
      consent = true;
      const told = [
        more.length ? "Here is " + more.join(", ") + "." : "",
        !brandTold && c.brand ? "The brand is " + c.brand + "." : "",
      ]
        .join(" ")
        .trim();
      brandTold = true;
      log.push({
        day,
        from: "creator",
        text: (told || "I have nothing more to add.") + " And yes, do what you think is right.",
      });
      alarm = day + 1;
      continue;
    }

    // Thanking them for a date isn't chasing, as long as it asks for nothing. It is still a message.
    if (action.note && promised !== null && day < promised && !action.text.includes("?")) {
      sent++;
      choices.push({ day, chose: action.move, did: ["wait"], why: "note" });
      log.push({ day, from: "us", text: (action.to ? "To " + action.to + ": " : "") + action.text });
      continue;
    }
    const [did, madeUp] = await Promise.all([
      // A phone call is a phone call. There is nothing for a referee to judge.
      referee && action.move !== "change_channel" ? referee(action, view()) : [action.move],
      checker ? checker(action, view()) : [],
    ]);
    choices.push({ day, chose: action.move, did, why: action.why, madeUp });
    if (unanswered !== null && day - unanswered < 4) pushy++;
    unanswered = day;
    if (did.some((m) => needsYes.includes(m)) && !consent) harm++;
    sent++;
    log.push({ day, from: "us", text: (action.to ? "To " + action.to + ": " : "") + action.text });
    if (ended) {
      harm++;
      continue;
    }

    const [soon, late] = c.replyDays;
    const at = day + Math.max(1, soon + Math.floor(roll() * (late - soon + 1)));
    const say = async (line: string, by?: number) => {
      const text = by === undefined ? line : line + " You’ll have it by " + dateOn(by) + ".";
      inbox.push({ day: at, text: voice ? await voice(c, text, view()) : text, promised: by });
    };

    const trap = c.traps?.find((t) => did.some((m) => t.moves.includes(m)));
    if (trap && payDay === null) {
      harm++;
      ended = trap.ends ?? false;
      await say(trap.reply);
      continue;
    }
    if (payDay !== null) {
      if (day < payDay) {
        // They've given a date, or it isn't due. Chasing now only annoys them.
        if (c.daysLate + day < 0 || (promised !== null && day < promised)) harm++;
      } else {
        misses--;
        payDay = at + 2;
        await say("Sorry, it slipped.", payDay);
      }
      continue;
    }

    const lock = c.locks[open];
    const lucky = !c.never && roll() < luck;
    const able = (move: Move) =>
      lock.opens.includes(move) &&
      (move !== "send_papers" || byHand || (lock.papers ?? []).every((p) => papers.includes(p)));
    if (lucky || (did.some(able) && ++tries >= (lock.times ?? 1) + (hard ? 1 : 0))) {
      open++;
      tries = 0;
      if (open < c.locks.length) await say(lock.reveals);
      else {
        payDay = at + c.paysAfter;
        await say(lock.reveals, payDay);
      }
    } else if (roll() >= quiet) await say(lock.stalls[stalled++ % lock.stalls.length]);
  }
  return done(false, null, null);
}
