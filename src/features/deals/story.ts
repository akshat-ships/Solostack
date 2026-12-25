import { cashReceived, remainingCash } from "../collections/collectant-workflow";
import { actions, blockers, dealTask, money, type Deal } from "./model";
import { questions } from "./autopilot";
import { nextStep, planFor, type Plan } from "./case-plan";
import type { Plans } from "./plan-store";
import { openAsk, runOf, type Run } from "./run-store";
import type { QueueRows } from "./overview-data";

export type Lane = "move" | "working" | "waiting" | "bank";
export type Story = {
  lane: Lane;
  pose: "collectant-work" | "collectant-ask" | "collectant-wait" | "collectant-paid";
  status: string;
  /** Collectant speaking on the case page. */
  say: string;
  /** One line for the board. */
  line: string;
  /** Heading for the next step, when the task title is too formal. */
  ask?: string;
  cta?: string;
};

const spoken = (day: string) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(day + "T00:00:00Z"));

const ready: Record<string, [line: string, ask: string]> = {
  request_status: ["A follow-up asking for a date is ready.", "Ask for a payment date"],
  resolve_document: [
    "They’re missing a document. A message asking which one is ready.",
    "Ask which document is missing",
  ],
  identify_approver: [
    "Approval is holding this up. A message asking who approves it is ready.",
    "Ask who’s approving it, and when",
  ],
  request_payment_plan: [
    "They’re short of cash. A message asking for dates is ready.",
    "Ask what they can pay now",
  ],
  clarify_dependency: [
    "The agency is waiting on the brand. A message asking for its date is ready.",
    "Ask the agency for its own date",
  ],
  follow_up_commitment: [
    "The promised date has passed. A follow-up is ready.",
    "Ask about the missed date",
  ],
};

/** The story while a plan is the way forward. */
function planStory(left: string, plan: Plan | null, today: string): Story {
  const ask = { lane: "move", pose: "collectant-ask" } as const;
  if (!plan)
    return {
      ...ask,
      status: "Ready to plan",
      say: "Let’s get your " + left + ". I’ll plan every message, and you approve it once.",
      line: "I can plan the follow-ups for you.",
      cta: "Make the plan",
    };
  const next = nextStep(plan);
  if (!next)
    return {
      ...ask,
      status: "Your call",
      say: "Every message is out and " + left + " is still open. What would you like to do?",
      line: "The plan has run its course.",
      cta: "Decide",
    };
  if (next.on <= today)
    return {
      ...ask,
      status: "Needs you today",
      say: "Today’s message is ready. Send it, then tell me it’s done.",
      line: "Today’s message is ready to send.",
      cta: "Send it",
    };
  return {
    lane: "working",
    pose: "collectant-wait",
    status: "Following the plan",
    say: "Nothing to do today. The next message is for " + spoken(next.on) + ".",
    line: "Next message on " + spoken(next.on) + ".",
  };
}

/** The story while emails go out by themselves, or null when the record itself says more. */
function runStory(run: Run, today: string, promised: boolean): Story | null {
  const ask = openAsk(run);
  if (ask)
    return {
      lane: "move",
      pose: "collectant-ask",
      status: "Needs an answer",
      say: questions[ask.id],
      line: questions[ask.id],
      cta: ["over", "stopped", "held", "denied", "proof", "limit"].includes(ask.id)
        ? "Decide"
        : "Answer",
    };
  if (promised) return null;
  const sent = run.mails.filter((m) => m.dir === "out" && m.state === "sent").length;
  const next = run.next_on && run.next_on > today ? run.next_on : null;
  return {
    lane: "working",
    pose: "collectant-work",
    status: "Following up for you",
    say:
      (sent ? "I’ve written " + (sent === 1 ? "once" : sent + " times") + ". " : "") +
      (next
        ? "I’ll look again on " + spoken(next) + ", or when they reply."
        : "The next email goes out on the next working day."),
    line: next ? "I’ll look again on " + spoken(next) + "." : "The next email goes out by itself.",
  };
}

/**
 * What Collectant can honestly say about a case. Every line comes from the
 * recorded state. Nothing here claims work that happened outside the record.
 * `held` is the reason outreach is blocked for a cause outside this case.
 */
