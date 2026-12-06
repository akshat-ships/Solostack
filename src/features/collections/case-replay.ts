import type { CollectionCaseEventRow, CollectionCaseRow } from "@/lib/supabase/types";
import { applyCaseEvent, newReceivableCase, type CaseEvent, type CollectionCase } from "./case-policy";

/** Persisted events must match the policy schema. Fail closed on drift. */
export function decodeCaseEvent(row: CollectionCaseEventRow): CaseEvent {
  const base = { id: row.id, on: row.occurred_on, evidenceRef: row.evidence_ref };
  switch (row.kind) {
    case "blocker_confirmed": {
      const blocker = row.blocker;
      if (blocker === "unknown" || blocker === "missing_document" || blocker === "approval_pending" || blocker === "cash_shortfall" || blocker === "agency_dependency" || blocker === "unresponsive") return { ...base, type: row.kind, blocker };
      break;
    }
    case "promise_confirmed":
      if (row.promise_amount !== null && row.promise_date !== null && row.promise_cash_baseline !== null) return { ...base, type: row.kind, amount: Number(row.promise_amount), date: row.promise_date, cashReceivedAtConfirmation: Number(row.promise_cash_baseline) };
      break;
    case "contact_attempted": {
      const action = row.action;
      if (action === "request_status" || action === "resolve_document" || action === "identify_approver" || action === "request_payment_plan" || action === "clarify_dependency" || action === "follow_up_commitment") return { ...base, type: row.kind, action };
      break;
    }
    case "dispute_opened": case "dispute_resolved": case "paused": case "resumed": case "contact_verified":
      return { ...base, type: row.kind };
  }
  throw new Error("Invalid stored collection event");
}

export function replayCase(row: CollectionCaseRow, events: readonly CollectionCaseEventRow[]): CollectionCase {
  if (events.length !== row.revision) throw new Error("Incomplete collection history");
  // Native persisted identity aliases the case ID until the schema migration.
  let state = newReceivableCase(row.invoice_id);
  for (const [index, event] of events.entries()) {
    if (event.invoice_id !== state.caseId || event.revision !== index + 1 || state.eventIds.includes(event.id)) throw new Error("Inconsistent collection history");
    state = applyCaseEvent(state, decodeCaseEvent(event));
  }
  const { caseId, ...fields } = state;
  return { invoiceId: caseId, ...fields };
}
