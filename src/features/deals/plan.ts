import { planActionChain, type ChainBranch } from "../collections/collectant-action-chain";
import { reviewerAssessment, type CollectantCase } from "../collections/collectant-workflow";
import type { UpdateEvent } from "./reply";

type Action = UpdateEvent["action"];
const steps: Partial<Record<NonNullable<ChainBranch["step"]>, Action>> = {
  contact: "authorize",
  upstream: "upstream",
  claim: "claim",
  resolve_claim: "clear",
  receipt: "receipt",
  promise: "promise",
  reconcile: "reconcile",
  blocker: "blocker",
  dispute: "dispute",
  resolve_dispute: "resolve",
  refusal: "refusal",
  resolve_refusal: "changed",
  delivery: "delivery",
  resume: "resume",
};

export function recoveryOptions(c: CollectantCase, today: string, restricted: boolean) {
  if (!c.intake.dueDate) return [];
  const chain = planActionChain(c, today);
  const held = restricted || c.contact === "objected";
  return chain.branches.flatMap((b) => {
    const action = b.step ? steps[b.step] : undefined;
    if (held && (!action || !["receipt", "claim", "clear", "resolve"].includes(action))) return [];

    if (b.step && !action) return [];
    return [{ ...b, action }];
  });
}

import { availableUpdates, dealTask, type Deal } from "./model";

// These are shortcuts into the ordinary confirmation form. No button writes a
// fact or authorises contact on its own.
export function quickUpdates(d: Deal, today: string, restricted: boolean): Action[] {
  const c = d.recovery;
  if (!c) return [];
  const task = dealTask(d, today);
  const available = availableUpdates(d, today, restricted);
  const match = (...keys: Action[]) => keys.filter((k) => available.includes(k));
  if (c.pendingClaim) return match("receipt", "clear");
  if (d.deduction && !d.deduction.verified) return match("confirmDeduction", "removeDeduction");
  if (d.privateReview && d.privateReview > today) return match("receipt", "reviewLater");
  if (c.policy.disputed) {
    if (!available.includes("receipt")) return match("resolve");
    if (d.disputedPart?.needsAllocation || !d.disputedPart?.amount) return match("position", "receipt");
    if (d.disputedPart.accepted) return match("receipt", "reviewLater");
    return match("accepted", "receipt");
  }
  if (c.refusal && d.admission) return match("recommit", "receipt", "reviewLater");
  if (c.refusal && !c.facts.delivery) return match("delivery", "receipt");
  if (c.refusal) return match("position", "receipt", "reviewLater");
  if (c.contact === "objected" || restricted || c.policy.paused) return match("receipt");
  if (!c.intake.dueDate) return match("dateConfirmed", "receipt");
  if (task.action === "verify_contact") return match("authorize", "receipt");
  if (task.action === "review_balance") return match("reconcile", "receipt");
  if (reviewerAssessment(c).missing.includes("delivery")) return match("delivery", "receipt");
  return match("receipt", "claim");
}
