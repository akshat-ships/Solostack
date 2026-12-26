import { z } from "zod";
import { daysBetween } from "../collections/ageing";
import { remainingCash } from "../collections/collectant-workflow";
import { GAP, honesty, moves, tone, unstick, type Move } from "./collect-rules";
import { shortDate } from "./dates";
import { actions, blockers, money, openingResponse, requestBasis, type Deal } from "./model";

/** Steps that reach the client. The rest only happen between Collectant and the creator. */
export const steps = Object.keys(moves).filter(
  (m) => !["wait", "ask_creator", "tell_creator"].includes(m),
) as [Move, ...Move[]];
/** Steps that could upset the client, so the creator has to say yes to them by name. */
export const strong: Move[] = ["ask_brand", "hold_work"];
export const stepTitle: Partial<Record<Move, string>> = {
  remind: "A friendly reminder",
  ask_date: "Ask for one exact date",
  ask_reason: "Ask what’s holding it up",
  ask_who: "Ask who releases the payment",
  contact_finance: "Write to their accounts team",
  send_papers: "Offer the invoice and bank details again",
  ask_brand: "Ask the brand if it has paid the agency",
  offer_parts: "Offer to take it in parts",
  settle_dispute: "Ask exactly what’s wrong",
  ask_proof: "Ask for the UTR number",
  change_channel: "Call or WhatsApp them",
  hold_work: "Hold new work until this is paid",
  final_date: "Give one last date",
};

const day = z.string().date();
const stepSchema = z
  .object({
    move: z.enum(steps),
    to: z.string().trim().min(1).max(80),
    on: day,
    message: z.string().trim().min(1).max(1200),
    state: z.enum(["waiting", "sent"]),
  })
  .strict();
export const planSchema = z
  .object({
    why: z.string().trim().min(1).max(400),
    /** A fixed plan is used when the AI can't be reached. */
    by: z.enum(["ai", "rules"]),
    /** Whether a second read looked for claims the case doesn't support. */
    checked: z.boolean(),
    /** The balance, blocker and promise it was made for. When these move, it needs a new plan. */
    basis: z.string().max(400),
    steps: z.array(stepSchema).min(1).max(12),
  })
  .strict();
export type Plan = z.infer<typeof planSchema>;
export type Step = Plan["steps"][number];
export const savedSchema = z.object({
  plan: planSchema,
  status: z.enum(["approved", "stopped"]),
  revision: z.number().int().positive(),
});
export type SavedPlan = z.infer<typeof savedSchema>;

