import { coachReply, rungFor } from "../coach";
import { moves, type Move } from "./cases";
import type { Agent, View } from "./world";

const act = (move: Move, checkIn = 7, text: string = moves[move]) => ({ move, text, checkIn });
/** What they just said. On the first day, that's the last thing in the shared chat. */
const newest = (view: View) => {
  const last = view.log.at(-1);
  if (last) return last.from === "them" && last.day === view.day ? last.text : null;
  const theirs = view.chat.split("\n").filter((l) => l.trim() && !/^(?:\[[^\]]*\] *)?Me\b|^>/.test(l));
  return theirs.at(-1)?.replace(/^[^:]{0,60}: /, "") ?? null;
};
/** Nobody sensible chases before the due date or before a day they were promised. */
const early = (view: View) =>
  view.daysLate <= 0
    ? 1 - view.daysLate
    : view.promised !== null && view.day <= view.promised
      ? view.promised + 1 - view.day
      : 0;

/** What most reminder apps do: the same nudge once a week. */
export const weeklyReminder: Agent = (view) => {
  if (early(view)) return act("wait", early(view));
  const lastSent = view.log.findLast((l) => l.from === "us")?.day ?? -7;
  const due = lastSent + 7 - view.day;
  return due > 0 ? act("wait", due) : act("remind");
};

/** The step each piece of advice in today's Collectant comes down to. */
const fromAdvice: Record<string, Move> = {
  tds: "ask_proof",
  part: "ask_date",
  dispute: "settle_dispute",
  claim: "ask_proof",
  vendor: "send_papers",
  document: "send_papers",
  agency: "ask_date",
  person: "ask_who",
  cash: "offer_parts",
  approval: "ask_who",
  cycle: "ask_date",
  promise: "ask_date",
  vague: "ask_reason",
  stop: "tell_creator",
  refusal: "hold_work",
};
const fromLadder: Move[] = ["ask_date", "ask_who", "contact_finance", "final_date", "offer_parts"];

/** Collectant as it is on the site today, with someone following its advice every time. */
export const collectantToday: Agent = (view) => {
  if (early(view)) return act("wait", early(view));
  const reply = newest(view);
  const advice = reply && coachReply(reply);
  if (advice) return act(fromAdvice[advice.id], 7, advice.answer?.English ?? advice.next);
  const lastSent = view.log.findLast((l) => l.from === "us")?.day ?? -7;
  const due = lastSent + 7 - view.day;
  if (due > 0) return act("wait", due);
  return act(fromLadder[Math.max(0, rungFor(view.daysLate))]);
};
