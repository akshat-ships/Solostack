import { istDateOf } from "@/features/compliance/msme/claim";
import type { HistoryEntry } from "./collectant-conversation";
import { applyCaseEvent, decideReceivable, newReceivableCase, type ActionKind, type Blocker, type CaseEvent, type CaseState } from "./case-policy";

/** Offline supervised workflow. No persistence, transport, identity proof or ledger writes. */
export const COLLECTANT_CURRENCIES = ["INR", "USD", "EUR", "GBP"] as const;
export type CollectantCurrency = typeof COLLECTANT_CURRENCIES[number];
export type CollectionPath = "collect" | "recover" | "coordinate";
export type ContactStatus = "unknown" | "authorized" | "objected";
export type Intake = { payer: string; payerRoot?: string; reference: string; currency: CollectantCurrency; dueDate: string; cashDueMinor: number; blocker: Blocker;
  payerEvidence?: string;
  initialContact?: { status: "authorized" | "objected"; reference: string };
  initialRefusal?: { amountMinor: number; reference: string } };
export type EvidenceKind = "agreement" | "delivery" | "obligor";
type Audit = { entries?: HistoryEntry[]; revision: number; on: string; label: string; reference: string };
type Receipt = { amountMinor: number; reference: string; on: string; provenance: "operator_attested" };
export type PendingMail = { key: string; receivedAt: string; delivery: number | null };
export type CollectantCase = {
  pendingMail?: PendingMail[];
  id: string; intake: Intake; revision: number; policy: CaseState;
  contact: ContactStatus; facts: Partial<Record<EvidenceKind, string>>;
  pendingClaim: string | null; upstreamClaim: string | null; receipts: readonly Receipt[];
  approval: { revision: number; on: string; action: ActionKind } | null;
  emails?: readonly { revision: number; on: string; status: "delivered" | "bounced"; route: string; replies: readonly number[] }[];
  elapsedPromiseDates?: readonly string[];
  refusal?: { amountMinor: number; reference: string; on: string };
  referral?: { owner: string; reviewOn: string; status: "pending" | "accepted" | "declined" };
  closed: "withdrawn" | "referred" | "unresolved" | null; audit: readonly Audit[];
};
export type NextTask = { kind: "review" | "proposal" | "wait" | "closed"; title: string; detail: string; owner: "Reviewer" | "Verifier" | "Collectant" | "Operator"; reviewOn: string | null; action?: ActionKind };

