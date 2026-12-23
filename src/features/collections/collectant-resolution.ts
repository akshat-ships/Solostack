import { assessReviewer } from "./collectant-reviewer";
import { assessVerifier, type VerifierCase, type VerifierClaim, type VerifierCredit, type VerifierAllocation } from "./collectant-verifier";
import { collectionPath, nextCollectantTask, remainingCash, type CollectantCase, type NextTask } from "./collectant-workflow";
import { replayEvidenceJournal } from "./collectant-evidence-journal";

type VerificationInput = { targetCase: VerifierCase; otherCases: VerifierCase[]; claim: VerifierClaim | null; credits: VerifierCredit[]; existingAllocations: VerifierAllocation[]; asOf: string };

/** Read-only capability orchestration, for an internal trusted adapter. Never
 * changes the journal, authorizes execution, or creates a receipt. Keep the
 * established workflow policy intact (including replay of version 1). */
export function planCollectantResolution(input: { organizationId: string; state: CollectantCase; today: string; evidence: unknown; verification?: VerificationInput }) {
  const { state, organizationId, today } = input;
  const reviewer = assessReviewer({ organizationId, caseId: state.id, revision: state.revision, payer: state.intake.payer, path: collectionPath(state), dueDate: state.intake.dueDate, currency: state.intake.currency, remainingMinor: remainingCash(state), missingDocument: state.policy.blocker === "missing_document" }, input.evidence);
  let verifier: ReturnType<typeof assessVerifier> | null = null;
  if (input.verification) {
    const target = input.verification.targetCase;
    if (target.organizationId !== organizationId || target.caseId !== state.id || target.revision !== state.revision || target.currency !== state.intake.currency || target.remainingMinor !== remainingCash(state) || target.invoiceReference !== state.intake.reference) throw new Error("Verification snapshot is stale or out of scope");
    verifier = assessVerifier(input.verification);
  }
  let task: NextTask = nextCollectantTask(state, today);
  if (task.kind !== "closed") {
    if (reviewer.status === "hold") {
      const holds = reviewer.issues.filter((i) => i.severity === "hold");
      task = holds.every((i) => i.code === "payment_reported")
        ? { kind: "review", title: "Verify the reported payment", detail: "Compare the payer's unreviewed report with actual receipt evidence before considering contact. No payment has been recorded.", owner: "Verifier", reviewOn: today }
        : { kind: "review", title: "Resolve evidence restrictions", detail: "Review the flagged evidence and contradictions before considering contact.", owner: "Reviewer", reviewOn: today };
    }
    else if (verifier) task = { kind: "review", title: verifier.status === "match_proposed" ? "Review proposed payment allocation" : "Resolve payment evidence", detail: "Inspect the scoped bank evidence and allocation history. No cash receipt has been recorded by this assessment.", owner: "Verifier", reviewOn: today };
    else if (reviewer.status === "needs_review" && task.kind === "proposal") task = { kind: "review", title: "Review unresolved evidence", detail: "Confirm the specific documents, claims or agency dependency before considering the proposal.", owner: "Reviewer", reviewOn: today };
  }
  return { caseId: state.id, revision: state.revision, task, reviewer, verifier, executionAuthorized: false as const };
}

/** Future persisted assessment path. Both heads must be read from the same
 * authoritative snapshot; an assessment is advisory and becomes stale when
 * either head changes. The original lab path stays independent. */
export function planCollectantResolutionFromJournal(input: { organizationId: string; state: CollectantCase; today: string; evidenceEvents: readonly unknown[]; evidenceHead: number; verification?: VerificationInput }) {
  const journal = replayEvidenceJournal(input.evidenceEvents, input.organizationId, input.state.id, input.state.revision, input.evidenceHead);
  const result = planCollectantResolution({ ...input, evidence: journal.activeEvidence });
  return { ...result, evidenceRevision: journal.revision };
}
