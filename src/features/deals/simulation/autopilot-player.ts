import { next, questions, toRecord, type Asked, type Mail, type Settings } from "../autopilot";
import { fixedPlan, markSent, type Plan } from "../case-plan";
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
  plan?: (deal: Deal, today: string, chat: string) => Promise<Plan>;
};
/** What the last person in the shared chat said, which is where every case starts. */
const theirLast = (chat: string) =>
  chat
    .split("\n")
    .filter((l) => l.trim() && !/^(?:\[[^\]]*\] *)?Me\b|^>|^From:/.test(l))
    .at(-1)
    ?.replace(/^\[[^\]]*\] */, "")
    .replace(/^[^:]{0,60}: /, "") ?? "";

/**
 * The real autopilot from the app, playing one simulated case. Also counts what the creator had
 * to do: approve the plan, answer a question, make a call.
 */
export function autopilot(c: Case, tools: Tools = {}) {
  const work = { creator: 1, asked: [] as string[] };
  const reader = tools.read ?? (async (text: string, today: string) => readByRules(text, today));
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
      const opening = readByRules(theirLast(view.chat), today).kinds[0];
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
          name: "the campaign",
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
        if (waiting) waiting.answer = l.text;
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
      const act = next({
        deal: deal(),
        plan: plan ?? { steps: [], why: "", by: "rules", checked: true, basis: "" },
        mails,
        asks,
        set,
        today,
      });
      if (act.do === "wait")
        return {
          move: "wait",
          text: "",
          checkIn: act.until
            ? Math.max(1, Math.round((Date.parse(act.until) - Date.parse(today)) / 864e5))
            : 60,
        };
      if (act.do === "send") {
        mails.push({ dir: "out", on: today, text: act.message, move: act.move, to: act.to });
        if (act.planned && plan) plan = sentStep(plan, act.move, today);
        seen++;
        return { move: act.move, to: act.to, text: act.message, checkIn: 1 };
      }
      work.creator++;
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
      if (act.ask === "over" || act.ask === "stopped")
        return { move: "tell_creator", text: questions[act.ask], checkIn: 60 };
      return { move: "ask_creator", text: questions[act.ask], checkIn: 1 };
    }
  };
  return { agent, work, mails };
}
/** Marks the first waiting step of this kind, wherever it is in the plan. */
export function sentStep(plan: Plan, move: Plan["steps"][number]["move"], today: string): Plan {
  const at = plan.steps.findIndex((s) => s.state === "waiting" && s.move === move);
  if (at < 0) return plan;
  // Skipped steps before it stay out of the way: markSent always takes the first one waiting.
  const steps = plan.steps.filter((s, i) => i >= at || s.state === "sent");
  return markSent({ ...plan, steps }, today);
}
