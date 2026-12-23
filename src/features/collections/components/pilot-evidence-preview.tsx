"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { previewPilotEvidence } from "../evidence-preview-actions";
import { BLOCKER_LABELS } from "../pilot-copy";
import type { ExtractedCandidate } from "../evidence-extraction";

function Candidate({ candidate }: { candidate: ExtractedCandidate }) {
  const label = candidate.kind === "blocker_reported" ? BLOCKER_LABELS[candidate.blocker] : candidate.kind === "promise_candidate" ? "Possible payment commitment" : candidate.kind === "payment_claim" ? "Unverified payment claim" : candidate.kind === "refusal_reported" ? "Reported payment refusal" : candidate.kind === "dispute_reported" ? "Reported dispute" : "Contact objection";
  const guidance = candidate.kind === "payment_claim" ? "Check the actual payment through the normal invoice workflow. Do not mark paid on this claim alone." : candidate.kind === "contact_objection" ? "Stop and review further contact manually." : candidate.kind === "promise_candidate" ? "Verify the amount, currency and exact date before recording any commitment." : "Check the source and record only what you can independently confirm.";
  return <li className="space-y-2 py-3"><p className="font-medium">{label}</p><blockquote className="border-l border-primary/30 pl-3 text-sm break-words whitespace-pre-wrap">{candidate.quote}</blockquote>{(candidate.kind === "promise_candidate" || candidate.kind === "payment_claim") && <p className="text-sm text-muted-foreground">Amount mentioned: {candidate.amountText ?? "Not stated"} · Date mentioned: {candidate.dateText ?? "Not stated"}</p>}<p className="text-sm text-muted-foreground">{guidance}</p></li>;
}

export function PilotEvidencePreview({ invoiceId, revision }: { invoiceId: string; revision: number }) {
  const [result, action, pending] = useActionState(previewPilotEvidence, null);
  return <Card><CardContent className="space-y-4 p-4 sm:p-6">
    <div className="space-y-2"><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-semibold">Interpret a client reply</h2><Badge variant="info">AI preview</Badge></div><p className="text-sm text-muted-foreground">Paste only the latest redacted payment-related reply. Previewing sends this excerpt to the configured Groq model. It does not save evidence, contact the client or record payment.</p></div>
    <form action={action} className="space-y-4"><input type="hidden" name="invoiceId" value={invoiceId} /><input type="hidden" name="revision" value={revision} /><div className="space-y-2"><label htmlFor="collection-preview-reply" className="text-sm font-medium">Redacted payer reply</label><textarea id="collection-preview-reply" name="reply" rows={4} maxLength={2000} required disabled={pending} className="w-full rounded-sm border border-input bg-background p-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" placeholder="Example: Finance is waiting for the purchase order before approving payment." /><p className="text-xs text-muted-foreground">Remove names, contact details, account numbers, invoice/payment references, links and unrelated private or confidential information. Automatic checks cannot identify every sensitive detail.</p></div><label className="flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" name="confirm" value="yes" required disabled={pending} className="mt-1 size-5 shrink-0 accent-primary" /><span>I have redacted the excerpt and have permission to send it to the configured model provider for this review.</span></label><Button size="lg" disabled={pending}>{pending ? "Interpreting…" : "Preview evidence"}</Button></form>
    {!pending && result && <div aria-live="polite" className="space-y-2 border-t border-border pt-4">{!result.ok ? <p role="status" className="text-sm text-destructive">{result.message}</p> : result.extraction.status === "candidates" ? <><div className="flex flex-wrap items-center gap-2"><h3 className="font-medium">Unverified candidates</h3><Badge variant="secondary">Revision {result.revision}</Badge></div><p className="text-sm text-muted-foreground">Nothing has been recorded. If a fact is confirmed, enter it separately in Record new evidence below.</p><ul className="divide-y">{result.extraction.candidates.map((candidate, index) => <Candidate key={`${candidate.kind}-${index}`} candidate={candidate} />)}</ul></> : <p role="status" className="text-sm text-muted-foreground">{result.extraction.status === "abstain" ? "No sufficiently clear candidate was found. Review the reply manually." : "No valid interpretation is available. Review and record evidence manually."}</p>}</div>}
  </CardContent></Card>;
}