export function caseStory(d: Deal, today: string, held?: string | null, plans?: Plans | null): Story {
  const c = d.recovery;
  if (!c) throw Error("Only tracked payments have a story.");
  const task = dealTask(d, today);
  const left = money(remainingCash(c));
  const run = runOf(plans, d.id);
  if (run && !held && !c.pendingClaim && remainingCash(c) > 0 && c.contact === "authorized") {
    const story = !c.policy.paused && runStory(run, today, !!c.policy.promise);
    if (story) return story;
  }
  const plan = planFor(d, today, !!held, plans);
  if (plan !== undefined) return planStory(left, plan, today);
  const move = (status: string, say: string, line: string, cta = "Review", ask?: string): Story => ({
    lane: "move",
    pose: "collectant-ask",
    status,
    say,
    line,
    cta,
    ask,
  });
  const wait = (lane: Lane, status: string, say: string, line = say): Story => ({
    lane,
    pose: "collectant-wait",
    status,
    say,
    line,
  });

  if (task.kind === "closed") {
    const got = money(cashReceived(c));
    const say = d.deduction?.verified
      ? got + " is in your bank, and a confirmed deduction covers the rest."
      : "All " + got + " is in your bank.";
    return {
      lane: "bank",
      pose: "collectant-paid",
      status: d.deduction?.verified ? "Settled with a deduction" : "Paid in full",
      say,
      line: say,
    };
  }
  if (c.pendingClaim)
    return move(
      "Needs your eyes",
      "They say it’s paid. Only your bank can confirm that.",
      "They say it’s paid. Check your bank.",
      "Check",
      remainingCash(c) > 0 ? "Is the money in your bank?" : undefined,
    );
  if (c.contact === "objected")
    return move(
      "Contact stopped",
      "They asked you to stop contacting them, so I won’t draft anything.",
      "They asked for no more contact. Follow-ups are stopped.",
    );
  if (c.policy.paused) return wait("working", "Paused", "Follow-ups are paused until you resume them.");
  if (task.kind === "wait" && d.privateReview && task.reviewOn)
    return wait(
      "working",
      "Review scheduled",
      "I’ll bring this back on " + spoken(task.reviewOn) + ". Follow-ups stay on hold.",
      "Back for review on " + spoken(task.reviewOn) + ".",
    );
  if (c.policy.disputed) {
    const part = d.disputedPart?.amount;
    return move(
      "Your decision",
      (part ? "They question " + money(part) + " of this." : "They dispute the work or the fee.") +
        " I’ve paused follow-ups.",
      part
        ? "They dispute " + money(part) + ". Follow-ups are paused."
        : "They dispute this. Follow-ups are paused.",
      "Decide",
    );
  }
  if (c.refusal)
    return move(
      "Your decision",
      "They refused to pay. Check the agreement and your proof of delivery.",
      "They refused to pay. Follow-ups are on hold.",
      "Decide",
    );
  if (d.deduction && !d.deduction.verified)
    return move(
      "Needs your eyes",
      "They may have held some of it back. Compare the credit with their breakdown.",
      "Part of it may have been deducted. Check the breakdown.",
      "Check",
    );
  if (task.kind === "wait") {
    const back = task.reviewOn ? " I’ll bring it back on " + spoken(task.reviewOn) + "." : "";
    const promise = c.policy.promise;
    if (promise)
      return wait(
        "waiting",
        "Waiting on them",
        "They promised " + money(promise.amount) + " by " + spoken(promise.date) + "." + back,
        "Promised by " + spoken(promise.date) + ".",
      );
    if (c.intake.dueDate && c.intake.dueDate >= today)
      return wait(
        "working",
        "Not due yet",
        "This is due on " + spoken(c.intake.dueDate) + ". I’ll leave them alone until then.",
        "Due on " + spoken(c.intake.dueDate) + ".",
      );
    return wait(
      "waiting",
      "Waiting on them",
      "You’ve followed up. It’s their turn now." + back,
      "You followed up. Their turn now.",
    );
  }
  if (held && (task.kind === "proposal" || task.action === "verify_contact"))
    return move("On hold", "I can’t suggest a message yet. " + held, held);
  if (task.kind === "proposal") {
    const [line, ask] = ready[task.action ?? ""] ?? ["A follow-up is ready to check.", undefined];
    return move(
      "Needs your yes",
      "I know what to ask about the " + left + ". Can you check my message?",
      line,
      "Check message",
      ask,
    );
  }
  if (task.action === "verify_contact")
    return move(
      "Needs an answer",
      "Who handles payment there? I need that before I draft anything.",
      "Confirm who you can contact about payment.",
      "Answer",
    );
  if (!c.intake.dueDate)
    return move(
      "Needs an answer",
      "When was this due? I need a date before I draft anything.",
      "Confirm the date they agreed to pay.",
      "Answer",
    );
  return move("Needs you", task.title + ".", task.title + ".");
}

