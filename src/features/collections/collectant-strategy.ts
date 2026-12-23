import "server-only";

import type { ChainBranch } from "./collectant-action-chain";
import { z } from "zod";
import { assertCollectantOperator, replayCollectantJournal, type CollectantScope } from "./collectant-journal";
import type { ReviewRpc } from "./collectant-postgres";
import { cashReceived, nextCollectantTask, remainingCash, type CollectantCase } from "./collectant-workflow";

export const strategyQuestions = {
  owner: "Could you confirm who is handling this payment, the amount scheduled and the date of the next approved payment run?",
  cutoff: "Could you confirm whether this invoice is included in the next payment run, the cutoff for any missing documents and the expected transfer date?",
  thread: "Could you share the latest processing update and the expected payment date for this invoice?",
  brief: "Could you confirm whether this invoice has been processed or share the expected payment date?",
} as const;

const histories = z.array(z.object({
  id: z.string().min(1), head: z.number().int().positive(), events: z.array(z.unknown()).max(1000),
}).strict()).max(10);

export async function payerStrategy(rpc: ReviewRpc, scope: CollectantScope, current: CollectantCase, today: string) {
  assertCollectantOperator(scope);
  const prior: CollectantCase[] = [];
  if (current.intake.payerRoot) {
    const rows = histories.parse(await rpc({ op: "payer_history", org: scope.organizationId, actor: scope.actorId,
      id: current.id, expected: current.revision }));
    const seen = new Set([current.id]);
    for (const row of rows) {
      const { state } = replayCollectantJournal(row.events, scope.organizationId, row.id);
      if (seen.has(row.id) || state.revision !== row.head || state.audit.at(-1)!.on > today ||
        (state.intake.payerRoot ?? state.id) !== current.intake.payerRoot || state.intake.payer !== current.intake.payer)
        throw new Error("Inconsistent payer history");
      prior.push(state);
      seen.add(row.id);
    }
  }
  return recommendStrategy(current, prior, today);
}

function elapsed(c: CollectantCase, today: string) {
  const dates = new Set(c.elapsedPromiseDates);
  const p = c.policy.promise;
  if (p && p.date < today && !c.closed && !c.pendingClaim && !c.policy.paused && !c.policy.disputed &&
      !c.referral && p.cashReceivedAtConfirmation === cashReceived(c)) dates.add(p.date);
  return dates.size;
}

// A reply can arrive on an earlier thread after a newer reminder. Compare the
// reply's recorded revision, not the position of its parent email.
function currentSignals(c: CollectantCase, today: string) {
  const delivered = (c.emails ?? []).filter(e => e.status === "delivered");
  const lastReply = delivered.reduce((latest, e) => Math.max(latest, ...e.replies), 0);
  const replyDate = c.audit.find(a => a.revision === lastReply)?.on;
  const reviewed = c.audit.flatMap(a => a.entries ?? []);
  const reminders = reviewed.filter(e => e.kind === "reminder");
  const updates = reviewed.filter(e => e.kind !== "reminder" && e.kind !== "note");
  const lastUpdate = updates.at(-1)?.on;
  const lastReceipt = c.receipts.at(-1)?.on;
  const mature = (on: string) => Date.parse(today) - Date.parse(on) >= 3 * 86400000 &&
    (!lastUpdate || lastUpdate < on) && (!lastReceipt || lastReceipt < on);
  const recentUnanswered = delivered.filter(e => e.revision > lastReply && !e.replies.length && mature(e.on)).length;
  const lastDelivery = delivered.at(-1);
  return {
    recentUnanswered,
    importedReminders: reminders.length,
    reviewReminders: reminders.filter(r => mature(r.on) && (!lastReply || (replyDate && r.on > replyDate))).length,
    lastReply, lastUpdate,
    currentResponse: !!lastDelivery && lastReply > lastDelivery.revision && !reminders.some(r => replyDate && r.on > replyDate),
  };
}

const contactCheck: ChainBranch = {
  when: "Contact authority checked", owner: "Reviewer", step: "contact",
  next: "Record the verified status and its source. Keep outreach on hold if permission is unclear.",
};
const ownerCheck: ChainBranch = {
  when: "A new approval requirement comes to light", owner: "Reviewer", step: "blocker",
  next: "Record the payment blocker and its source before reviewing another request.",
};
const threadCheck: ChainBranch = {
  when: "The conversation identifies a delay", owner: "Reviewer", step: "blocker",
  next: "Record the latest explanation and recheck the proposed next action.",
};

