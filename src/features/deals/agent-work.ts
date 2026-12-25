import { cashReceived } from "../collections/collectant-workflow";
import { blockers, compare, dealTask, fields, money, openingAmount, type Deal } from "./model";
import { nextStep, planFor } from "./case-plan";
import type { Plans } from "./plan-store";
import { openAsk, runOf } from "./run-store";
import { reviewChecks } from "./terms";
import { shortDate } from "./dates";

export type Step = { title: string; detail?: string; state: "done" | "need" | "hold" };

/**
 * What an agent has worked out on a case, and what it still needs. Every line is
 * read from the saved record, so nothing here claims work that didn't happen.
 */
export function collectantWork(
  d: Deal,
  today: string,
  held?: string | null,
  plans?: Plans | null,
): Step[] {
  const c = d.recovery;
  if (!c) return [];
  const task = dealTask(d, today);
  const got = cashReceived(c);
  const total = openingAmount(d);
  const last = c.receipts[c.receipts.length - 1];
  const steps: Step[] = [
    {
      title: "Checked what has come in",
      detail: got
        ? money(got) + " of " + money(total) + ", last on " + shortDate(last.on)
        : "Nothing recorded yet of " + money(total),
      state: "done",
    },
  ];
  if (task.kind === "closed")
    return [...steps, { title: "Closed the case", detail: "Nothing left to chase", state: "done" }];
  steps.push(
    c.intake.dueDate
      ? { title: "Noted when it was due", detail: shortDate(c.intake.dueDate), state: "done" }
      : { title: "When it was due", detail: "I need this from you", state: "need" },
  );
  if (c.pendingClaim)
    return [
      ...steps,
      {
        title: "Is the money in your bank?",
        detail: "They say it’s paid, so I’ve stopped asking",
        state: "need",
      },
    ];
  if (c.contact === "objected")
    return [...steps, { title: "Stopped all contact", detail: "They asked for this", state: "hold" }];
  const run = held ? undefined : runOf(plans, d.id);
  if (run) {
    const out = run.mails.filter((m) => m.dir === "out" && m.state === "sent");
    const heard = run.mails.filter((m) => m.dir === "in").length;
    steps.push({ title: "Planned the follow-ups", detail: "You approved them", state: "done" });
    if (out.length)
      steps.push({
        title: out.length + (out.length === 1 ? " email sent" : " emails sent"),
        detail: "Last on " + shortDate(out[out.length - 1].on),
        state: "done",
      });
    if (heard) steps.push({ title: heard + (heard === 1 ? " reply" : " replies"), state: "done" });
    if (openAsk(run))
      return [...steps, { title: "One answer from you", detail: "Then I’ll carry on", state: "need" }];
    const next = run.next_on && run.next_on > today ? shortDate(run.next_on) : "The next working day";
    return [...steps, { title: "My next look", detail: next, state: "hold" }];
  }
  const plan = planFor(d, today, !!held, plans);
  if (plan !== undefined) {
    if (c.policy.blocker !== "unknown")
      steps.push({
        title: "Found what’s holding it up",
        detail: blockers[c.policy.blocker],
        state: "done",
      });
    if (!plan)
      return [...steps, { title: "A plan to get it paid", detail: "Ready when you are", state: "need" }];
    const sent = plan.steps.filter((s) => s.state === "sent").length;
    const next = nextStep(plan);
    return [
      ...steps,
      { title: "Planned the follow-ups", detail: "You approved them", state: "done" },
      {
        title: sent + " of " + plan.steps.length + " messages sent",
        detail: next ? "Next on " + shortDate(next.on) : undefined,
        state: next ? "hold" : "done",
      },
    ];
  }
  steps.push(
    c.contact === "authorized"
      ? { title: "Confirmed who to write to", state: "done" }
      : { title: "Who handles payment", detail: "I need this from you", state: "need" },
  );
  if (c.policy.disputed || c.refusal)
    return [
      ...steps,
      {
        title: "Held every follow-up",
        detail: c.refusal ? "They refused to pay" : "They question the work or the fee",
        state: "hold",
      },
    ];
  steps.push(
    c.policy.blocker === "unknown"
      ? { title: "What’s holding it up", detail: "Not known yet", state: "need" }
      : { title: "Found what’s holding it up", detail: blockers[c.policy.blocker], state: "done" },
  );
  if (held || c.policy.paused)
    steps.push({ title: "Holding follow-ups", detail: held ?? "You paused them", state: "hold" });
  else if (task.kind === "proposal")
    steps.push({ title: "Wrote one follow-up", detail: "It waits for your yes", state: "done" });
  else if (task.kind === "wait")
    steps.push({
      title: "Waiting before I ask again",
      detail: task.reviewOn ? "Back on " + shortDate(task.reviewOn) : undefined,
      state: "hold",
    });
  return steps;
}

/** Typed text placed mid-sentence. Leaves names and initials such as "UGC" alone. */
export const inline = (text: string) =>
  /^(?:One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|A|An|The)\b/.test(text)
    ? text[0].toLowerCase() + text.slice(1)
    : text;

export function negotiatorWork(d: Deal, floor?: number, canDraft = true): Step[] {
  const offer = d.draft?.offer ?? d.offer;
  const settled = d.confirmed && !d.draft;
  const gaps = settled ? [] : reviewChecks(offer);
  return [
    {
      title: "Read their offer",
      detail: money(offer.fee) + " for " + inline(offer.scope),
      state: "done",
    },
    settled
      ? { title: "Closed the talks", detail: "You both agreed the terms", state: "done" }
      : {
          title: "Looked for what’s missing",
          detail: gaps.length ? gaps.map((g) => g.label).join(", ") : "Nothing obvious",
          state: "done",
        },
    ...(settled
      ? []
      : ([
          floor === undefined
            ? { title: "Your hours and rate", detail: "I need this to find your floor", state: "need" }
            : { title: "Worked out your floor", detail: money(floor), state: "done" },
          ...(floor === undefined || !canDraft
            ? []
            : [{ title: "Wrote your reply", detail: "Check it, then send it yourself", state: "done" }]),
        ] as Step[])),
  ];
}

export function reviewerWork(d: Deal, canDraft = true): Step[] {
  const settled = d.confirmed && !d.draft;
  const version = d.draft?.offer ?? d.offer;
  const moved = d.draft ? compare(d.offer, d.draft.offer) : [];
  const gaps = settled || d.recovery ? [] : reviewChecks(version);
  const steps: Step[] = [
    {
      title: d.draft ? "Read both versions" : "Read the terms",
      detail: d.draft ? d.source + ", then " + d.draft.source : d.source,
      state: "done",
    },
  ];
  if (d.draft)
    steps.push({
      title: "Compared them line by line",
      detail: moved.length
        ? "Moved: " + moved.map((k) => fields[k].toLowerCase()).join(", ")
        : "Nothing moved",
      state: "done",
    });
  if (settled) return [...steps, { title: "Saved what you both agreed", state: "done" }];
  steps.push({
    title: "Looked for gaps",
    detail: gaps.length ? gaps.map((g) => g.label).join(", ") : "Nothing to ask",
    state: "done",
  });
  steps.push(
    gaps.length || moved.length
      ? {
          title: "Listed what to ask them",
          detail: canDraft ? "Check the message, then send it yourself" : undefined,
          state: "done",
        }
      : { title: "Your yes", detail: "Tell me when both sides agree", state: "need" },
  );
  return steps;
}