const MAX_MINOR = 100_000_000_000;
const BLOCKERS: readonly Blocker[] = ["unknown", "missing_document", "approval_pending", "cash_shortfall", "agency_dependency", "unresponsive"];
function day(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new Error("Enter a valid calendar date.");
  return value;
}
function plusDay(value: string, n: number) { return new Date(Date.parse(day(value)) + n * 86_400_000).toISOString().slice(0, 10); }
function text(value: string, max = 160) {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) throw new Error(`Enter a reference between 1 and ${max} characters.`);
  return trimmed;
}
function amount(value: number) {
  if (!Number.isSafeInteger(value) || value <= 0 || value > MAX_MINOR) throw new Error("Enter a positive amount with at most two decimal places.");
  return value;
}
export function parseMinor(value: string): number {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) throw new Error("Enter a positive amount with at most two decimal places.");
  const [whole, fraction = ""] = value.trim().split(".");
  return amount(Number(whole) * 100 + Number(fraction.padEnd(2, "0")));
}
const normalize = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
export function cashReceived(c: CollectantCase) { return c.receipts.reduce((sum, r) => sum + r.amountMinor, 0); }
export function remainingCash(c: CollectantCase) { return c.intake.cashDueMinor - cashReceived(c); }
export function collectionPath(c: CollectantCase): CollectionPath {
  if (c.refusal || c.referral || c.policy.blocker === "unresponsive" || c.policy.attempts >= 3) return "recover";
  return c.policy.blocker === "agency_dependency" ? "coordinate" : "collect";
}
export function enrollCollectant(cases: readonly CollectantCase[], id: string, input: Intake, today: string): CollectantCase {
  day(input.dueDate);
  return openCase(cases, id, input, today);
}
// Only Deals allows a confirmed balance without a payment date. Keep the
// ordinary dated intake strict. Blank means "unknown" and never enters ageing.
export function enrollUndatedBalance(id: string, input: Omit<Intake, "dueDate">, today: string) {
  return openCase([], id, { ...input, dueDate: "" }, today);
}
function openCase(cases: readonly CollectantCase[], id: string, input: Intake, today: string): CollectantCase {
  day(today); amount(input.cashDueMinor);
  const payer = text(input.payer), reference = text(input.reference);
  if (!COLLECTANT_CURRENCIES.includes(input.currency) || !BLOCKERS.includes(input.blocker)) throw new Error("Choose a supported currency and payment blocker.");
  if (cases.some((c) => c.id === id || (normalize(c.intake.payer) === normalize(payer) && normalize(c.intake.reference) === normalize(reference)))) throw new Error("This case or payer/reference already exists. Review the existing case instead.");
  const policy = applyCaseEvent(newReceivableCase(text(id)), { id: `${id}:1`, type: "blocker_confirmed", blocker: input.blocker, on: today, evidenceRef: "Operator intake" });
  const refusal = input.initialRefusal;
  if (refusal && amount(refusal.amountMinor) > input.cashDueMinor) throw new Error("Refused amount exceeds the open balance.");
  const state: CollectantCase = {
    id, intake: { ...input, payer, reference }, revision: 1, policy, contact: "unknown", facts: {},
    pendingClaim: null, upstreamClaim: null, receipts: [], approval: null, closed: null,
    audit: [{ revision: 1, on: today, label: refusal ? "Payment refusal recorded at intake" : "External balance attested at intake",
      reference: refusal ? text(refusal.reference, 500) : reference }],
  };
  if (input.payerEvidence !== undefined) state.facts.obligor = text(input.payerEvidence, 500);
  if (input.initialContact) {
    const { status, reference } = input.initialContact;
    if (status !== "authorized" && status !== "objected") throw new Error("Invalid initial contact status.");
    const evidenceRef = text(reference, 500);
    state.contact = status;
    if (status === "authorized") state.policy = applyCaseEvent(policy, {
      id: `${id}:1:contact`, type: "contact_verified", on: today, evidenceRef,
    });
  }
  if (refusal) state.refusal = { ...refusal, on: today };
  return state;
}