const add = (date: string, days: number) => {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
/** Nobody releases a payment on a Sunday. */
const workday = (date: string) => {
  const d = new Date(date + "T00:00:00Z").getUTCDay();
  return add(date, d === 6 ? 2 : d === 0 ? 1 : 0);
};

/** The last date is only known once the step's own day is, so it stays a gap until then. */
export const LAST_DATE = "{last date}";
export const wording = (s: Step) => s.message.replaceAll(LAST_DATE, shortDate(workday(add(s.on, 5))));

/** A plan only makes sense for overdue money that nothing else is already holding. */
export function canPlan(d: Deal, today: string, restricted: boolean) {
  const c = d.recovery;
  return (
    !!c &&
    !restricted &&
    !!c.intake.dueDate &&
    c.intake.dueDate < today &&
    remainingCash(c) > 0 &&
    c.contact !== "objected" &&
    !c.pendingClaim &&
    !c.policy.disputed &&
    !c.policy.paused &&
    !c.refusal &&
    !(d.deduction && !d.deduction.verified) &&
    !(c.policy.promise && c.policy.promise.date >= today)
  );
}
export const outOfDate = (plan: Plan, d: Deal) => plan.basis !== requestBasis(d.recovery!);
export const nextStep = (plan: Plan) => plan.steps.find((s) => s.state === "waiting");

/** The approved plan that can run on this case today, `null` if one could be made, else undefined. */
export function planFor(
  d: Deal,
  today: string,
  held: boolean,
  plans?: Record<string, SavedPlan> | null,
) {
  if (!plans || !canPlan(d, today, held)) return undefined;
  const saved = plans[d.id];
  return saved?.status === "approved" && !outOfDate(saved.plan, d) ? saved.plan : null;
}

/** Everything the AI is told. It is built here from the saved case, never by the browser. */
export function planFacts(d: Deal, today: string, chat: string, sent: Step[]) {
  const c = d.recovery!;
  const promise = c.policy.promise;
  const log = d.entries.map(({ on, change: e }) => {
    const what =
      e.type === "update"
        ? actions[e.action] +
          (e.amount ? " " + money(e.amount) : "") +
          (e.date ? " for " + e.date : "") +
          (e.blocker ? ": " + blockers[e.blocker] : "")
        : e.type === "start"
          ? "Case added. " + (openingResponse(e) ?? "")
          : e.type;
    return `[${on}] ${what} (${e.source})`;
  });
  return `Today is ${today}. ${d.payer} owes the creator ${money(remainingCash(c))} for: ${d.offer.scope}.
It was due on ${c.intake.dueDate}, ${daysBetween(c.intake.dueDate!, today)} days ago.
Known blocker: ${blockers[c.policy.blocker]}.
${promise ? `They promised ${money(promise.amount)} by ${promise.date} and it did not arrive.\n` : ""}Files you can attach: none.
What was recorded:
${log.join("\n")}
${chat ? `\nThe conversation the creator shared:\n${chat}\n` : ""}
Messages the creator already sent from an earlier plan:
${sent.map((s) => `[${s.on}] ${s.move}: ${wording(s)}`).join("\n") || "none"}`;
}

export const planInstructions = `You are Collectant. You help Indian freelancers and creators collect overdue payments. Work out why the money is stuck and write the whole follow-up plan, so the creator can approve it once.

Steps you can use:
${steps.map((m) => `- ${m}: ${moves[m]}`).join("\n")}

How payments get unstuck:
${unstick}

The plan:
- 4 to 6 steps, for the case where they keep saying nothing. If they reply, you'll be asked for a new plan.
- Start with the step that clears the real blocker. Each later step changes something: the person, the channel or the ask.
- A boss who ignores messages often answers a call, so use change_channel by the third step. Its message is what the creator says or sends on WhatsApp.
- Use final_date at most once, after at least three other steps. Write ${LAST_DATE} where the date goes.
- When an agency owes the money and says it is waiting for the brand, include ask_brand after asking the agency once or twice. Never use it otherwise.
- When they want more work while this is unpaid, include hold_work as the second or third step. Never use it otherwise.
- The creator is asked separately before ask_brand or hold_work is used, so include them when they fit.
- Every message must still be true if all the earlier ones were ignored. Don't name any other day or date for the future.

Honesty, which matters more than speed:
${honesty}
- Nothing can be attached. Offer to send the invoice or bank details again instead.
- Write in the first person as the creator, who sends each message. No sign-off name and no placeholders.

Tone:
- Plain, warm and firm, under 70 words, one clear request. Match their language: English, Hindi or Hinglish.
${tone}

Reply with JSON only: {"why": "one or two short sentences to the creator, calling them you, on what is most likely blocking the money. Say it is a guess if it is", "steps": [{"move": "ask_date", "to": "who it is for, by name or role", "after_days": 0, "message": "..."}]}
after_days is the wait since the step before it.`;

export const checkInstructions = `Check messages a creator will send to a client about an unpaid invoice. They go out in order, days apart, with no answer in between. List only statements that are false or unsupported and that would matter if the client noticed:
- a file said to be attached, sent or couriered
- a wrong or invented name, amount, date, count, reference or earlier message
- a promise of the creator's time, work, changes or a discount that the creator didn't make
Earlier messages in the list count as sent by the time a later one goes out. ${LAST_DATE} is filled in later and is fine. Requests, opinions, polite phrases, offers to resend something, offers to take the money in parts, and correct sums are fine. A message marked ask_brand or hold_work may ask the brand or hold work, because the creator agrees to it first. Most messages have nothing wrong.
Reply with JSON only: {"made_up": [{"step": 1, "what": "..."}]}`;

export const answerSchema = z.object({
  why: z.string().min(1),
  steps: z
    .array(
      z.object({
        move: z.enum(steps),
        to: z.string().nullish(),
        after_days: z.coerce.number().catch(5),
        message: z.string().min(1),
      }),
    )
    .min(1)
    .max(10),
});
export type PlanAnswer = z.infer<typeof answerSchema>;
export const claimsSchema = z.object({
  made_up: z.array(z.object({ step: z.coerce.number(), what: z.string() })).max(20),
});

export const rupees = (text: string) =>
  [...text.matchAll(/(?:₹|\brs\.?|\binr)\s*(\d[\d,]*(?:\.\d+)?)\s*(k\b|lakhs?\b|lacs?\b)?/gi)].map(
    ([, n, unit]) => Number(n.replaceAll(",", "")) * (!unit ? 1 : /^k/i.test(unit) ? 1000 : 100_000),
  );

/** What no message may contain, whatever the AI thinks of it. */
export function faults(message: string, move: Move, facts: string) {
  const found: string[] = [];
  if (/\[[^\]]*\]|<[^>]+>|\{(?!last date\})/.test(message)) found.push("has a gap left to fill in");
  if (/\b(legal|lawyer|advocate|court|police|lawsuit|sue|suing|msme samadhaan)\b/i.test(message))
    found.push("mentions legal action");
  if (/\b(attached|attaching|enclosed)\b/i.test(message))
    found.push("says something is attached, but nothing is");
  const known = new Set(rupees(facts));
  // Parts are sums the creator agrees to, so only a total they never mentioned is a mistake.
  const most = Math.max(0, ...known);
  if (rupees(message).some((n) => !known.has(n) && !(move === "offer_parts" && n < most)))
    found.push("has an amount that isn’t in the case");
  if (message.length > 1100) found.push("is too long");
  return found;
}