// Advisory only. The current payment policy always controls timing and permissions.
export function recommendStrategy(current: CollectantCase, prior: CollectantCase[], today: string) {
  const task = nextCollectantTask(current, today);
  if (task.kind === "closed" || current.pendingMail?.length) return null;
  const delays = prior.flatMap(c => {
    const last = c.receipts.at(-1);
    if (!last || remainingCash(c) || c.pendingClaim || c.policy.disputed) return [];
    return [Math.round((Date.parse(last.on) - Date.parse(c.intake.dueDate)) / 86400000)];
  });
  const late = delays.filter(n => n > 0).length;
  const all = [current, ...prior];
  const dates = all.reduce((n, c) => n + elapsed(c, today), 0);
  const deliveries = all.flatMap(c => c.emails ?? []).filter(e => e.status === "delivered");
  const replies = deliveries.filter(e => e.replies.length).length;
  const unanswered = deliveries.filter(e => !e.replies.length && Date.parse(today) - Date.parse(e.on) >= 3 * 86400000).length;
  const { recentUnanswered, importedReminders, reviewReminders, currentResponse, lastReply, lastUpdate } = currentSignals(current, today);
  const facts = { prior: prior.length, settled: delays.length, late, dates, delivered: deliveries.length, replies,
    unanswered, recentUnanswered, importedReminders, lastReply, lastUpdate };
  const suggest = (title: string, reason: string, question?: string, branch?: ChainBranch) => ({
    title, reason, facts,
    question: task.kind === "proposal" && (task.action === "request_status" ||
      (task.action === "follow_up_commitment" && question === strategyQuestions.owner)) ? question ?? null : null,
    branch: task.kind === "proposal" ? branch ?? null : null,
  });
  if (task.kind !== "proposal") {
    if (current.refusal && !current.pendingClaim && !current.referral && !current.policy.disputed && !current.policy.paused && current.contact !== "objected") {
      if (current.refusal.amountMinor > remainingCash(current))
        return suggest("Reconcile the refusal with later receipts", "The refused amount exceeds the current balance. Check how receipts were allocated before reviewing the remaining dispute.");
      if (current.refusal.amountMinor < remainingCash(current))
        return suggest("Separate the refused amount", "Match the refusal to the affected items. Check the status of the remaining items separately and keep outreach on hold.");
      return suggest("Review the full refusal", "Compare the statement with the agreement, delivery and acceptance records. Review resolution or referral options with the seller.");
    }
    if (!prior.length && !dates && !deliveries.length && !importedReminders && !lastUpdate) return null;
    return suggest("Keep the current review in place", "Follow the case instructions above. Previous payments and replies do not change the current restrictions or review date.");
  }
  if (prior.some(c => c.contact === "objected"))
    return suggest("Check the scope of the earlier objection", "A linked case records an objection. Confirm which contact and channel it covers before considering any outreach.", undefined, contactCheck);
  if (recentUnanswered >= 2)
    return suggest("Check the payment contact first", "Two or more delivered emails on this invoice have no linked reply after three days. Check other channels and verify the finance contact before another request.", undefined, contactCheck);
  if (reviewReminders >= 2)
    return suggest("Check the earlier reminders", "Two or more earlier reminders were recorded for this invoice. Check delivery and any replies outside Stackivo before following up.", undefined, contactCheck);
  if (task.action === "follow_up_commitment" && current.policy.promise) {
    const date = current.policy.promise.date;
    return dates >= 2
      ? suggest("Check who can release payment", "The " + date + " commitment has elapsed and another date also passed without a matching receipt on record. Check transfers first, then confirm the payment owner before accepting a replacement date.", strategyQuestions.owner, ownerCheck)
      : suggest("Check the transfer before following up", "The " + date + " commitment has passed. Check receipts and the conversation for a transfer reference. A transfer claim needs verification before any further reminder.");
  }
  if (task.action !== "request_status") return prior.length || deliveries.length || dates || lastUpdate
    ? suggest(task.title, "The current payment issue takes priority. Check the latest response before following the proposed step.") : null;
  if (currentResponse)
    return suggest("Check the existing conversation", "A linked reply was recorded after the latest delivery on this invoice. Review that response before starting another thread.", strategyQuestions.thread, threadCheck);
  if (dates >= 2)
    return suggest("Check what changed before accepting another date",
      "At least two commitment dates elapsed without a matching receipt recorded at the time. Check receipts and confirm who controls the payment run.",
      strategyQuestions.owner, ownerCheck);
  if (!current.policy.attempts && !lastUpdate && unanswered >= 2 && replies === 0 &&
      prior.filter(c => !c.closed && remainingCash(c) > 0).reduce((n, c) => n + currentSignals(c, today).recentUnanswered, 0) >= 2)
    return suggest("Check earlier open invoices", "Earlier open invoices have multiple unanswered deliveries. Check for unrecorded responses before relying on this contact.", undefined, contactCheck);
  if (late >= 2 && late * 2 > delays.length)
    return suggest("Confirm the payment run and cutoff",
      "Most completed linked invoices had their final receipt recorded after the due date. Check whether a processing cutoff affects this invoice.",
      strategyQuestions.cutoff, ownerCheck);
  if (replies >= 2)
    return suggest("Check the existing conversation", "At least two delivered emails have linked replies. Look for an update in the existing thread before asking for a payment date.",
      strategyQuestions.thread, threadCheck);
  if (delays.length >= 2 && !late)
    return suggest("Start with a brief status check", "All completed linked invoices had their final receipt recorded by the due date. Check for an unrecorded transfer first.",
      strategyQuestions.brief);
  return prior.length || deliveries.length || dates || importedReminders
    ? suggest("Confirm the current blocker", "There is too little consistent evidence to infer a pattern. Ask about this invoice and check the next payment date.") : null;
}
export type PayerStrategy = ReturnType<typeof recommendStrategy>;