const TASKS: Record<ActionKind, [string, string]> = {
  request_status: ["Confirm the payment-run date", "Ask the authorized payment contact for the concrete reason and next payment date."],
  resolve_document: ["Resolve the missing document", "Identify the missing document, provide it through the appropriate channel and record acknowledgement."],
  identify_approver: ["Identify the payment approver", "Identify the actual approval step and request an accountable owner and date."],
  request_payment_plan: ["Review a payment plan", "Ask the authorized payer to propose an amount and date; the creditor must approve any terms."],
  clarify_dependency: ["Clarify the agency payment dependency", "Ask the contracted agency contact for the missing requirement, finance approver and date. Upstream funding is not creator payment."],
  follow_up_commitment: ["Review the missed commitment", "Check current receipts and the agreed date before a bounded manual follow-up."],
  review_escalation: ["Review recovery or handoff options", "Review the evidence and contact history; stop repeated attempts. Consider a consented professional handoff or close unresolved."],
  review_dispute: ["Resolve the disputed obligation", "Review the contested agreement, work or amount. No outreach proposal until resolved."],
  verify_claim: ["Check the reported payment", "Compare the claim with the creditor's actual payment evidence. A claim is not cash."],
  verify_contact: ["Confirm contact authority", "Confirm the relevant commercial payment contact and permission before any proposed communication."],
  review_balance: ["Reconcile the balance", "Reconcile the current collectible amount with the original promise and received cash. Do not count a promise as payment."],
};
export function reviewerAssessment(c: CollectantCase) {
  const required: EvidenceKind[] = ["obligor", ...(collectionPath(c) === "recover" ? ["agreement", "delivery"] as const : [])];
  return { missing: required.filter((f) => !c.facts[f]), supplied: Object.entries(c.facts).map(([kind, reference]) => ({ kind, reference })), upstreamClaim: c.upstreamClaim, disputed: c.policy.disputed };
}
export function verifierAssessment(c: CollectantCase) {
  return { status: c.pendingClaim ? "claim_unverified" : c.receipts.length ? "operator_attested" : "no_receipt_recorded", pendingClaim: c.pendingClaim, attestedMinor: cashReceived(c), remainingMinor: remainingCash(c), independentVerification: false as const };
}
export function nextCollectantTask(c: CollectantCase, today: string): NextTask {
  day(today);
  const task = (kind: NextTask["kind"], title: string, detail: string, owner: NextTask["owner"], reviewOn: string | null = today, action?: ActionKind): NextTask => ({ kind, title, detail, owner, reviewOn, action });
  if (c.closed) return task("closed", `Closed — ${c.closed}`, "No further contact. An unresolved balance is not recovered cash.", "Operator", null);
  if (remainingCash(c) === 0 && !c.pendingClaim && !c.policy.disputed) return task("closed", "Balance attested as received", "All starting collectible cash has been recorded by the operator. This is not independent payment verification.", "Verifier", null);
  if (c.pendingMail?.length) return task("review", "Review incoming email",
    "Check the original thread before another request. Existing payment and contact restrictions remain in place.", "Reviewer");
  if (c.referral || c.refusal) {
    const restriction = c.contact === "objected" ? "Contact objection recorded. Do not bypass it." : "Keep payer outreach on hold.";
    if (c.pendingClaim) return task("review", TASKS.verify_claim[0], TASKS.verify_claim[1], "Verifier", today, "verify_claim");
    if (c.policy.paused) return task("wait", "Case paused", restriction, "Operator", null);
    if (c.policy.disputed) return task("review", TASKS.review_dispute[0], TASKS.review_dispute[1], "Reviewer", today, "review_dispute");
    if (c.referral) {
      const { owner, status, reviewOn } = c.referral;
      if (status === "declined") return task("review", "Review the declined referral", "Check the reason and compare remaining options with the seller. " + restriction, "Reviewer");
      return task(reviewOn > today ? "wait" : "review", status === "accepted" ? "Check professional update" : "Check referral acceptance",
        `${owner} owns the next review. Confirm the outcome and reconcile any receipts. ${restriction}`, "Collectant", reviewOn);
    }
    const missing = reviewerAssessment(c).missing;
    return task("review", "Review the payment refusal", (missing.length
      ? `Check the payer’s statement against the missing evidence (${missing.join(", ")}). `
      : "Compare the refusal with agreed terms and delivery. Review a commercial resolution or a professional referral with the seller. ") + restriction, "Reviewer");
  }
  if (c.contact === "objected") return task("review", "Stop contact and review options", "Contact objection recorded. Do not bypass it or contact unrelated parties. Review an appropriate closure or professional referral.", "Reviewer");
  if (c.policy.paused) return task("wait", "Case paused", "Only the operator can resume; no communication proposal while paused.", "Operator", null);
  if (c.pendingClaim) return task("review", TASKS.verify_claim[0], TASKS.verify_claim[1], "Verifier", today, "verify_claim");
  if (c.policy.disputed) return task("review", TASKS.review_dispute[0], TASKS.review_dispute[1], "Reviewer", today, "review_dispute");
  if (!c.intake.dueDate) return task("review", "Confirm the payment date", "Check the chat or approval email for a specific date. You can record a credit now. Follow-ups and overdue calculations stay on hold.", "Reviewer");
  const missing = reviewerAssessment(c).missing;
  if (missing.length) return task("review", "Complete the evidence review", `Record references for ${missing.join(", ")}. Evidence references are operator attestations, not findings of legal validity.`, "Reviewer");
  const decision = decideReceivable(c.policy, { caseId: c.id, dueDate: c.intake.dueDate, payableNow: remainingCash(c), cashReceived: cashReceived(c), settled: remainingCash(c) === 0, cancelled: false, pendingClaim: false, remindersPaused: false }, today);
  if (decision.kind === "wait") return task("wait", decision.reason === "promise_pending" ? "Await the agreed payment date" : decision.reason === "not_due" ? "Wait until due" : c.emails?.at(-1)?.replies.length ? "Reply recorded · Wait before further contact" : "Await payer response", "Review at the scheduled date or when new evidence arrives; no extra chasing in the meantime.", "Collectant", decision.reviewOn);
  if (decision.kind === "closed") return task("closed", "Case closed", "No further action.", "Operator", null);
  const [title, detail] = TASKS[decision.action];
  if (decision.kind === "proposal" && c.contact !== "authorized") return task("review", TASKS.verify_contact[0], TASKS.verify_contact[1], "Reviewer", today, "verify_contact");
  return task(decision.kind, title, detail, decision.kind === "proposal" ? "Collectant" : decision.action === "review_balance" || decision.action === "verify_claim" ? "Verifier" : "Reviewer", today, decision.action);
}

