import {
  cashReceived, hasCurrentApproval, nextCollectantTask, remainingCash, reviewerAssessment,
  type CollectantCase, type EvidenceKind, type NextTask,
} from "./collectant-workflow";

type Step = EvidenceKind | "contact" | "claim" | "resolve_claim" | "receipt" | "promise" | "reconcile"
  | "blocker" | "upstream" | "dispute" | "resolve_dispute" | "refusal" | "resolve_refusal"
  | "refer" | "referral_update" | "decline_referral" | "end_referral" | "resume";

export type ChainBranch = {
  when: string;
  owner: NextTask["owner"];
  next: string;
  step: Step | null;
};

function branch(when: string, owner: ChainBranch["owner"], next: string, step: Step | null = null): ChainBranch {
  return { when, owner, next, step };
}

const payment = branch("Payer reports a transfer", "Verifier", "Hold requests and match the transfer to this invoice before counting cash.", "claim");
const receipt = branch("Receipt confirmed", "Verifier", "Record only the allocated amount. Recheck any remaining balance.", "receipt");
const refusal = branch("Payer refuses payment", "Reviewer", "Keep the exact statement and amount. Suspend requests and compare the refusal with the agreement.", "refusal");
const referral = branch("Seller authorises a referral", "Operator", "Record the review owner and date. Keep the balance open until the outcome is known.", "refer");
const commitment = branch("Payer gives a firm date", "Collectant", "Record the amount and date. Check receipts after that date before considering a follow-up.", "promise");
const disputed = branch("Payer contests the work", "Reviewer", "Pause requests and compare the agreed scope with the delivery record.", "dispute");

