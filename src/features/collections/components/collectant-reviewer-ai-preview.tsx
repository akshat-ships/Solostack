"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { previewReviewerSample } from "../collectant-reviewer-ai-actions";
import { REVIEWER_AI_SAMPLES, reviewerSampleCandidates } from "../collectant-reviewer-ai";
import type { CollectantCase } from "../collectant-workflow";

type CandidateRows = ReturnType<typeof reviewerSampleCandidates>;

export function CollectantReviewerAiPreview({ current, enabled, attach }: { current: CollectantCase; enabled: boolean; attach: (rows: CandidateRows) => boolean }) {
  const [sampleId, setSampleId] = useState(REVIEWER_AI_SAMPLES[0]!.id);
  const [result, action, pending] = useActionState(previewReviewerSample, null);
  const [notice, setNotice] = useState("");
  const sample = REVIEWER_AI_SAMPLES.find((s) => s.id === sampleId)!;
  const candidates = result?.ok && result.sampleId === sampleId ? reviewerSampleCandidates(current, sampleId, result.extraction) : [];
  return <section className="space-y-3 rounded-lg border p-4" aria-label="Reviewer AI preview"><h5 className="font-semibold">AI conversation analysis</h5><p className="text-sm text-muted-foreground">Analyze one fixed fictional payer reply. The configured model receives only the sample conversation, never the selected case balance or workspace details. Returned quotes are unreviewed candidates.</p>
    {!enabled ? <p className="text-sm text-muted-foreground">AI preview is disabled pending deployment permission and model qualification. Manual evidence assessment remains available.</p> : <>
      <form action={action} className="space-y-3"><div className="space-y-2"><Label htmlFor="reviewer-ai-sample">Fictional conversation</Label><select name="sampleId" id="reviewer-ai-sample" value={sampleId} disabled={pending} onChange={(e) => { setSampleId(e.target.value); setNotice(""); }} className="h-11 w-full rounded-sm border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm">{REVIEWER_AI_SAMPLES.map((s) => <option key={s.id} value={s.id}>{s.id.replaceAll("-", " ")}</option>)}</select></div>
        <p className="rounded-lg border bg-background p-3 text-sm break-words">{sample.text}</p><label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="confirm" value="yes" required className="size-5 shrink-0 accent-primary" /> I permit sending this fictional excerpt to the configured model provider.</label><Button size="lg" type="submit" disabled={pending}>{pending ? "Analyzing sample…" : "Analyze sample"}</Button>
      </form>
      {!pending && result && !result.ok && <p role="alert" className="text-sm text-destructive-strong">{result.message}</p>}
      {!pending && result?.ok && result.sampleId === sampleId && <div className="space-y-3" aria-live="polite">{candidates.length ? <><ul className="space-y-2">{candidates.map((row) => <li className="rounded-lg border p-3 text-sm" key={row.evidence.id}><p className="font-medium">{row.evidence.fact.kind.replaceAll("_", " ")} · candidate</p><p className="mt-1 break-words">“{row.quote}”</p></li>)}</ul><Button size="lg" type="button" variant="outline" onClick={() => setNotice(attach(candidates) ? "Candidate references added to sample assessment. No case facts confirmed." : "No new candidates added.")}>Add candidates to assessment</Button></> : <p className="text-sm text-muted-foreground">No usable candidate returned ({result.extraction.status}). Review the sample manually.</p>}</div>}
      {notice && <p role="status" className="text-xs text-muted-foreground">{notice}</p>}
    </>}
  </section>;
}
