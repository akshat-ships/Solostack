/** Offline collections decision kernel. No I/O, messages, or ledger writes. */
export type Blocker = "unknown" | "missing_document" | "approval_pending" | "cash_shortfall" | "agency_dependency" | "unresponsive";
export type ActionKind = "request_status" | "resolve_document" | "identify_approver" | "request_payment_plan" | "clarify_dependency" | "follow_up_commitment" | "review_escalation" | "review_dispute" | "verify_claim" | "verify_contact" | "review_balance";

type Evidence = { id: string; on: string; evidenceRef: string };
export type CaseEvent = Evidence & (
  | { type: "blocker_confirmed"; blocker: Blocker }
  | { type: "promise_confirmed"; amount: number; date: string; cashReceivedAtConfirmation: number }
  | { type: "dispute_opened" }
  | { type: "dispute_resolved" }
  | { type: "paused" }
  | { type: "resumed" }
  | { type: "contact_attempted"; action: ActionKind }
  | { type: "contact_verified" }
);

export interface CollectionCase {
  readonly invoiceId: string;
  readonly eventIds: readonly string[];
  readonly lastEventOn: string | null;
  readonly blocker: Blocker;
  readonly promise: { amount: number; date: string; cashReceivedAtConfirmation: number } | null;
  readonly disputed: boolean;
  readonly paused: boolean;
  readonly contactVerified: boolean;
  readonly attempts: number;
  readonly lastAttemptOn: string | null;
  readonly followedPromise: boolean;
}

export function newCollectionCase(invoiceId: string): CollectionCase {
  if (!invoiceId.trim()) throw new Error("Invoice required");
  const { caseId, ...fields } = newReceivableCase(invoiceId);
  return { invoiceId: caseId, ...fields };
}

export function newReceivableCase(caseId: string): CaseState {
  if (!caseId.trim()) throw new Error("Case required");
  return { caseId, eventIds: [], lastEventOn: null, blocker: "unknown", promise: null, disputed: false, paused: false, contactVerified: false, attempts: 0, lastAttemptOn: null, followedPromise: false };
}

function validDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const time = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === day;
}

function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Evidence events originate from a trusted, authorised intake layer, not an LLM. */
export function applyCaseEvent(state: CollectionCase, event: CaseEvent): CollectionCase;
export function applyCaseEvent(state: CaseState, event: CaseEvent): CaseState;
export function applyCaseEvent(state: CollectionCase | CaseState, event: CaseEvent): CollectionCase | CaseState {
  if (state.eventIds.includes(event.id)) return state;
  if (!event.id.trim() || !event.evidenceRef.trim() || !validDay(event.on) || (state.lastEventOn && event.on < state.lastEventOn)) throw new Error("Invalid or out-of-order case event");
  const next = { ...state, eventIds: [...state.eventIds, event.id], lastEventOn: event.on };
  switch (event.type) {
    case "blocker_confirmed": return { ...next, blocker: event.blocker };
    case "promise_confirmed":
      if (!Number.isFinite(event.amount) || event.amount <= 0 || !Number.isFinite(event.cashReceivedAtConfirmation) || event.cashReceivedAtConfirmation < 0 || !validDay(event.date) || event.date < event.on) throw new Error("Invalid payment commitment");
      // Repeating the same promise must not reopen the follow-up budget.
      return { ...next, promise: { amount: event.amount, date: event.date, cashReceivedAtConfirmation: event.cashReceivedAtConfirmation }, followedPromise: state.promise?.date === event.date ? state.followedPromise : false };
    case "dispute_opened": return { ...next, disputed: true };
    case "dispute_resolved": return { ...next, disputed: false };
    case "paused": return { ...next, paused: true };
    case "resumed": return { ...next, paused: false };
    case "contact_verified": return { ...next, contactVerified: true };
    case "contact_attempted": return { ...next, attempts: state.attempts + 1, lastAttemptOn: event.on, followedPromise: state.followedPromise || event.action === "follow_up_commitment" };
  }
}

