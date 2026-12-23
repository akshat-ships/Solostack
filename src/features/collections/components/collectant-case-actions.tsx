"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BLOCKER_LABELS } from "../pilot-copy";
import type { Blocker } from "../case-policy";
import type { planActionChain } from "../collectant-action-chain";
import { parseMinor, remainingCash, verifierAssessment, type CollectantCase, type WorkflowCommand, type EvidenceKind, type ContactStatus } from "../collectant-workflow";

const selectClass = "h-11 w-full rounded-sm border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm";
type Operation = "refusal" | "resolve_refusal" | "refer" | "referral_update" | "decline_referral" | "end_referral" | "obligor" | "agreement" | "delivery" | "contact" | "blocker" | "claim" | "resolve_claim" | "upstream" | "receipt" | "promise" | "reconcile" | "dispute" | "resolve_dispute" | "pause" | "resume" | "approve" | "complete" | "close";
const operations: Record<Operation, string> = {
  refusal: "Record a payment refusal", resolve_refusal: "Confirm the payer withdrew the refusal",
  refer: "Record an authorised referral", referral_update: "Update referral and next review",
  decline_referral: "Record a declined referral", end_referral: "End referral after review",
  obligor: "Confirm contracting payer", agreement: "Review agreement evidence", delivery: "Review delivery evidence", contact: "Record contact authority", blocker: "Review payment blocker", claim: "Record a payment claim", resolve_claim: "Resolve claim (no additional cash)", upstream: "Record upstream funding claim", receipt: "Record attested cash receipt", promise: "Record payment commitment", reconcile: "Reconcile changed commitment balance", dispute: "Record dispute", resolve_dispute: "Resolve dispute", pause: "Pause case", resume: "Resume case", approve: "Approve proposed manual action", complete: "Record actual manual action", close: "Close without confirmed recovery",
};

