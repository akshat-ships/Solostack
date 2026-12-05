"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { enrollPilotInvoice, reviewPilotRecommendation, savePilotEvidence } from "../pilot-actions";
import { ACTION_LABELS, BLOCKER_LABELS, EVENT_LABELS } from "../pilot-copy";

const control = "h-11 w-full rounded-sm border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const outreach = ["request_status", "resolve_document", "identify_approver", "request_payment_plan", "clarify_dependency", "follow_up_commitment"] as const;

function Result({ result }: { result: { ok: boolean; message: string } | null }) {
  return result ? <p role="status" className={`text-sm ${result.ok ? "text-success-strong" : "text-destructive"}`}>{result.message}</p> : null;
}

export function PilotEnrolForm({ invoiceId }: { invoiceId: string }) {
  const [result, action, pending] = useActionState(enrollPilotInvoice, null);
  return <form action={action} className="space-y-4">
    <input type="hidden" name="invoiceId" value={invoiceId} />
    <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="confirm" value="yes" required className="size-5 accent-primary" /> I want to track this invoice in the supervised pilot.</label>
    <Button size="lg" disabled={pending}>{pending ? "Enrolling…" : "Enrol invoice"}</Button>
    <Result result={result} />
  </form>;
}

export function PilotEvidenceForm({ invoiceId, revision, paused }: { invoiceId: string; revision: number; paused: boolean }) {
  const [result, action, pending] = useActionState(savePilotEvidence, null);
  const [kind, setKind] = useState("blocker_confirmed");
  const kinds = ["blocker_confirmed", "promise_confirmed", "contact_verified", "contact_attempted", "dispute_opened", "dispute_resolved", paused ? "resumed" : "paused"];
  return <form action={action} className="space-y-4">
    <input type="hidden" name="invoiceId" value={invoiceId} /><input type="hidden" name="revision" value={revision} />
    <div className="space-y-2"><label htmlFor="pilot-kind" className="text-sm font-medium">What happened?</label><select id="pilot-kind" name="kind" className={control} value={kind} onChange={(e) => setKind(e.target.value)}>{kinds.map((k) => <option key={k} value={k}>{EVENT_LABELS[k]}</option>)}</select></div>
    {kind === "blocker_confirmed" && <div className="space-y-2"><label htmlFor="pilot-blocker" className="text-sm font-medium">Payment blocker</label><select id="pilot-blocker" name="blocker" className={control}>{Object.entries(BLOCKER_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>}
    {kind === "promise_confirmed" && <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><label htmlFor="pilot-amount" className="text-sm font-medium">Promised cash amount (invoice currency)</label><Input id="pilot-amount" name="amount" className="h-11" type="number" min="0.01" step="0.01" required /></div><div className="space-y-2"><label htmlFor="pilot-date" className="text-sm font-medium">Promised payment date</label><Input id="pilot-date" name="date" className="h-11" type="date" required /></div></div>}
    {kind === "contact_attempted" && <div className="space-y-2"><label htmlFor="pilot-action" className="text-sm font-medium">Action already performed manually</label><select id="pilot-action" name="action" className={control}>{outreach.map((key) => <option key={key} value={key}>{ACTION_LABELS[key]}</option>)}</select></div>}
    <div className="space-y-2"><label htmlFor="pilot-evidence" className="text-sm font-medium">Evidence or source reference</label><textarea id="pilot-evidence" name="evidenceRef" maxLength={500} required rows={3} className="w-full rounded-sm border border-input bg-background p-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" placeholder="Example: Client's email on 3 Dec confirming Friday payment" /><p className="text-xs text-muted-foreground">Record only factual, relevant details. Do not include bank credentials or unrelated private information.</p></div>
    <Button size="lg" disabled={pending}>{pending ? "Recording…" : "Record evidence"}</Button>
    <Result result={result} />
  </form>;
}

export function PilotReviewForm({ invoiceId, itemKey }: { invoiceId: string; itemKey: string }) {
  const [result, action, pending] = useActionState(reviewPilotRecommendation, null);
  return <form action={action} className="space-y-3"><input type="hidden" name="invoiceId" value={invoiceId} /><input type="hidden" name="key" value={itemKey} /><div className="flex flex-wrap gap-2"><Button size="lg" name="disposition" value="accepted_for_manual_review" disabled={pending}>Accept for manual review</Button><Button size="lg" variant="outline" name="disposition" value="declined" disabled={pending}>Decline</Button></div><Result result={result} /></form>;
}
