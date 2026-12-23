"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/lib/format";
import { assessSpecialistDemo, reviewedSampleEvidence, sampleEvidence, type BankScenario, type DemoBankInput } from "../collectant-specialist-demo";
import type { ReviewerEvidence } from "../collectant-reviewer";
import { COLLECTANT_CURRENCIES, parseMinor, remainingCash, type CollectantCase, type CollectantCurrency } from "../collectant-workflow";
import { RecoveryPreview } from "./collectant-recovery-preview";
import { CollectantReviewerAiPreview } from "./collectant-reviewer-ai-preview";

const selectClass = "h-11 w-full rounded-sm border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm";
const manualFactLabels = { obligor: "Contracted payer", agreement: "Agreement reference", delivery: "Delivery status", due_date: "Due date", collectible_cash: "Collectible cash", document_requirement: "Document requirement", agency_dependency: "Agency dependency", dispute: "Dispute reported", contact_objection: "Contact objection" } as const;
const factLabels = { ...manualFactLabels, reported_blocker: "Reported blocker", reported_promise: "Reported promise", reported_refusal: "Reported refusal", reported_payment: "Reported payment" } as const;
const bankLabels: Record<BankScenario, string> = { off: "No bank assessment", matching: "Posted bank credit", claim_only: "Payer claim only", duplicate: "Duplicate / reversal rows", allocated: "Already allocated", wrong_payer: "Different payer", historical: "Historical credit", ambiguous: "Competing case", reversed: "Reversed credit" };
const reasonLabels: Record<string, string> = { no_posted_bank_credit: "No eligible posted bank credit", claim_currency_mismatch: "Claim currency differs", ambiguous_credit: "Multiple candidate credits", ambiguous_case: "Multiple matching cases", already_allocated: "Transfer already allocated", duplicate_transfer: "Duplicate transfer or reversal", historical_credit: "Credit outside collection period", currency_mismatch: "Currency mismatch", amount_mismatch: "Claim amount differs", insufficient_identity: "Insufficient payer or invoice identity", overpayment: "Credit exceeds outstanding balance", conflicting_identity: "Payer or invoice conflicts" };
const initialBank = (c: CollectantCase): DemoBankInput => ({ scenario: "off", amountMinor: Math.max(1, remainingCash(c)), claimMinor: null, currency: c.intake.currency });
const money = (minor: number, currency: string) => formatMoney(minor / 100, currency);
function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) { return <div className="min-w-0 space-y-2"><Label htmlFor={id}>{label}</Label>{children}</div>; }

/** Intentionally separate from journal action controls. Nothing entered here
 * establishes a case fact, authorizes contact, or records actual money. */
