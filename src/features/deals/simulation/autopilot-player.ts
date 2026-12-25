import {
  AS_AGREED,
  NO_PAPER,
  WILL_CALL,
  closing,
  next,
  questions,
  sentStep,
  toRecord,
  type Asked,
  type Mail,
  type Act,
  type Settings,
  type Situation,
} from "../autopilot";
import { spoken } from "../voice";
import { fixedPlan, type Plan } from "../case-plan";
import { mustNotSend } from "../guard";
import { replay, type Change, type Deal, type Entry } from "../model";
import { readByRules, type Reading } from "../reply-reading";
import type { Case } from "./cases";
import { START, type Agent } from "./world";

const iso = (day: number) => {
  const d = new Date(START + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + day);
  return d.toISOString().slice(0, 10);
};
type Tools = {
  read?: (text: string, today: string, lastSent: string) => Promise<Reading>;
  /** The right reading of every line, to test the decisions apart from the reading. */
  truth?: Record<string, Partial<Reading>>;
  plan?: (deal: Deal, today: string, chat: string) => Promise<Plan>;
  /** Better words for a message, or null to keep the plain ones. */
  write?: (act: Extract<Act, { do: "send" }>, now: Situation) => Promise<string | null>;
};
/** The app reads the job from the chat. Here a few fixed words are enough. */
const jobIn = (chat: string) => {
  const job = chat.match(
    /\bfor (?:the|your) ((?:[a-z]+ ){0,2}?[a-z]+)(?= (?:is|was|has|due|since|of|on|from|sent|in)\b|[,.\n]|$)/,
  )?.[1];
  return job && job.length < 30 && !/payment|month|money|same|amount/.test(job)
    ? "the " + job
    : "the campaign";
};
/** What they said in the shared chat, oldest first. */
const theirs = (chat: string) =>
  chat
    .split("\n")
    .filter((l) => l.trim() && !/^(?:\[[^\]]*\] *)?Me\b|^>|^From:/.test(l))
    .map((l) => l.replace(/^\[[^\]]*\] */, "").replace(/^[^:]{0,60}: /, ""));

/**
 * The real autopilot from the app, playing one simulated case. Also counts what the creator had
 * to do: approve the plan, answer a question, make a call.
 */