/**
 * Turns the AI's answer into dated steps within fixed limits: at least five days between
 * messages, never a weekend after the first, and one last date only after three real tries.
 */
export function settle(answer: PlanAnswer, d: Deal, today: string, sent: Step[]): Plan | null {
  const kept: Step[] = [];
  let on = today;
  const last = sent.at(-1);
  if (last && daysBetween(last.on, today) < GAP) on = workday(add(last.on, GAP));
  for (const s of answer.steps) {
    if (kept.length === 6) break;
    if (s.move === "final_date") {
      const all = [...sent, ...kept];
      if (all.length < 3 || all.some((x) => x.move === "final_date")) continue;
    }
    if (kept.length) on = workday(add(on, Math.min(12, Math.max(GAP, Math.round(s.after_days)))));
    kept.push({
      move: s.move,
      to: s.to?.trim().slice(0, 80) || d.payer.slice(0, 80),
      on,
      message: s.message.trim(),
      state: "waiting",
    });
  }
  const plan = planSchema.safeParse({
    why: answer.why.trim().slice(0, 400),
    by: "ai",
    checked: false,
    basis: requestBasis(d.recovery!),
    steps: [...sent.slice(-6), ...kept],
  });
  return plan.success && kept.length >= 2 ? plan.data : null;
}

/** The plan without AI. Plain, and always the same for the same case. */
export function fixedPlan(d: Deal, today: string, sent: Step[] = []): Plan {
  const c = d.recovery!;
  const left = money(remainingCash(c));
  const what = `${left} for ${d.name}`;
  const due = shortDate(c.intake.dueDate!);
  const first: Partial<Record<keyof typeof blockers, [Move, string]>> = {
    missing_document: [
      "send_papers",
      `Hi, ${what} was due on ${due}. Which document is still missing, and where should I send it? I can send the invoice and bank details again today.`,
    ],
    cash_shortfall: [
      "offer_parts",
      `Hi, ${what} was due on ${due}. If paying it at once is hard, I can take it in two parts. What can you pay now, and on which date can you pay the rest?`,
    ],
    approval_pending: [
      "ask_who",
      `Hi, ${what} was due on ${due}. Who still needs to approve it, and on which date will they do it?`,
    ],
  };
  const [move, message] = first[c.policy.blocker] ?? [
    "ask_date",
    `Hi, hope you’re doing well. ${what} was due on ${due}. Which date will it be paid?`,
  ];
  const answer: PlanAnswer = {
    why:
      c.policy.blocker === "unknown"
        ? "They haven’t said what’s holding this up, so the first job is to find out."
        : `What you’ve recorded so far: ${blockers[c.policy.blocker].toLowerCase()}.`,
    steps: [
      { move, to: d.payer, after_days: 0, message },
      {
        move: "contact_finance",
        to: "Accounts at " + d.payer,
        after_days: 5,
        message: `Hello, I’m writing about ${what}, which was due on ${due}. Is it in your system, and which date is it set to be paid? I can send the invoice and bank details again if you need them.`,
      },
      ...(c.policy.blocker === "agency_dependency"
        ? [
            {
              move: "ask_brand" as const,
              to: "The brand",
              after_days: 5,
              message: `Hello, I made content for your campaign with ${d.payer}. They say they are waiting for your payment before they pay me ${what}. Could you tell me if you have already paid them?`,
            },
          ]
        : []),
      {
        move: "change_channel",
        to: d.payer,
        after_days: 5,
        message: `Hi, I’m calling about ${what}. It was due on ${due}. Is anything needed from me, and which date can I expect it?`,
      },
      {
        move: "offer_parts",
        to: d.payer,
        after_days: 6,
        message: `Hi, ${what} is still open. If the full amount is difficult right now, tell me what you can pay this week and the date for the rest.`,
      },
      {
        move: "final_date",
        to: d.payer,
        after_days: 6,
        message: `Hi, ${what} has been due since ${due}. Please pay it by ${LAST_DATE}, or tell me today what is stopping it.`,
      },
    ],
  };
  return { ...settle(answer, d, today, sent)!, by: "rules", checked: true };
}

/** What the creator agreed to. Steps they said no to are left out, and the rest keep their dates. */
export function agreed(plan: Plan, yes: Move[]): Plan | null {
  const kept = plan.steps.filter(
    (s) => s.state === "sent" || !strong.includes(s.move) || yes.includes(s.move),
  );
  return kept.some((s) => s.state === "waiting") ? { ...plan, steps: kept } : null;
}

/** Marks the next step as sent. If it went out late, everything after it moves by as much. */
export function markSent(plan: Plan, today: string): Plan {
  const at = plan.steps.findIndex((s) => s.state === "waiting");
  if (at < 0) return plan;
  const late = Math.max(0, daysBetween(plan.steps[at].on, today));
  return {
    ...plan,
    steps: plan.steps.map((s, i) =>
      i < at
        ? s
        : i === at
          ? { ...s, message: wording(s), on: today, state: "sent" }
          : { ...s, on: late ? workday(add(s.on, late)) : s.on },
    ),
  };
}