export function CollectantSpecialistPreview({ current, today, reviewerAiEnabled = false }: { current: CollectantCase; today: string; reviewerAiEnabled?: boolean }) {
  const [evidence, setEvidence] = useState<ReviewerEvidence[]>([]);
  const [kind, setKind] = useState<keyof typeof manualFactLabels>("obligor");
  const [aiQuotes, setAiQuotes] = useState<Record<string, string>>({});
  const [bank, setBank] = useState<DemoBankInput>(() => initialBank(current));
  const [bankScenario, setBankScenario] = useState<BankScenario>("off");
  const [evidenceError, setEvidenceError] = useState("");
  const [bankError, setBankError] = useState("");
  const plan = assessSpecialistDemo(current, today, evidence, bank);

  function addEvidence(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setEvidenceError("");
    const data = new FormData(e.currentTarget);
    const value = String(data.get("value") ?? "");
    try {
      if (evidence.length >= 200) throw new Error("This sample evidence list is full.");
      let fact: ReviewerEvidence["fact"];
      switch (kind) {
        case "obligor": fact = { kind, payer: value }; break;
        case "agreement": fact = { kind, reference: value }; break;
        case "delivery": fact = { kind, status: value as "delivered" | "accepted" | "contested" | "unknown" }; break;
        case "due_date": fact = { kind, date: value }; break;
        case "collectible_cash": fact = { kind, amountMinor: value.trim() === "0" ? 0 : parseMinor(value), currency: String(data.get("currency")) as CollectantCurrency }; break;
        case "document_requirement": fact = { kind, reference: value, status: String(data.get("status")) as "requested" | "provided" | "acknowledged" }; break;
        case "agency_dependency": fact = { kind, status: value as "reported_pending" | "reported_released" | "unknown" }; break;
        case "dispute": case "contact_objection": fact = { kind }; break;
      }
      const row = sampleEvidence(current, crypto.randomUUID(), String(data.get("source")), String(data.get("sourceKind")) as ReviewerEvidence["sourceKind"], String(data.get("reviewState")) as ReviewerEvidence["reviewState"], fact, Number(data.get("revision")));
      const next = [...evidence, row]; assessSpecialistDemo(current, today, next, bank); setEvidence(next);
    } catch (err) { setEvidenceError(err instanceof Error && err.name !== "ZodError" ? err.message : "Check the evidence fields and case revision."); }
  }

  function runBank(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBankError("");
    const data = new FormData(e.currentTarget);
    try {
      const claim = String(data.get("claim") ?? "").trim();
      const next: DemoBankInput = bankScenario === "off" ? initialBank(current) : { scenario: bankScenario, amountMinor: parseMinor(String(data.get("amount"))), claimMinor: claim ? parseMinor(claim) : null, currency: String(data.get("currency")) as CollectantCurrency };
      assessSpecialistDemo(current, today, evidence, next); setBank(next);
    } catch (err) { setBankError(err instanceof Error && err.name !== "ZodError" ? err.message : "Check the sample amount, currency and case balance."); }
  }

  return <section className="space-y-6 border-t pt-4" aria-label="Specialist assessment preview">
    <div><h3 className="text-lg font-semibold">Specialist assessment lab</h3><p className="mt-1 text-sm text-muted-foreground">Fictional evidence and bank scenarios only. This lab does not change the case journal, approval, balance or actual contact policy. Leaving resets its inputs.</p></div>
    <div className="rounded-lg border border-primary/30 bg-accent p-4" aria-live="polite"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Combined recommendation · {plan.task.owner}</p><h4 className="mt-1 text-lg font-semibold">{plan.task.title}</h4><p className="mt-2 text-sm">{plan.task.detail}</p><p className="mt-3 text-xs text-muted-foreground">Case revision {plan.revision} · Advisory only · No action authorized</p></div>
    <RecoveryPreview current={current} today={today} reviewer={plan.reviewer} hasBankReview={!!plan.verifier} />
    <section className="space-y-4" aria-labelledby="reviewer-lab-title"><div className="flex flex-wrap items-center justify-between gap-2"><h4 id="reviewer-lab-title" className="text-base font-semibold">Reviewer · Evidence assessment</h4><Badge variant={plan.reviewer.status === "hold" ? "warning" : "outline"}>{plan.reviewer.status === "hold" ? "Hold for review" : plan.reviewer.status === "needs_review" ? "Needs review" : "References reviewed"}</Badge></div>
      <div className="flex flex-wrap gap-2"><Button variant="outline" size="lg" type="button" onClick={() => { setEvidence(reviewedSampleEvidence(current)); setAiQuotes({}); setEvidenceError(""); }}>Load reviewed sample references</Button><Button variant="outline" size="lg" type="button" onClick={() => { setEvidence([]); setAiQuotes({}); setEvidenceError(""); }}>Clear sample evidence</Button></div>
      <CollectantReviewerAiPreview current={current} enabled={reviewerAiEnabled} attach={(rows) => { const ids = new Set(evidence.map((r) => r.id)); const fresh = rows.filter((r) => !ids.has(r.evidence.id)); if (!fresh.length) return false; if (evidence.length + fresh.length > 200) { setEvidenceError("This sample evidence list is full."); return false; } const next = [...evidence, ...fresh.map((r) => r.evidence)]; assessSpecialistDemo(current, today, next, bank); setEvidence(next); setAiQuotes({ ...aiQuotes, ...Object.fromEntries(fresh.map((r) => [r.evidence.id, r.quote])) }); return true; }} />
      {plan.reviewer.issues.length ? <ul className="space-y-2">{plan.reviewer.issues.map((issue) => <li key={issue.code} className="rounded-lg border p-3 text-sm"><Badge variant={issue.severity === "hold" ? "warning" : "outline"}>{issue.severity === "hold" ? "Hold" : "Review"}</Badge><p className="mt-2">{issue.detail}</p>{issue.evidenceIds.length > 0 && <p className="mt-1 break-words text-xs text-muted-foreground">Sources: {issue.evidenceIds.map((id) => evidence.find((r) => r.id === id)?.sourceReference ?? id).join(", ")}</p>}</li>)}</ul> : <p className="text-sm text-muted-foreground">No outstanding flags in these supplied references. Independent verification is not available.</p>}
      {plan.reviewer.upstreamClaimEvidenceIds.length > 0 && <p className="text-sm text-muted-foreground">Upstream funding is still a report, not creditor cash.</p>}
      {evidence.length > 0 && <ul className="divide-y rounded-lg border">{evidence.map((row) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 p-3"><div className="min-w-0"><p className="text-sm font-medium">{factLabels[row.fact.kind]}</p><p className="break-words text-xs text-muted-foreground">{row.sourceReference} · {row.reviewState === "candidate" ? "Unreviewed candidate" : "Operator reviewed"} · revision {row.recordedAtRevision}</p><p className="break-words text-xs">{Object.entries(row.fact).filter(([k]) => k !== "kind").map(([k, v]) => `${k.replaceAll("_", " ")}: ${String(v)}`).join(" · ")}</p>{aiQuotes[row.id] && <p className="mt-1 break-words text-sm">“{aiQuotes[row.id]}”</p>}</div><Button type="button" variant="outline" size="lg" onClick={() => setEvidence(evidence.filter((item) => item.id !== row.id))}>Remove sample</Button></li>)}</ul>}
      <form onSubmit={addEvidence} className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2"><h5 className="font-medium sm:col-span-2">Add a fictional evidence record</h5>
        <Field id="specialist-kind" label="Evidence fact"><select id="specialist-kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={selectClass}>{Object.entries(manualFactLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
        <Field id="specialist-source" label="Sample source reference"><Input id="specialist-source" name="source" required maxLength={160} placeholder="DEMO-REPLY-1" className="h-11" /></Field>
        <Field id="specialist-source-kind" label="Source type"><select id="specialist-source-kind" name="sourceKind" className={selectClass} defaultValue="operator_review">{[ ["operator_review", "Operator review"], ["agreement", "Agreement"], ["invoice", "Invoice"], ["delivery_record", "Delivery record"], ["payer_reply", "Payer reply"] ].map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></Field>
        <Field id="specialist-review" label="Review status"><select id="specialist-review" name="reviewState" className={selectClass}><option value="candidate">Unreviewed candidate</option><option value="operator_reviewed">Reviewed by sample operator</option></select></Field>
        <Field id="specialist-revision" label="Recorded case revision"><Input id="specialist-revision" name="revision" type="number" min={1} max={current.revision} defaultValue={current.revision} required className="h-11" /></Field>
        {kind === "delivery" || kind === "agency_dependency" ? <Field id="specialist-value" label="Reported status"><select key={kind} id="specialist-value" name="value" className={selectClass}>{(kind === "delivery" ? ["delivered", "accepted", "contested", "unknown"] : ["reported_pending", "reported_released", "unknown"]).map((v) => <option key={v} value={v}>{v.replaceAll("_", " ")}</option>)}</select></Field> : kind !== "dispute" && kind !== "contact_objection" ? <Field id="specialist-value" label={factLabels[kind]}><Input key={kind} id="specialist-value" name="value" type={kind === "due_date" ? "date" : "text"} inputMode={kind === "collectible_cash" ? "decimal" : undefined} maxLength={160} required className="h-11" /></Field> : null}
        {kind === "document_requirement" && <Field id="specialist-doc-status" label="Document status"><select id="specialist-doc-status" name="status" className={selectClass}><option value="requested">Requested</option><option value="provided">Provided</option><option value="acknowledged">Acknowledged</option></select></Field>}
        {kind === "collectible_cash" && <Field id="specialist-currency" label="Currency"><select id="specialist-currency" name="currency" className={selectClass} defaultValue={current.intake.currency}>{COLLECTANT_CURRENCIES.map((v) => <option key={v}>{v}</option>)}</select></Field>}
        {evidenceError && <p role="alert" className="text-sm text-destructive-strong sm:col-span-2">{evidenceError}</p>}<div className="sm:col-span-2"><Button type="submit" size="lg">Add sample evidence</Button></div>
      </form>
    </section>
    <section className="space-y-4 border-t pt-4" aria-labelledby="verifier-lab-title"><h4 id="verifier-lab-title" className="text-base font-semibold">Verifier · Payment assessment</h4><p className="text-sm text-muted-foreground">Choose a fictional bank scenario. The adapter supplies synthetic account, payer, reference and posting metadata; it does not connect to a bank.</p>
      {remainingCash(current) > 0 ? <form onSubmit={runBank} className="grid gap-4 sm:grid-cols-2"><Field id="specialist-bank" label="Bank scenario"><select id="specialist-bank" value={bankScenario} onChange={(e) => setBankScenario(e.target.value as BankScenario)} className={selectClass}>{Object.entries(bankLabels).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></Field>
        {bankScenario !== "off" && <><Field id="specialist-bank-amount" label="Sample credit amount"><Input id="specialist-bank-amount" name="amount" inputMode="decimal" defaultValue={(remainingCash(current) / 100).toFixed(2)} required className="h-11" /></Field><Field id="specialist-bank-currency" label="Credit currency"><select id="specialist-bank-currency" name="currency" defaultValue={current.intake.currency} className={selectClass}>{COLLECTANT_CURRENCIES.map((v) => <option key={v}>{v}</option>)}</select></Field><Field id="specialist-claim-amount" label="Optional claimed amount"><Input id="specialist-claim-amount" name="claim" inputMode="decimal" className="h-11" placeholder="Leave blank for no claim" /></Field></>}
        {bankError && <p role="alert" className="text-sm text-destructive-strong sm:col-span-2">{bankError}</p>}<div className="sm:col-span-2"><Button type="submit" size="lg">Assess sample credit</Button></div></form> : <p className="text-sm text-muted-foreground">No remaining balance to assess.</p>}
      {plan.verifier && <div className="space-y-2 rounded-lg border p-4" aria-live="polite"><Badge variant={plan.verifier.status === "match_proposed" ? "info" : "warning"}>{plan.verifier.status === "match_proposed" ? "Match proposed" : "Manual review"}</Badge><p className="text-xs text-muted-foreground">Assessed scenario: {bankLabels[bank.scenario]}</p>{plan.verifier.status === "match_proposed" ? <><p className="font-mono text-xl tabular-nums">{money(plan.verifier.amountMinor, plan.verifier.currency)}</p><p className="text-sm">{plan.verifier.allocationKind === "partial" ? "Partial" : "Full"} allocation proposal · Remaining if accepted: {money(plan.verifier.remainingAfterMinor, plan.verifier.currency)}</p></> : <p className="text-sm">{reasonLabels[plan.verifier.reason]}</p>}<p className="text-xs text-muted-foreground">Actual sample balance unchanged: {money(remainingCash(current), current.intake.currency)}. No receipt or allocation recorded.</p></div>}
    </section>
  </section>;
}