export function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) { return <div className="min-w-0 space-y-2"><Label htmlFor={id}>{label}</Label>{children}</div>; }
export function BlockerSelect({ id, name, current }: { id: string; name: string; current?: Blocker }) { return <select id={id} name={name} defaultValue={current ?? "unknown"} className={selectClass}>{Object.entries(BLOCKER_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>; }

export function CaseActions({ current, today, chain, record, supervised = false }: { supervised?: boolean; current: CollectantCase; today: string; chain: ReturnType<typeof planActionChain>; record: (c: WorkflowCommand) => void }) {
  const currentApproval = chain.approved;
  const taskKind = chain.task.kind;
  const stepSelect = useRef<HTMLSelectElement>(null);
  const [op, setOp] = useState<Operation | "">(!supervised && currentApproval ? "complete" : !supervised && taskKind === "proposal" ? "approve" : chain.suggested ?? "");
  const [error, setError] = useState("");
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError("");
    const data = new FormData(e.currentTarget); const base = { expectedRevision: current.revision, reference: String(data.get("reference")) };
    try {
      let command: WorkflowCommand;
      switch (op) {
        case "": throw new Error("Choose the step you reviewed.");
        case "obligor": case "agreement": case "delivery": command = { ...base, type: "evidence", kind: op as EvidenceKind }; break;
        case "contact": command = { ...base, type: "contact", status: String(data.get("contact")) as ContactStatus }; break;
        case "blocker": command = { ...base, type: "blocker", blocker: String(data.get("blocker")) as Blocker }; break;
        case "claim": case "resolve_claim": command = { ...base, type: "claim", status: op === "claim" ? "reported" : "resolved_no_payment" }; break;
        case "upstream": command = { ...base, type: "upstream_claim" }; break;
        case "receipt": command = { ...base, type: "receipt", amountMinor: parseMinor(String(data.get("amount"))), currency: current.intake.currency }; break;
        case "promise": command = { ...base, type: "promise", amountMinor: parseMinor(String(data.get("amount"))), date: String(data.get("date")) }; break;
        case "reconcile": command = { ...base, type: "reconcile_commitment" }; break;
        case "dispute": case "resolve_dispute": command = { ...base, type: "dispute", open: op === "dispute" }; break;
        case "pause": case "resume": command = { ...base, type: "pause", paused: op === "pause" }; break;
        case "approve": case "complete": command = { ...base, type: op }; break;
        case "refusal": command = { ...base, type: op, amountMinor: parseMinor(String(data.get("amount"))) }; break;
        case "refer": command = { ...base, type: op, owner: String(data.get("owner")), reviewOn: String(data.get("reviewOn")) }; break;
        case "referral_update": command = { ...base, type: op, status: String(data.get("status")) as "pending" | "accepted", reviewOn: String(data.get("reviewOn")) }; break;
        case "resolve_refusal": case "decline_referral": case "end_referral": command = { ...base, type: op }; break;
        case "close": command = { ...base, type: "close", reason: String(data.get("reason")) as "withdrawn" | "unresolved" }; break;
      }
      if (data.get("replyTo")) command.replyTo = Number(data.get("replyTo"));
      record(command);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not record the action."); }
  }
  const allowed = Object.keys(operations).filter((key) => {
    if (supervised && (key === "approve" || key === "complete")) return false;
    if (key === "resolve_refusal") return !!current.refusal;
    if (key === "refer") return !current.referral || current.referral.status === "declined";
    if (key === "referral_update") return !!current.referral && current.referral.status !== "declined";
    if (key === "decline_referral") return current.referral?.status === "pending";
    if (key === "end_referral") return !!current.referral;
    if (key === "promise") return !current.refusal && !current.referral && !current.pendingClaim && !current.policy.paused && !current.policy.disputed && current.contact !== "objected";
    if (key === "receipt") return remainingCash(current) > 0;
    if (key === "approve") return taskKind === "proposal" && !currentApproval;
    if (key === "complete") return taskKind === "proposal" && currentApproval;
    if (key === "resolve_claim") return !!current.pendingClaim;
    if (key === "resolve_dispute") return current.policy.disputed;
    if (key === "resume") return current.policy.paused && current.contact !== "objected";
    if (key === "pause") return !current.policy.paused;
    if (key === "reconcile") return !!current.policy.promise && current.policy.promise.cashReceivedAtConfirmation !== verifierAssessment(current).attestedMinor;
    return true;
  }) as Operation[];
  return <>
    <section aria-labelledby="chain-title" className="space-y-3 border-t pt-4">
      <h3 id="chain-title" className="font-semibold">What happens next</h3>
      <p className="text-sm text-muted-foreground">Choose an outcome to prepare a step. Only recording it changes this case.</p>
      <ul className="divide-y">
        {chain.branches.map(({ when, owner, next, step }) => (
          <li key={when} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0 flex-1 basis-64 break-words text-sm">
              <p className="font-medium">{when} <span className="text-xs text-muted-foreground">· {owner}</span></p>
              <p className="mt-1 text-muted-foreground">{next}</p>
            </div>
            {step && allowed.includes(step) && <Button type="button" variant="outline" size="lg"
              aria-label={`Prepare step for ${when}`} onClick={() => {
                setOp(step); setError(""); stepSelect.current?.focus();
              }}>Prepare step</Button>}
          </li>
        ))}
      </ul>
    </section>
    <form onSubmit={submit} className="space-y-4 border-t pt-4"><h3 className="font-semibold">Record a reviewed step</h3><Field label="Step" id="case-op"><select ref={stepSelect} required id="case-op" value={op} onChange={(e) => { setOp(e.target.value as Operation); setError(""); }} className={selectClass}><option value="" disabled>Choose a reviewed step</option>{allowed.map((v) => <option key={v} value={v}>{operations[v]}</option>)}</select></Field>
    {op === "contact" && <Field label="Contact status" id="case-contact"><select id="case-contact" name="contact" className={selectClass} defaultValue={current.contact}><option value="unknown">Unknown / not authorized</option><option value="authorized">Relevant contact and authority confirmed (attested)</option><option value="objected">Contact blocked or objected</option></select></Field>}
    {op === "blocker" && <Field label="Blocker" id="case-blocker"><BlockerSelect id="case-blocker" name="blocker" current={current.policy.blocker} /></Field>}
    {op === "refer" && <Field label="Review owner" id="case-owner"><Input id="case-owner" name="owner" maxLength={160} required className="h-11" /></Field>}
    {op === "referral_update" && <Field label="Professional response" id="case-status"><select id="case-status" name="status" className={selectClass}>{current.referral?.status === "pending" && <option value="pending">Pending</option>}<option value="accepted">Accepted</option></select></Field>}
    {(op === "refer" || op === "referral_update") && <Field label="Next review date" id="case-review"><Input id="case-review" name="reviewOn" type="date" min={today} required className="h-11" /></Field>}
    {(op === "receipt" || op === "promise" || op === "refusal") && <Field label={`Amount (${current.intake.currency})`} id="case-amount"><Input id="case-amount" name="amount" className="h-11" inputMode="decimal" required /></Field>}
    {op === "promise" && <Field label="Agreed date" id="case-date"><Input id="case-date" name="date" type="date" min={today} defaultValue={today} required className="h-11" /></Field>}
    {op === "close" && <Field label="Closure reason" id="case-reason"><select id="case-reason" name="reason" className={selectClass}><option value="unresolved">Unresolved</option><option value="withdrawn">Withdrawn</option></select></Field>}
    {current.emails?.some(e => e.status === "delivered") && ["contact","blocker","claim","upstream","promise","refusal","dispute","resolve_dispute","resolve_refusal"].includes(op) &&
      <Field label="Reply to email (optional)" id="reply-to">
        <select key={op} className={selectClass} id="reply-to" name="replyTo" defaultValue="">
          <option value="">Separate case update</option>
          {current.emails.filter(e => e.status === "delivered").map(e =>
            <option key={e.revision} value={e.revision}>#{e.revision} · {e.on} · {e.route}</option>)}
        </select>
      </Field>}
    {op && <Field label={op === "refusal" ? "Fictional payer statement and source" : op === "receipt" ? "Fictional receipt reference" : op === "complete" ? "Fictional completed action reference" : "Fictional evidence / review reference"} id="case-reference"><Input key={op} id="case-reference" name="reference" required maxLength={500} className="h-11" placeholder="Sample evidence reference" /></Field>}
    {error && <p role="alert" className="text-sm text-destructive-strong">{error}</p>}<Button type="submit" size="lg" disabled={!op}>Record step</Button><p className="text-xs text-muted-foreground">No actual communication, payment verification, or ledger mutation occurs.</p>
  </form></>;
}