/** Adds the story to each tracked case and totals the board. */
export function caseBoard(rows: QueueRows, today: string, plans?: Plans | null) {
  const cases = rows
    .filter((r) => r.d.recovery)
    .map((r) => {
      // The queue renames a task when something outside the case blocks it.
      const held = r.queue === "Today" && r.title !== dealTask(r.d, today).title ? r.title + "." : null;
      return { ...r, held, story: caseStory(r.d, today, held, plans) };
    });
  const lane = (name: Lane) => cases.filter((r) => r.story.lane === name);
  const sum = (list: typeof cases) => list.reduce((total, r) => total + r.open, 0);
  const move = lane("move"),
    working = lane("working"),
    waiting = lane("waiting");
  return {
    cases,
    move,
    working,
    waiting,
    received: cases.filter((r) => cashReceived(r.d.recovery!) > 0),
    totals: { move: sum(move), working: sum(working), waiting: sum(waiting) },
  };
}
export type CaseBoard = ReturnType<typeof caseBoard>;

/** What the record shows about how this client pays. */
export function paymentHabits(d: Deal): [label: string, detail: string][] {
  const c = d.recovery;
  if (!c) return [];
  const facts: [string, string][] = [];
  const first = c.receipts[0];
  if (first) {
    const due = c.intake.dueDate;
    const late = due ? Math.round((Date.parse(first.on) - Date.parse(due)) / 86400000) : null;
    facts.push([
      c.receipts.length > 1 || remainingCash(c) > 0 ? "In parts" : "In one go",
      money(first.amountMinor) +
        " came first" +
        (late === null
          ? ""
          : late > 0
            ? ", " + late + (late === 1 ? " day late" : " days late")
            : ", on time"),
    ]);
  }
  if (remainingCash(c) > 0 && c.policy.blocker !== "unknown")
    facts.push(["What’s holding it up", blockers[c.policy.blocker]]);
  facts.push([
    "Who to contact",
    c.contact === "objected"
      ? "They asked for no more contact"
      : c.contact === "authorized"
        ? "You confirmed the payment contact"
        : "Not confirmed yet",
  ]);
  const sent = d.entries.filter((e) => e.change.type === "update" && e.change.action === "sent");
  if (sent.length)
    facts.push(["Follow-ups", sent.length + " logged, last on " + spoken(sent[sent.length - 1].on)]);
  return facts;
}

/** The same updates as the form, worded as things that already happened. */
export const happened: Record<keyof typeof actions, string> = {
  receipt: "Credit confirmed in your bank",
  deduction: "Possible deduction noted",
  confirmDeduction: "Deduction confirmed",
  removeDeduction: "Deduction removed",
  dateConfirmed: "Due date confirmed",
  claim: "Payer reported a transfer",
  upstream: "Agency said the brand has paid it",
  clear: "Transfer check finished",
  promise: "Payer promised a date",
  reconcile: "Changed balance reviewed",
  authorize: "Payment contact confirmed",
  object: "Payer asked for no more contact",
  objectClaim: "Payer reported a transfer and asked for no more contact",
  pause: "Follow-ups paused",
  resume: "Follow-ups resumed",
  dispute: "Dispute opened",
  accepted: "Payer accepted part of the amount",
  resolve: "Dispute resolved",
  refusal: "Payer refused to pay",
  changed: "Payer changed their position",
  position: "Payer’s breakdown updated",
  reviewLater: "Private review date set",
  recommit: "Payer promised the full amount",
  blocker: "Reason for the delay updated",
  sent: "You followed up",
  delivery: "Proof of delivery added",
};
