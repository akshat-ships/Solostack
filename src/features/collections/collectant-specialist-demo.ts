import { planCollectantResolution } from "./collectant-resolution";
import { reviewerEvidenceSchema, type ReviewerEvidence } from "./collectant-reviewer";
import type { VerifierCase, VerifierCredit, VerifierAllocation, VerifierClaim } from "./collectant-verifier";
import { collectionPath, remainingCash, type CollectantCase, type CollectantCurrency } from "./collectant-workflow";

/** Fictional fixtures only. Never use this adapter with actual financial data. */
export const DEMO_SPECIALIST_ORG = "sample-workspace";
export type BankScenario = "off" | "matching" | "claim_only" | "duplicate" | "allocated" | "wrong_payer" | "historical" | "ambiguous" | "reversed";
export type DemoBankInput = { scenario: BankScenario; amountMinor: number; claimMinor: number | null; currency: CollectantCurrency };

export function sampleEvidence(state: CollectantCase, id: string, sourceReference: string, sourceKind: ReviewerEvidence["sourceKind"], reviewState: ReviewerEvidence["reviewState"], fact: ReviewerEvidence["fact"], recordedAtRevision = state.revision): ReviewerEvidence {
  const row = reviewerEvidenceSchema.parse({ id, organizationId: DEMO_SPECIALIST_ORG, caseId: state.id, recordedAtRevision, sourceReference, sourceKind, reviewState, fact });
  if (row.recordedAtRevision > state.revision) throw new Error("Evidence revision cannot be newer than this sample case.");
  return row;
}

export function reviewedSampleEvidence(state: CollectantCase): ReviewerEvidence[] {
  const make = (kind: string, sourceKind: ReviewerEvidence["sourceKind"], fact: ReviewerEvidence["fact"]) => sampleEvidence(state, `sample-${kind}`, `DEMO-${kind}`, sourceKind, "operator_reviewed", fact);
  return [make("payer", "agreement", { kind: "obligor", payer: state.intake.payer }), make("agreement", "agreement", { kind: "agreement", reference: "DEMO-SOW" }), make("delivery", "delivery_record", { kind: "delivery", status: "accepted" }), make("due", "invoice", { kind: "due_date", date: state.intake.dueDate }), ...(collectionPath(state) === "coordinate" ? [make("agency", "payer_reply", { kind: "agency_dependency", status: "reported_pending" })] : [])];
}

export function assessSpecialistDemo(state: CollectantCase, today: string, evidence: ReviewerEvidence[], bank: DemoBankInput) {
  const base = { organizationId: DEMO_SPECIALIST_ORG, state, today, evidence };
  if (bank.scenario === "off") return planCollectantResolution(base);
  if (remainingCash(state) <= 0) throw new Error("Choose a sample case with a remaining balance to assess a bank credit.");
  const enrolledAt = `${state.audit[0]!.on}T00:00:00Z`;
  const payerId = `sample-${state.id}`;
  const targetCase: VerifierCase = { organizationId: DEMO_SPECIALIST_ORG, caseId: state.id, revision: state.revision, payerId, invoiceReference: state.intake.reference, currency: state.intake.currency, remainingMinor: remainingCash(state), enrolledAt };
  const credit: VerifierCredit = { organizationId: DEMO_SPECIALIST_ORG, creditId: "sample-credit-1", accountId: "sample-account", transferReference: "DEMO-TRANSFER-01", payerId, invoiceReference: state.intake.reference, amountMinor: bank.amountMinor, currency: bank.currency, postedAt: `${today}T12:00:00Z`, source: "bank_import", status: "posted" };
  const credits = [credit], otherCases: VerifierCase[] = [], existingAllocations: VerifierAllocation[] = [];
  const claim: VerifierClaim | null = bank.claimMinor === null ? null : { organizationId: DEMO_SPECIALIST_ORG, caseId: state.id, claimId: "sample-claim", amountMinor: bank.claimMinor, currency: state.intake.currency, transferReference: credit.transferReference };
  switch (bank.scenario) {
    case "matching": break;
    case "claim_only": credit.source = "payer_claim"; break;
    case "duplicate": credits.push({ ...credit, creditId: "sample-credit-2", status: "reversed" }); break;
    case "allocated": existingAllocations.push({ organizationId: DEMO_SPECIALIST_ORG, accountId: credit.accountId, transferReference: credit.transferReference!, caseId: "sample-other-case", amountMinor: credit.amountMinor, currency: credit.currency }); break;
    case "wrong_payer": credit.payerId = "sample-other-payer"; break;
    case "historical": credit.postedAt = enrolledAt; break;
    case "ambiguous": otherCases.push({ ...targetCase, caseId: "sample-duplicate-case" }); break;
    case "reversed": credit.status = "reversed"; break;
    default: throw new Error("Unknown fictional bank scenario.");
  }
  return planCollectantResolution({ ...base, verification: { targetCase, otherCases, claim, credits, existingAllocations, asOf: `${today}T23:59:59Z` } });
}
