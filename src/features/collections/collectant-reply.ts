import type { CaseTarget } from "./collectant-dashboard";
import type { CollectantScope } from "./collectant-journal";
import { previewRedactedReply, validatePreviewReply } from "./evidence-preview-policy";
import type { EvidenceExtractor, ExtractedCandidate } from "./evidence-extraction";
import { nextCollectantTask, parseMinor, transitionCollectant, type CollectantCase, type WorkflowCommand } from "./collectant-workflow";

export type ReplyPreview = { ok: false; message: string } | { ok: true; candidates: ExtractedCandidate[] };
type Access = { scope: CollectantScope; state: CollectantCase; day: string };

export async function interpretReply(target: CaseTarget, reply: unknown, consent: unknown,
  access: () => Promise<Access | null>, limit: () => Promise<boolean>, extract: EvidenceExtractor): Promise<ReplyPreview> {
  const input = validatePreviewReply(reply, consent === true);
  if (!input.ok) return { ok: false, message: input.reason === "sensitive_text"
    ? "Remove personal details, links, credentials and payment references."
    : "Enter a fictional reply of up to 2,000 characters and confirm permission." };
  async function current() {
    const a = await access();
    return a && a.scope.organizationId === target.organizationId && a.scope.actorId === target.actorId &&
      ["owner", "admin", "member"].includes(a.scope.role) && a.day === target.day && a.state.id === target.caseId &&
      a.state.revision === target.revision && nextCollectantTask(a.state, a.day).kind !== "closed";
  }
  const changed = { ok: false, message: "Case or access changed. Reload before reviewing this reply." } as const;
  if (!await current()) return changed;
  if (!await limit()) return { ok: false, message: "AI preview is limited. Try later or record the reply manually." };
  // Rate limiting may involve a remote round trip. Recheck the actor and
  // snapshot before the excerpt leaves the workspace, as well as on return.
  if (!await current()) return changed;
  const result = await previewRedactedReply(input.text, true, extract);
  if (!await current()) return changed;
  const output = result.ok && result.extraction;
  if (!output || output.status !== "candidates") return { ok: false, message: output && output.status === "abstain"
    ? "No clear suggestion. Check the wording and record any confirmed facts manually."
    : "No reliable preview is available. Review the reply manually." };
  return { ok: true, candidates: output.candidates };
}

// Only a reviewer can supply an amount, calendar date or email link.
export function reviewedReply(state: CollectantCase, today: string, candidate: ExtractedCandidate,
  fields: { amount: string; date: string; replyTo: string }): WorkflowCommand {
  const base = { expectedRevision: state.revision, reference: candidate.quote,
    ...(fields.replyTo ? { replyTo: Number(fields.replyTo) } : {}) };
  let command: WorkflowCommand;
  switch (candidate.kind) {
    case "refusal_reported": command = { ...base, type: "refusal", amountMinor: parseMinor(fields.amount) }; break;
    case "payment_claim": command = { ...base, type: "claim", status: "reported" }; break;
    case "promise_candidate": command = { ...base, type: "promise", amountMinor: parseMinor(fields.amount), date: fields.date }; break;
    case "contact_objection": command = { ...base, type: "contact", status: "objected" }; break;
    case "dispute_reported": command = { ...base, type: "dispute", open: true }; break;
    case "blocker_reported": command = { ...base, type: "blocker", blocker: candidate.blocker }; break;
  }
  transitionCollectant(state, command, today);
  return command;
}
