"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { BLOCKER_LABELS } from "../pilot-copy";
import { reviewedReply, type ReplyPreview } from "../collectant-reply";
import type { CollectantCase, WorkflowCommand } from "../collectant-workflow";
import { Field } from "./collectant-case-actions";

const labels = {
  refusal_reported: "Payment refusal", promise_candidate: "Possible payment commitment",
  payment_claim: "Unverified transfer claim", dispute_reported: "Dispute", contact_objection: "Contact objection",
};

export type ReplyAction = (text: string, confirmed: boolean) => Promise<ReplyPreview>;

export function ReplyReview({ state, today, previewAction, record }: {
  state: CollectantCase; today: string; previewAction: ReplyAction; record: (command: WorkflowCommand) => void;
}) {
  const [reply, setReply] = useState("");
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<ReplyPreview | null>(null);
  const [selection, select] = useState<number | null>(null);
  const [error, setError] = useState("");
  const candidate = result?.ok && selection !== null ? result.candidates[selection] : null;
  const emails = state.emails?.filter(e => e.status === "delivered") ?? [];
  function reset() {
    setConsent(false); setResult(null); select(null); setError("");
  }
  async function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !consent) return;
    reset(); setPending(true);
    try { setResult(await previewAction(reply, consent)); }
    catch { setError("Preview unavailable. You can still record a step below."); }
    finally { setPending(false); }
  }
  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!candidate) return;
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "");
    try {
      record(reviewedReply(state, today, candidate, { amount: value("amount"), date: value("date"), replyTo: value("replyTo") }));
    } catch (e) { setError(e instanceof Error ? e.message : "Review the suggested step."); }
  }
  return <details className="rounded-lg border px-4 text-sm">
    <summary className="cursor-pointer py-4 font-semibold">Review a payer reply with AI</summary>
    <div className="space-y-4 pb-4">
      <form onSubmit={preview} className="space-y-3">
        <Field label="Latest fictional reply" id="reply-text">
          <Textarea id="reply-text" rows={4} required maxLength={2000} value={reply} disabled={pending}
            onChange={e => { reset(); setReply(e.target.value); }} />
        </Field>
        <p className="text-muted-foreground">Remove names, contact details and financial identifiers. Previewing leaves the case unchanged.</p>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" required checked={consent} disabled={pending} onChange={e => setConsent(e.target.checked)} />
          I reviewed this fictional excerpt and agree to send it to Groq for analysis.
        </label>
        <Button type="submit" size="lg" variant="outline" disabled={!consent || !reply.trim() || pending}>
          {pending ? "Reviewing…" : "Preview suggestions"}
        </Button>
      </form>
      {result && !result.ok && <p role="status">{result.message}</p>}
      {result?.ok && <fieldset className="space-y-2">
        <legend className="font-medium">Check the quote and select one step to review.</legend>
        {result.candidates.map((c, index) => <label key={index} className="flex cursor-pointer items-start gap-3 rounded-lg border p-3">
          <input type="radio" className="mt-1" name="reply-choice" checked={selection === index} onChange={() => { select(index); setError(""); }} />
          <span className="min-w-0 break-words"><span className="font-medium">{c.kind === "blocker_reported" ? BLOCKER_LABELS[c.blocker] : labels[c.kind]}</span>
            <span className="block whitespace-pre-wrap text-muted-foreground">“{c.quote}”</span>
          </span>
        </label>)}
        {result.candidates.length > 1 && <p>Only the selected step will be saved. Review each remaining issue separately.</p>}
        <Button type="button" variant="outline" size="lg" onClick={reset}>Dismiss suggestions</Button>
      </fieldset>}
      {candidate && <form key={selection} onSubmit={confirm} className="space-y-3 border-t pt-3">
        {(candidate.kind === "refusal_reported" || candidate.kind === "promise_candidate") &&
          <Field id="reply-amount" label={`${candidate.kind === "refusal_reported" ? "Refused" : "Promised"} amount (${state.intake.currency})`}>
            <Input id="reply-amount" name="amount" inputMode="decimal" required className="h-11" />
          </Field>}
        {candidate.kind === "promise_candidate" && <Field id="reply-date" label="Confirmed payment date">
          <Input id="reply-date" type="date" min={today} required name="date" className="h-11" />
        </Field>}
        {emails.length > 0 && <Field id="reply-source" label="Link to delivered email (optional)">
          <select id="reply-source" name="replyTo" className="h-11 w-full rounded-sm border border-input bg-background px-3">
            <option value="">Separate update</option>
            {emails.map(e => <option value={e.revision} key={e.revision}>#{e.revision} · {e.on} · {e.route}</option>)}
          </select>
        </Field>}
        <p>{candidate.kind === "payment_claim" ? "This will open payment verification. The balance stays unchanged." :
          candidate.kind === "contact_objection" ? "This will block further contact. A separate review is required to resume." :
          candidate.kind === "refusal_reported" ? "This will pause outreach and open refusal review." : "Check the details against the original reply."}</p>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" required />I confirm this step and the quoted text for the case history.</label>
        <Button size="lg" type="submit">Record confirmed step</Button>
      </form>}
      {error && <p role="alert" className="text-destructive-strong">{error}</p>}
    </div>
  </details>;
}