export function hasCurrentApproval(c: CollectantCase, today: string): boolean {
  const task = nextCollectantTask(c, today);
  return !!c.approval && c.approval.revision === c.revision && c.approval.on === today && task.kind === "proposal" && task.action === c.approval.action;
}

export type WorkflowCommand = { replyTo?: number; expectedRevision: number; reference: string } & (
  | { type: "mail_sync"; items: PendingMail[] }
  | { type: "history"; entries: HistoryEntry[]; mailKey?: string }
  | { type: "evidence"; kind: EvidenceKind }
  | { type: "contact"; status: ContactStatus }
  | { type: "blocker"; blocker: Blocker }
  | { type: "claim"; status: "reported" | "resolved_no_payment" }
  | { type: "upstream_claim" }
  | { type: "receipt"; amountMinor: number; currency: CollectantCurrency }
  | { type: "promise"; amountMinor: number; date: string }
  | { type: "reconcile_commitment" }
  | { type: "dispute"; open: boolean }
  | { type: "pause"; paused: boolean }
  | { type: "refusal"; amountMinor: number }
  | { type: "resolve_refusal" }
  | { type: "refer"; owner: string; reviewOn: string }
  | { type: "referral_update"; status: "pending" | "accepted"; reviewOn: string }
  | { type: "decline_referral" }
  | { type: "end_referral" }
  | { type: "email_outcome"; status: "delivered" | "bounced"; occurredAt: string; copyVersion: number;
      sourceVersion: number; proposalKey: string; contentHash: string; route: string }
  | { type: "approve" }
  | { type: "complete" }
  | { type: "close"; reason: NonNullable<CollectantCase["closed"]> }
);
type EventInput = CaseEvent extends infer E ? E extends CaseEvent ? Omit<E, "id" | "on" | "evidenceRef"> : never : never;
export function transitionCollectant(c: CollectantCase, cmd: WorkflowCommand, today: string, replayLegacyClosure = false): CollectantCase {
  if (cmd.expectedRevision !== c.revision) throw new Error("Case changed. Review the latest state first.");
  day(today);
  if (today < c.audit[c.audit.length - 1]!.on) throw new Error("Cannot backdate a case event.");
  if (c.closed || (remainingCash(c) === 0 && !c.pendingClaim && !c.policy.disputed)) throw new Error("This case is closed.");
  const reference = text(cmd.reference, 500), revision = c.revision + 1;
  let next: CollectantCase = { ...c, revision, approval: null };
  const apply = (event: EventInput) => { next = { ...next, policy: applyCaseEvent(next.policy, { ...event, id: `${c.id}:${revision}`, on: today, evidenceRef: reference }) }; };
  // A superseded date is historical context only. Never treat it as proof of nonpayment.
  const prior = c.policy.promise;
  if ((cmd.type === "promise" || cmd.type === "refusal") && prior && prior.date < today
    && prior.cashReceivedAtConfirmation === cashReceived(c) && !c.pendingClaim && !c.policy.disputed && !c.policy.paused) {
    next.elapsedPromiseDates = [...(c.elapsedPromiseDates ?? []), prior.date];
  }
  let label: string;
  switch (cmd.type) {
    case "mail_sync": {
      if (!cmd.items.length || new Set(cmd.items.map(item => item.key)).size !== cmd.items.length ||
        cmd.items.some(item => c.pendingMail?.some(m => m.key === item.key) ||
          (item.delivery !== null && !c.emails?.some(e => e.status === "delivered" && e.revision === item.delivery))))
        throw new Error("Invalid incoming email batch");
      next.pendingMail = [...(c.pendingMail ?? []), ...cmd.items].sort((a,b) => a.receivedAt.localeCompare(b.receivedAt));
      label = "Incoming email awaiting review";
      break;
    }
    case "history": {
      if (cmd.mailKey) {
        const first = c.pendingMail?.[0];
        if (!first || first.key !== cmd.mailKey || (cmd.replyTo !== undefined && first.delivery !== cmd.replyTo) ||
          cmd.entries.some(entry => entry.kind === "reminder" ||
            entry.on !== istDateOf(first.receivedAt)))
          throw new Error("Check the incoming message, delivery and date.");
        next.pendingMail = c.pendingMail!.slice(1);
      } else if (cmd.replyTo !== undefined) throw new Error("Select a pending message first.");
      const previous = c.audit.flatMap(a => a.entries ?? []);
      const key = (item: HistoryEntry) => JSON.stringify([item.on, item.kind, normalize(item.quote)]);
      const seen = new Set(previous.map(key));
      let last = cmd.mailKey ? "" : previous.at(-1)?.on ?? "";
      for (const [i, item] of cmd.entries.entries()) {
        if (day(item.on) < last || item.on > today) throw new Error("Use message dates in order, through today.");
        if (!cmd.mailKey && seen.has(key(item))) throw new Error("This entry is already in the history. Skip the duplicate.");
        seen.add(key(item));
        last = item.on;
        const event = (body: EventInput) => {
          next.policy = applyCaseEvent(next.policy, { ...body, id: `${c.id}:${revision}:${i}`, on: today, evidenceRef: item.quote });
        };
        switch (item.kind) {
          case "note": break;
          case "reminder": {
            const p = next.policy;
            next.policy = { ...p, attempts: p.attempts + 1,
              lastAttemptOn: p.lastAttemptOn && p.lastAttemptOn > item.on ? p.lastAttemptOn : item.on,
              followedPromise: p.followedPromise || !!(p.promise && item.on > p.promise.date) };
            break;
          }
          case "objection": next.contact = "objected"; break;
          case "claim": next.pendingClaim = item.quote; break;
          case "dispute": event({ type: "dispute_opened" }); break;
          case "refusal":
            if (amount(item.amountMinor) > remainingCash(c)) throw new Error("Refusal exceeds the balance.");
            if (next.refusal) throw new Error("Keep one current refusal. Save earlier statements as context.");
            next.refusal = { amountMinor: item.amountMinor, on: item.on, reference: item.quote };
            next.policy = { ...next.policy, promise: null };
            break;
          case "promise":
            if (next.policy.promise || next.policy.followedPromise || next.refusal || next.referral || next.policy.paused ||
                next.policy.disputed || next.pendingClaim || next.contact === "objected")
              throw new Error("Review existing restrictions or commitments. Save superseded promises as context.");
            if (day(item.date) < today || amount(item.amountMinor) > remainingCash(c))
              throw new Error("Check the current amount and date. Save past commitments as context.");
            event({ type: "promise_confirmed", date: item.date, amount: item.amountMinor, cashReceivedAtConfirmation: cashReceived(c) });
            break;
          default: event({ type: "blocker_confirmed", blocker: item.kind });
        }
      }
      label = cmd.mailKey ? "Incoming email reviewed" : "Conversation reviewed";
      break;
    }
    case "evidence":
      if (!["agreement", "delivery", "obligor"].includes(cmd.kind)) throw new Error("Unsupported evidence type.");
      next.facts = { ...c.facts, [cmd.kind]: reference }; label = `${cmd.kind} reference reviewed`; break;
    case "contact":
      if (!["unknown", "authorized", "objected"].includes(cmd.status)) throw new Error("Invalid contact status.");
      if (c.contact === "objected" && cmd.status !== "objected") throw new Error("Contact objection requires a separate authorized review; do not resume here.");
      next.contact = cmd.status; if (cmd.status === "authorized") apply({ type: "contact_verified" }); label = `Contact ${cmd.status}`; break;
    case "blocker":
      if (!BLOCKERS.includes(cmd.blocker)) throw new Error("Unsupported blocker.");
      apply({ type: "blocker_confirmed", blocker: cmd.blocker }); label = "Blocker reviewed"; break;
    case "claim":
      if (cmd.status === "reported") { next.pendingClaim = reference; label = "Payment claim recorded — unverified"; }
      else if (cmd.status === "resolved_no_payment" && c.pendingClaim) { next.pendingClaim = null; label = "Payment claim reviewed — no additional cash recorded"; }
      else throw new Error("No pending claim to resolve.");
      break;
    case "upstream_claim": next.upstreamClaim = reference; label = "Upstream funding claim recorded — not creator payment"; break;
    case "receipt":
      amount(cmd.amountMinor);
      if (cmd.currency !== c.intake.currency || cmd.amountMinor > remainingCash(c)) throw new Error("Receipt currency or amount does not match the remaining balance.");
      if (c.receipts.some((r) => normalize(r.reference) === normalize(reference))) throw new Error("This payment reference has already been recorded.");
      next.receipts = [...c.receipts, { amountMinor: cmd.amountMinor, reference, on: today, provenance: "operator_attested" }];
      // A receipt does not resolve a separate outstanding claim or dispute. A
      // changed cash baseline routes a promise back to balance review.
      label = "Receipt recorded — operator attested"; break;
    case "promise":
      if (c.refusal || c.referral || c.policy.paused || c.policy.disputed || c.pendingClaim || c.contact === "objected") throw new Error("Resolve the current restriction before confirming a commitment.");
      if (amount(cmd.amountMinor) > remainingCash(c) || day(cmd.date) < today) throw new Error("Commitment amount/date is invalid.");
      apply({ type: "promise_confirmed", amount: cmd.amountMinor, date: cmd.date, cashReceivedAtConfirmation: cashReceived(c) }); label = "Payment commitment confirmed — not cash"; break;
    case "reconcile_commitment":
      if (!c.policy.promise || c.policy.promise.cashReceivedAtConfirmation === cashReceived(c)) throw new Error("No changed commitment balance to reconcile.");
      // Retire the superseded baseline; do not reset the attempt/follow-up budget.
      next.policy = { ...c.policy, promise: null }; label = "Changed commitment balance reconciled; remaining cash reviewed"; break;
    case "dispute": apply({ type: cmd.open ? "dispute_opened" : "dispute_resolved" }); label = cmd.open ? "Dispute opened" : "Dispute reviewed and resolved"; break;
    case "pause":
      if (!cmd.paused && c.contact === "objected") throw new Error("Cannot resume contact after an objection.");
      apply({ type: cmd.paused ? "paused" : "resumed" }); label = cmd.paused ? "Case paused" : "Case resumed"; break;
    case "refusal":
      if (amount(cmd.amountMinor) > remainingCash(c)) throw new Error("Refused amount exceeds the open balance.");
      next.refusal = { amountMinor: cmd.amountMinor, reference, on: today };
      next.policy = { ...c.policy, promise: null };
      label = "Payment refusal recorded"; break;
    case "resolve_refusal":
      if (!c.refusal) throw new Error("No current refusal to review.");
      delete next.refusal;
      label = "Changed payer position reviewed"; break;
    case "refer":
      if (c.referral && c.referral.status !== "declined") throw new Error("Review the current referral first.");
      if (day(cmd.reviewOn) < today) throw new Error("Choose today or a later review date.");
      next.referral = { owner: text(cmd.owner), reviewOn: cmd.reviewOn, status: "pending" };
      label = "Referral pending acceptance"; break;
    case "referral_update":
      if (!c.referral || c.referral.status === "declined" || !["pending", "accepted"].includes(cmd.status)
        || (c.referral.status === "accepted" && cmd.status !== "accepted")) throw new Error("Choose a valid update for an active referral.");
      if (day(cmd.reviewOn) < today) throw new Error("Choose today or a later review date.");
      next.referral = { ...c.referral, status: cmd.status, reviewOn: cmd.reviewOn };
      label = `Referral updated — ${cmd.status}`; break;
    case "decline_referral":
      if (c.referral?.status !== "pending") throw new Error("Only a pending referral can be declined.");
      next.referral = { ...c.referral, status: "declined", reviewOn: today };
      label = "Referral declined — review remaining options"; break;
    case "end_referral":
      if (!c.referral) throw new Error("No referral to end.");
      delete next.referral;
      label = "Referral ended after review"; break;
    case "email_outcome": {
      const task = nextCollectantTask(c, today);
      if (task.kind !== "proposal" || !task.action) throw new Error("Contact is on hold.");
      const delivered = cmd.status === "delivered";
      if (delivered) apply({ type: "contact_attempted", action: task.action });
      else next.contact = "unknown";
      next.emails = [...(c.emails ?? []), { revision, on: today, status: cmd.status, route: cmd.route, replies: [] }];
      label = delivered ? "Email delivered" : "Email bounced · Check the address";
      break;
    }
    case "approve": {
      const task = nextCollectantTask(c, today);
      if (task.kind !== "proposal" || !task.action) throw new Error("No eligible communication proposal to approve.");
      next.approval = { revision, on: today, action: task.action }; label = "Manual action approved — not performed"; break;
    }
    case "complete": {
      const task = nextCollectantTask(c, today);
      if (!c.approval || !hasCurrentApproval(c, today)) throw new Error("Review and approve the current action before recording completion.");
      apply({ type: "contact_attempted", action: c.approval.action }); label = `Manual action completion attested: ${task.title}`; break;
    }
    case "close":
      if (cmd.reason === "referred" && !replayLegacyClosure) throw new Error("Record a referral with an owner and review date instead.");
      if (!["withdrawn", "referred", "unresolved"].includes(cmd.reason)) throw new Error("Invalid closure reason.");
      next.closed = cmd.reason; label = `Closed — ${cmd.reason}`; break;
  }
  if (cmd.replyTo !== undefined) {
    const email = c.emails?.find(e => e.revision === cmd.replyTo);
    if (email?.status !== "delivered" || !["history","contact","blocker","claim","upstream_claim","promise","refusal","dispute","resolve_refusal"].includes(cmd.type)
      || (cmd.type === "claim" && cmd.status !== "reported")) throw new Error("Select a delivered email and a payer reply.");
    next.emails = c.emails!.map(e => e === email ? { ...e, replies: [...e.replies, revision] } : e);
    label = `Reply to email #${email.revision} · ${label}`;
  }
  return { ...next, audit: [...c.audit, { revision, on: today, label, reference, ...(cmd.type === "history" ? { entries: cmd.entries } : {}) }] };
}

/** Synthetic cases only, generated relative to the preview's fixed review day. */
export function collectantExamples(today: string): CollectantCase[] {
  return [
    { payer: "Sample design client", reference: "DEMO-104", currency: "INR", dueDate: plusDay(today, -18), cashDueMinor: 4_850_000, blocker: "missing_document" },
    { payer: "Sample fashion brand", reference: "DEMO-205", currency: "INR", dueDate: plusDay(today, -76), cashDueMinor: 7_200_000, blocker: "unresponsive" },
    { payer: "Sample campaign agency", reference: "DEMO-306", currency: "INR", dueDate: plusDay(today, -41), cashDueMinor: 3_500_000, blocker: "agency_dependency" },
  ].map((input, i) => enrollCollectant([], `demo-${i + 1}`, input as Intake, today));
}