export function autopilot(c: Case, tools: Tools = {}) {
  const work = { creator: 1, asked: [] as string[], blocked: [] as string[], written: [] as boolean[] };
  const rules = (text: string, today: string): Reading => {
    const read = readByRules(text, today);
    const known = tools.truth?.[text];
    if (known) return { ...read, date: null, contact: null, papers: [], ...known };
    // Without AI a promised day is always added in the same words, which the rules read well.
    return tools.truth && read.date ? { ...read, kinds: ["promise"] } : read;
  };
  const reader = tools.read ?? (async (text: string, today: string) => rules(text, today));
  const mails: Mail[] = [];
  const asks: Asked[] = [];
  let entries: Entry[] = [];
  let plan: Plan | undefined;
  let seen = 0;
  const deal = () => replay({ id: c.id, entries });
  const add = (on: string, changes: Change[]) => {
    for (const change of changes) entries = [...entries, { on, change }];
  };

  const agent: Agent = async (view) => {
    const today = iso(view.day);
    if (!entries.length) {
      // The app reads the whole chat, so the last real reason counts, not only the last line.
      const said = theirs(view.chat).map((l) => rules(l, today).kinds[0]);
      const opening = said.findLast((k) => !["vague", "other"].includes(k)) ?? said.at(-1);
      const blocker = (
        {
          papers: "missing_document",
          approval: "approval_pending",
          agency: "agency_dependency",
          cash: "cash_shortfall",
        } as const
      )[opening as "papers"];
      add(today, [
        {
          type: "start",
          payer: c.payer.slice(0, 160),
          name: jobIn(view.chat),
          source: "Chat",
          offer: { fee: c.amount * 100, scope: "Creative work", usage: "", terms: "" },
          opening: { due: iso(-c.daysLate), blocker: blocker ?? "unknown" },
        },
        { type: "update", action: "authorize", source: "Plan approved" },
      ]);
      if (opening === "dispute") add(today, [{ type: "update", action: "dispute", source: "Chat" }]);
    }
    for (const l of view.log.slice(seen))
      if (l.from === "them") {
        const reading = await reader(
          l.text,
          iso(l.day),
          mails.findLast((m) => m.dir === "out")?.text ?? "",
        );
        mails.push({ dir: "in", on: iso(l.day), text: l.text, reading });
        add(today, toRecord(reading, deal(), today));
      } else if (l.from === "creator") {
        const waiting = asks.findLast((a) => a.answer === undefined);
        // The simulated creator talks to Collectant. Only what is meant for the client is passed on.
        const words = l.text.replace(/ ?And yes, do what you think is right\.?/, "").trim();
        const empty = /nothing more to add/.test(words);
        if (waiting)
          waiting.answer =
            waiting.id === "wants_call"
              ? WILL_CALL
              : !empty
                ? words
                : waiting.id === "answer" &&
                    mails.findLast((m) => m.dir === "in")?.reading?.kinds[0] === "condition"
                  ? "That isn’t part of what we agreed."
                  : waiting.id === "papers"
                    ? NO_PAPER
                    : AS_AGREED;
      }
    seen = view.log.length;
    const set: Settings = {
      creator: "Asha",
      consent: ["ask_brand", "hold_work"],
      papers: view.papers,
      brand: c.brand,
    };
    for (;;) {
      if (view.daysLate > 0 && !plan)
        plan = tools.plan ? await tools.plan(deal(), today, view.chat) : fixedPlan(deal(), today);
      const now = {
        deal: deal(),
        plan: plan ?? { steps: [], why: "", by: "rules", checked: true, basis: "" },
        mails,
        asks,
        set,
        today,
      };
      const act = next(now);
      if (act.do === "send") work.blocked.push(...mustNotSend(act, now));
      if (act.do === "wait")
        return {
          move: "wait",
          text: "",
          checkIn: act.until
            ? Math.max(1, Math.round((Date.parse(act.until) - Date.parse(today)) / 864e5))
            : 60,
        };
      if (act.do === "send") {
        const own = act.planned || asks.some((a) => a.answer && act.message.includes(a.answer));
        const text =
          (!own &&
            ((act.note || act.exact ? null : await tools.write?.(act, now)) ?? spoken(act, now))) ||
          act.message;
        if (!own) work.written.push(text !== act.message);
        const draft = text === act.message ? {} : { draft: act.message };
        mails.push({
          dir: "out",
          on: today,
          text,
          move: act.move,
          note: act.note,
          to: act.to,
          ...draft,
        });
        if (act.planned && plan) plan = sentStep(plan, act.move, today);
        seen++;
        return { move: act.move, note: act.note, to: act.to, text, checkIn: 1 };
      }
      work.creator++;
      // They sent a number, so the creator rings them. The app only sees that nobody writes meanwhile.
      if (act.ask === "wants_call" && asks.some((x) => x.id === "wants_call")) {
        asks.push({ id: act.ask, on: today, answer: WILL_CALL });
        work.asked.push(act.ask);
        seen++;
        return {
          move: "change_channel",
          text: `(On the phone) Hi, this is Asha. It’s about the ₹${c.amount} for ${jobIn(view.chat)}.`,
          checkIn: 1,
        };
      }
      work.asked.push(act.ask);
      asks.push({
        id: act.ask,
        on: today,
        answer: act.ask === "arrived" || act.ask === "call" ? "No" : undefined,
      });
      if (act.ask === "call") {
        mails.push({ dir: "out", on: today, text: questions.call, move: "change_channel" });
        seen++;
        return {
          move: "change_channel",
          text: `Hi, this is Asha. ₹${c.amount} is still unpaid. Which date can I expect it?`,
          checkIn: 1,
        };
      }
      if (act.ask === "arrived") continue;
      if (closing.includes(act.ask))
        return { move: "tell_creator", text: questions[act.ask], why: questions[act.ask], checkIn: 60 };
      return { move: "ask_creator", text: questions[act.ask], checkIn: 1 };
    }
  };
  return { agent, work, mails };
}