/** Fresh read of existing authoritative invoice/settlement data. */
export interface InvoiceObservation {
  invoiceId: string;
  dueDate: string;
  payableNow: number;
  cashReceived: number;
  settled: boolean;
  settlementUncertain?: boolean;
  cancelled: boolean;
  pendingClaim: boolean;
  remindersPaused: boolean;
}

export type Decision =
  | { kind: "closed"; reason: "settled" | "cancelled" }
  | { kind: "wait"; reason: "paused" | "not_due" | "promise_pending" | "cooldown"; reviewOn: string | null }
  | { kind: "review"; action: ActionKind }
  | { kind: "proposal"; action: ActionKind; requiresApproval: true };

// Pilot defaults, not empirically calibrated. No autonomous execution permitted.
const MAX_ATTEMPTS = 3;
const COOLDOWN_DAYS = 3;

export type CaseState = Omit<CollectionCase, "invoiceId"> & { readonly caseId: string };
export type CaseObservation = Omit<InvoiceObservation, "invoiceId"> & { caseId: string };

/** Legacy entry point retains the native API and serialized state. */
export function decideCollection(state: CollectionCase, invoice: InvoiceObservation, today: string): Decision {
  const { invoiceId: stateId, ...stateFields } = state;
  const { invoiceId, ...observationFields } = invoice;
  return decideReceivable({ ...stateFields, caseId: stateId }, { ...observationFields, caseId: invoiceId }, today);
}

/** Source-independent decision inputs must already be validated by the adapter. */
export function decideReceivable(state: CaseState, invoice: CaseObservation, today: string): Decision {
  if (state.caseId !== invoice.caseId || !validDay(today) || !validDay(invoice.dueDate) || !Number.isFinite(invoice.payableNow) || invoice.payableNow < 0 || !Number.isFinite(invoice.cashReceived) || invoice.cashReceived < 0 || (state.lastEventOn && today < state.lastEventOn)) throw new Error("Invalid collection observation");
  if (invoice.cancelled) return { kind: "closed", reason: "cancelled" };
  if (invoice.settlementUncertain) return { kind: "review", action: "review_balance" };
  if (invoice.settled && invoice.payableNow === 0) return { kind: "closed", reason: "settled" };
  if (invoice.settled || invoice.payableNow === 0) return { kind: "review", action: "review_balance" };
  if (state.paused || invoice.remindersPaused) return { kind: "wait", reason: "paused", reviewOn: null };
  if (invoice.pendingClaim) return { kind: "review", action: "verify_claim" };
  if (state.disputed) return { kind: "review", action: "review_dispute" };
  if (today < invoice.dueDate) return { kind: "wait", reason: "not_due", reviewOn: invoice.dueDate };
  // A changed ledger needs review before labelling a commitment broken; even
  // partial cash or a reversal changes the next communication.
  if (state.promise && invoice.cashReceived !== state.promise.cashReceivedAtConfirmation) return { kind: "review", action: "review_balance" };
  if (state.promise && today <= state.promise.date) return { kind: "wait", reason: "promise_pending", reviewOn: addDays(state.promise.date, 1) };
  if (state.attempts >= MAX_ATTEMPTS || state.followedPromise) return { kind: "review", action: "review_escalation" };
  if (!state.contactVerified) return { kind: "review", action: "verify_contact" };
  if (state.lastAttemptOn) {
    const reviewOn = addDays(state.lastAttemptOn, COOLDOWN_DAYS);
    if (today < reviewOn) return { kind: "wait", reason: "cooldown", reviewOn };
  }
  const byBlocker: Record<Blocker, ActionKind> = {
    unknown: "request_status", missing_document: "resolve_document", approval_pending: "identify_approver", cash_shortfall: "request_payment_plan", agency_dependency: "clarify_dependency", unresponsive: "request_status",
  };
  return { kind: "proposal", action: state.promise ? "follow_up_commitment" : byBlocker[state.blocker], requiresApproval: true };
}
