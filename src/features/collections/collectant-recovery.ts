import { z } from "zod";
import type { assessReviewer } from "./collectant-reviewer";
import { decideReceivable } from "./case-policy";
import { cashReceived, collectionPath, nextCollectantTask, remainingCash, type CollectantCase } from "./collectant-workflow";

const minor = z.number().int().min(0).max(100_000_000_000).nullable();
const scenario = z.object({
  priority: z.enum(["undecided", "relationship", "net_cash"]),
  history: z.enum(["unknown", "resolved_before", "missed_dates"]),
  feeMinor: minor,
  offerMinor: minor,
}).strict();
export type RecoveryScenario = z.infer<typeof scenario>;
export const defaultScenario: RecoveryScenario = { priority: "undecided", history: "unknown", feeMinor: null, offerMinor: null };

type Assessment = ReturnType<typeof assessReviewer>;
type Route = "closed" | "pause" | "verify" | "private" | "dispute" | "referral" | "evidence" | "wait" | "allocation" | "terms" | "quote" | "commercial" | "compare" | "alternative" | "authority";

/** Private planning only. The quote is a fixed, all-in fee payable even on failure.
 * Both alternatives apply to the entire current balance in the case currency. */
export function planRecovery(c: CollectantCase, today: string, reviewer: Assessment, hasBankReview: boolean, input = defaultScenario) {
  if (collectionPath(c) !== "recover") return null;
  if (reviewer.caseId !== c.id || reviewer.revision !== c.revision) throw new Error("Refresh the recovery assessment.");
  const { priority, history, feeMinor, offerMinor } = scenario.parse(input);
  const balance = remainingCash(c);
  if (offerMinor !== null && offerMinor > balance) throw new Error("The offer exceeds the open balance.");
  const task = nextCollectantTask(c, today);
  const issues = reviewer.issues;
  const result = (route: Route, title: string, why: string, next: string, fallback: string, compare = false) => ({
    route, title, why, next, fallback, caseId: c.id, revision: c.revision, reviewOn: task.reviewOn,
    evidenceIds: reviewer.reviewedEvidenceIds, attempts: c.policy.attempts, executionAuthorized: false as const,
    economics: compare ? {
      balance, feeMinor, offerMinor,
      fullRecoveryNet: feeMinor === null ? null : balance - feeMinor,
      incrementalNet: feeMinor === null || offerMinor === null ? null : balance - feeMinor - offerMinor,
      noRecoveryNet: feeMinor === null ? null : 0 - feeMinor,
    } : null,
  });
  const reassess = "Reassess after the case or evidence changes.";
  if (task.kind === "closed") return result("closed", task.title, task.detail, "Preserve the recorded outcome.", "");
  if (c.policy.paused) return result("pause", "Keep the case paused", "The operator paused work.", "Wait for an authorised review.", reassess);
  if (c.pendingClaim || hasBankReview || issues.some(i => i.code === "payment_reported")) {
    return result("verify", "Reconcile the payment first", "A payment claim or bank review is outstanding.", "Compare the reference, amount and allocation with the seller’s records. Keep outreach on hold.", "Recalculate only after the payment review is complete.");
  }
  if (c.contact === "objected" || issues.some(i => i.code === "restriction_reported")) {
    return result("private", "Keep the review private", "A contact objection or restriction was recorded.", "Preserve the thread and document the restriction. Do not use another recipient or channel.", "Review remaining options internally with the seller.");
  }
  if (c.policy.disputed || issues.some(i => i.code === "delivery_contested")) {
    return result("dispute", "Reconstruct the disputed work", "The obligation or delivery is contested.", "Compare the agreed scope, changes and acceptance against the objection. Suspend requests.", "If the disagreement remains, prepare both positions for independent review.");
  }
  if (c.referral?.status === "declined") return result("referral", task.title, task.detail, "Record why the professional declined and review the remaining options privately.", "If the seller chooses another professional, confirm scope and consent again.");
  if (c.referral) return result("referral", task.title, task.detail, "Keep direct requests suspended and record the professional’s response.", "If declined, review the reason and alternatives with the seller.");
  if (reviewer.status !== "references_reviewed") {
    const problem = issues.find(i => i.severity === "hold") ?? issues[0]!;
    return result("evidence", "Review the supporting records", problem.detail, "Resolve the flagged evidence before comparing routes.", reassess);
  }
  const decision = decideReceivable(c.policy, {
    caseId: c.id, dueDate: c.intake.dueDate, payableNow: balance, cashReceived: cashReceived(c),
    settled: balance === 0, cancelled: false, pendingClaim: false, remindersPaused: false,
  }, today);
  if (decision.kind === "wait") return { ...result("wait", "Check the agreed timeline", "A payment or response window is still open.", "Review the timing and any incoming receipts before escalation.", reassess), reviewOn: decision.reviewOn };
  if ((decision.kind === "review" && decision.action === "review_balance") || (c.refusal && c.refusal.amountMinor !== balance)) {
    return result("allocation", "Separate the outstanding amounts", "The recorded commitment or refusal differs from the current balance.", "Reconcile receipts and identify which items remain contested. Do not infer acceptance of the remainder.", "Review the updated payer position before comparing a whole-balance offer.");
  }
  const elapsed = c.elapsedPromiseDates ?? [];
  const exhausted = elapsed.length >= 2 || (decision.kind === "review" && decision.action === "review_escalation") || history === "missed_dates" || (c.policy.promise && c.policy.promise.date < today);
  const reason = c.refusal ? "The payer explicitly refused payment." : "The payer has not responded.";
  const fallback = "If the position changes, review the new terms and verify any receipt before updating the balance.";
  if (offerMinor === balance) return result("terms", "Check the full payment offer", "The offer covers the open balance.", "Review conditions and payment timing with the seller. No cash has been recorded.", fallback, true);
  if (feeMinor !== null && feeMinor >= balance - (offerMinor ?? 0)) {
    return result("alternative", "Look for a lower-cost route", "Even full recovery after the fee would leave no extra cash over the alternative.", "Review the offer conditions or a less costly route before committing funds.", "If neither is viable, preserve the evidence and agree a review date.", true);
  }
  if (!exhausted && (priority === "relationship" || (history === "resolved_before" && priority !== "net_cash"))) {
    if (!c.refusal && c.contact !== "authorized") return result("authority", "Review contact authority", "The payment contact is unconfirmed.", "Check the contracting party and permission privately.", "If authority is unavailable, keep the case under internal review.");
    return result("commercial", "Prepare a commercial review", reason + (history === "resolved_before" ? " A prior issue was resolved commercially." : " The seller wants to preserve the relationship."), c.refusal ? "Compare the refusal with the acceptance record and prepare one private resolution option for the seller." : "Identify the previous approval step and prepare one focused question for seller review.", "If no new information emerges, compare a professional quote before repeating any request.", true);
  }
  const basis = elapsed.length >= 2
    ? `No receipt was recorded before the commitments for ${elapsed.slice(-2).join(" and ")} were replaced. Check the payment history before another request.`
    : exhausted ? "Previous attempts or missed dates make another reminder less useful." : reason;
  if (feeMinor === null) return result("quote", "Prepare a cost comparison", basis + " The fee is unknown.", "Prepare a private chronology and identify what an all-in quote must cover. Obtain consent before sharing.", "If no quote is available, compare commercial options or a dated pause.", true);
  return result("compare", "Review the professional route", basis, "Compare the fee at risk, timing and terms with the seller. Confirm authority before any referral.", "If the seller declines, preserve the record and review a commercial alternative.", true);
}