function branches(c: CollectantCase, task: NextTask, today: string): ChainBranch[] {
  if (task.kind === "closed" || c.pendingMail?.length) return [];
  if (c.pendingClaim) return [
    ...(remainingCash(c) > 0 ? [receipt] : []),
    branch("Claim review complete", "Verifier", "Resolve the claim only when no more cash needs recording. Check remaining restrictions.", "resolve_claim"),
  ];
  if (c.policy.paused) return c.contact === "objected" ? [receipt] : [
    branch("Seller resumes the case", "Operator", "Recheck all restrictions and approvals before any contact.", "resume"), receipt,
  ];
  if (c.policy.disputed) return [
    branch("Disputed facts resolved", "Reviewer", "Record the resolution and recheck the outstanding amount and contact permissions.", "resolve_dispute"),
    ...(remainingCash(c) > 0 ? [payment] : []),
  ];
  if (c.referral) {
    const { status, owner, reviewOn } = c.referral;
    if (status === "declined") return [referral,
      branch("Seller ends this referral", "Operator", "Record the decision and review the original case with its restrictions intact.", "end_referral"), receipt];
    return [
      branch(status === "pending" ? "Professional accepts" : "Professional provides an update", "Operator",
        `Record the response and next review for ${owner}. Keep direct requests suspended.`, "referral_update"),
      ...(status === "pending" ? [branch("Professional declines", "Reviewer", "Keep the reason and compare other options with the seller.", "decline_referral")] : [receipt]),
      branch(`No update by ${reviewOn}`, "Operator", `${owner} reviews the handoff and records a new check date. No automatic contact.`, "referral_update"),
    ];
  }
  if (c.contact === "objected") return [payment, receipt, referral];
  if (c.refusal) {
    const changed = branch("Payer withdraws the refusal", "Reviewer", "Record the new position. Check terms and authority before considering further contact.", "resolve_refusal");
    const scope = c.refusal.amountMinor !== remainingCash(c)
      ? branch("Refusal and balance differ", "Verifier", "Separate the refused amount from other items. Confirm allocation before comparing offers.")
      : disputed;
    return [scope, changed, referral, payment];
  }
  const missing = reviewerAssessment(c).missing;
  if (missing.length) return [
    branch(`Evidence available · ${missing[0]}`, "Reviewer", "Record the source and recheck the remaining evidence and permissions.", missing[0]),
    payment, refusal,
  ];
  if (task.action === "review_balance") return [
    branch("Allocation confirmed", "Verifier", "Retire the old commitment baseline and reassess the unpaid amount.", "reconcile"), payment, refusal,
  ];
  if (task.action === "verify_contact") return [
    branch("Contact status confirmed", "Reviewer", "Record the scope of authority or an objection before reviewing any message.", "contact"), payment, refusal,
  ];
  if (task.action === "review_escalation") return [referral, payment, refusal];
  if (task.kind === "wait" && task.reviewOn && task.reviewOn > today) {
    // Forecast using exactly the same policy, with no synthetic actions or journal writes.
    const forecast = nextCollectantTask(c, task.reviewOn);
    return [
      branch(`No change by ${task.reviewOn}`, forecast.owner,
        forecast.kind === "proposal" ? `Recheck receipts and review “${forecast.title}”. Fresh approval required.` : forecast.title),
      ...(c.policy.promise ? [] : [commitment]), payment, refusal,
    ];
  }
  const blocker = {
    agency_dependency: branch("Agency reports brand funding", "Verifier", "Keep the upstream report separate and check for payment to the seller.", "upstream"),
    missing_document: branch("Document accepted", "Reviewer", "Record the acknowledgement and update the remaining payment blocker.", "blocker"),
    approval_pending: branch("Approval granted", "Reviewer", "Update the blocker and check whether finance has a firm payment date.", "blocker"),
    cash_shortfall: branch("Payer proposes instalments", "Operator", "Review the terms with the seller. Record only a confirmed commitment.", "promise"),
    unresponsive: branch("Silence continues", "Reviewer", "Check delivery and previous attempts. Compare a bounded escalation with a private review."),
    unknown: branch("Payer identifies a blocker", "Reviewer", "Record the new reason and reassess who can resolve it.", "blocker"),
  }[c.policy.blocker];
  const repeated = (c.elapsedPromiseDates?.length ?? 0) >= 2;
  if (repeated) return [
    branch("Another date is offered", "Reviewer", "Compare the two prior elapsed commitments with receipts. Check what changed before accepting a replacement date.", "promise"),
    referral, payment, refusal,
  ];
  const first = task.action === "follow_up_commitment"
    ? branch("Follow-up produces no payment", "Reviewer", "Review escalation options and the cost of further work before any repeat request.")
    : blocker;
  return [first, ...(first.step === "promise" ? [] : [commitment]), payment, refusal];
}

/** Recomputed for one case revision and review day. No branch authorises an action. */
export function planActionChain(c: CollectantCase, today: string, advice?: ChainBranch | null) {
  const task = nextCollectantTask(c, today);
  const outcomes = branches(c, task, today);
  // Dashboard advice can prioritise a review step, without replacing specialised outcomes.
  if (advice && task.kind === "proposal" && (advice.step === "contact" || advice.step === "blocker")) {
    if (task.action === "request_status" && outcomes[0]?.step === advice.step) outcomes.shift();
    outcomes.unshift(advice);
  }
  const approved = hasCurrentApproval(c, today);
  const missing = reviewerAssessment(c).missing;
  let suggested: Step | null = null;
  if (task.kind === "review" && !c.pendingMail?.length && !c.pendingClaim && !c.policy.paused && c.contact !== "objected" && !c.policy.disputed) {
    if (c.referral) suggested = c.referral.status === "declined" ? null : "referral_update";
    else if (missing.length) suggested = missing[0]!;
    else if (task.action === "verify_contact") suggested = "contact";
    else if (task.action === "review_balance") suggested = "reconcile";
  }
  return {
    caseId: c.id, revision: c.revision, asOf: today, task, approved, suggested,
    remainingMinor: remainingCash(c), receivedMinor: cashReceived(c),
    branches: outcomes, executionAuthorized: false as const,
  };
}
