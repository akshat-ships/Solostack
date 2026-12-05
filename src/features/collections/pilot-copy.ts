import type { ActionKind, Blocker } from "./case-policy";

export const ACTION_LABELS: Record<ActionKind, string> = {
  request_status: "Confirm payment status",
  resolve_document: "Resolve missing documentation",
  identify_approver: "Identify the payment approver",
  request_payment_plan: "Review an instalment plan",
  clarify_dependency: "Clarify upstream payment dependency",
  follow_up_commitment: "Review the missed payment commitment",
  review_escalation: "Review escalation options",
  review_dispute: "Review disputed work or invoice",
  verify_claim: "Verify reported payment",
  verify_contact: "Verify the appropriate payment contact",
  review_balance: "Reconcile the balance",
};

export const BLOCKER_LABELS: Record<Blocker, string> = {
  unknown: "Not yet established", missing_document: "Missing documentation", approval_pending: "Awaiting approval", cash_shortfall: "Reported cash shortfall", agency_dependency: "Upstream payment dependency", unresponsive: "No response",
};

export const EVENT_LABELS: Record<string, string> = {
  blocker_confirmed: "Payment blocker recorded", promise_confirmed: "Payment commitment recorded", contact_attempted: "Previous contact recorded", contact_verified: "Payment contact verified", dispute_opened: "Dispute recorded", dispute_resolved: "Dispute resolved", paused: "Case paused", resumed: "Case resumed",
};
