"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, ClipboardCheck, ShieldCheck, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { CaseActions, Field, BlockerSelect } from "./collectant-case-actions";
import { formatMoney } from "@/lib/format";
import { COLLECTANT_CURRENCIES, collectionPath, enrollCollectant, hasCurrentApproval, nextCollectantTask, parseMinor, remainingCash, reviewerAssessment, verifierAssessment, type CollectantCurrency, type WorkflowCommand } from "../collectant-workflow";
import { appendCollectantRequest, replayCollectantJournal } from "../collectant-journal";
import { reviewQueue, sampleScope } from "../collectant-preview-store";
import { useCollectantPreview } from "./use-collectant-preview";
import { planActionChain } from "../collectant-action-chain";
import type { Blocker } from "../case-policy";
import { CollectantSpecialistPreview } from "./collectant-specialist-preview";

const selectClass = "h-11 w-full rounded-sm border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm";
const money = (minor: number, currency: string) => formatMoney(minor / 100, currency);
const pathLabel = { collect: "Collect", recover: "Recover", coordinate: "Coordinate" } as const;
const kindLabel = { review: "Needs attention", proposal: "Action proposed", wait: "Waiting", closed: "Closed" } as const;
export function CollectantPreview({ today: initialDay, previewScope, reviewerAiEnabled = false }: { today: string; previewScope: string; reviewerAiEnabled?: boolean }) {
  const { journals, today, status, update, save, forget } = useCollectantPreview(initialDay, previewScope);
  const [confirmForget, setConfirmForget] = useState(false);
  const cases = Object.entries(journals).map(([id, events]) => replayCollectantJournal(events, sampleScope.organizationId, id).state);
  const [selected, setSelected] = useState("demo-1");
  const [tab, setTab] = useState<"cases" | "attention" | "outcomes">("cases");
  const [adding, setAdding] = useState(false);
  const [showSpecialists, setShowSpecialists] = useState(false);
  const [notice, setNotice] = useState("");
  const queue = reviewQueue(cases, today);
  const attention = queue.filter(row => row.ready);
  const scheduled = queue.filter(row => !row.ready);
  const current = cases.find((c) => c.id === selected) ?? cases[0]!;
  const chain = planActionChain(current, today);
  const task = chain.task;
  const dueById = new Map(attention.map(row => [row.id, row.due]));
  const byId = new Map(cases.map(c => [c.id, c]));
  const listed = tab === "attention" ? attention.map(row => byId.get(row.id)!) : cases;
  if (status === "loading") return <p role="status">Checking for saved sample cases…</p>;
  const totals = COLLECTANT_CURRENCIES.flatMap((currency) => {
    const group = cases.filter((c) => c.intake.currency === currency);
    return group.length ? [{ currency, remaining: group.reduce((n, c) => n + remainingCash(c), 0), received: group.reduce((n, c) => n + verifierAssessment(c).attestedMinor, 0) }] : [];
  });

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setNotice("");
    const data = new FormData(event.currentTarget);
    try {
      const item = enrollCollectant(cases, crypto.randomUUID(), { payer: String(data.get("payer")), reference: String(data.get("reference")), currency: String(data.get("currency")) as CollectantCurrency, dueDate: String(data.get("due")), cashDueMinor: parseMinor(String(data.get("amount"))), blocker: String(data.get("blocker")) as Blocker }, today);
      const result = appendCollectantRequest([], { kind: "enroll", caseId: item.id, requestId: crypto.randomUUID(), intake: item.intake }, sampleScope, today);
      const refused = String(data.get("refused") ?? "").trim();
      const statement = String(data.get("statement") ?? "").trim();
      if (!!refused !== !!statement) throw new Error("For a refusal, enter both the amount and the payer’s statement with its source.");
      const history = refused ? appendCollectantRequest(result.events, {
        kind: "command", caseId: item.id, requestId: crypto.randomUUID(),
        command: { type: "refusal", expectedRevision: result.state.revision, amountMinor: parseMinor(refused), reference: statement },
      }, sampleScope, today) : result;
      update({ today, journals: { ...journals, [item.id]: history.events } }); setSelected(item.id); setTab("cases"); setAdding(false); setNotice("Sample case created in this session.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not create this sample case."); }
  }

  function record(command: WorkflowCommand) {
    const result = appendCollectantRequest(journals[current.id]!, { kind: "command", caseId: current.id, requestId: crypto.randomUUID(), command }, sampleScope, today);
    const item = result.state;
    update({ today, journals: { ...journals, [item.id]: result.events } });
    setNotice(item.audit[item.audit.length - 1]!.label);
  }

  return <div className="space-y-6">
    <div className="rounded-lg border border-border bg-card p-4 text-sm"><div className="flex flex-wrap items-center gap-2"><Badge variant="info">Interactive prototype</Badge><span className="font-medium">Synthetic data only · no client messages sent</span></div><p className="mt-2 text-muted-foreground">Try an end-to-end collection workflow with fictional details. Saving keeps fictional case histories in this browser for your account and workspace. Specialist scenarios reset on exit. Optional AI analysis sends only a predefined fictional excerpt after explicit consent. Do not enter actual client, bank or personal information. Simulation date: {today}.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <span role="status">{{
          session: "Session only. Refreshing clears these samples.",
          saving: "Saving changes…",
          saved: "Automatic saving is on for this browser.",
          failed: "Changes are unsaved. Storage may be full or another tab changed the saved copy. Reload to open the saved version.",
          unavailable: "Could not restore browser data. This session uses temporary examples only.",
        }[status]}</span>
        {status === "session" && <Button type="button" variant="outline" size="lg" onClick={save}>Save samples in this browser</Button>}
        {status === "saved" && !confirmForget && <Button type="button" variant="outline" size="lg" onClick={() => setConfirmForget(true)}>Stop saving</Button>}
        {status === "saved" && confirmForget && <>
          <span>Remove the saved copy and keep this tab’s cases until refresh?</span>
          <Button type="button" variant="outline" size="lg" onClick={() => { setConfirmForget(false); forget(); }}>Remove saved copy</Button>
          <Button type="button" variant="outline" size="lg" onClick={() => setConfirmForget(false)}>Cancel</Button>
        </>}
      </div>
    </div>
    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); const value = String(new FormData(e.currentTarget).get("reviewDay")); if (value >= today && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value) { update({ today: value, journals }); setNotice("Simulation review date updated. Previous action approvals must be reviewed again."); } }}><Field label="Simulation review date" id="simulation-date"><Input key={today} id="simulation-date" type="date" name="reviewDay" min={today} defaultValue={today} required className="h-11" /></Field><Button type="submit" size="lg" variant="outline">Advance review date</Button><p className="max-w-sm text-xs text-muted-foreground">Move forward to test a promised payment date or response cooldown. Does not change the real system date.</p></form>
    <div className="flex flex-wrap items-center justify-between gap-3"><div role="group" aria-label="Collectant views" className="flex flex-wrap gap-2">
      {([ ["cases", "Cases"], ["attention", `Needs attention (${attention.length})`], ["outcomes", "Outcomes"] ] as const).map(([id, title]) => <Button key={id} size="lg" variant={tab === id ? "default" : "outline"} aria-pressed={tab === id} onClick={() => { setTab(id); setAdding(false); setNotice(""); }}>{title}</Button>)}
    </div><Button size="lg" variant="outline" onClick={() => { setAdding(!adding); setNotice(""); }}>{adding ? "Cancel intake" : "Bring a sample invoice"}</Button></div>
    {scheduled.length > 0 && <details className="rounded-lg border bg-card px-4 text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium focus-visible:ring-2 focus-visible:ring-ring">Upcoming reviews ({scheduled.length}) · Next on {scheduled[0]!.due}</summary>
      <ul className="divide-y pb-3">{scheduled.map(row => <li key={row.id}>
        <button type="button" className="min-h-11 w-full break-words py-3 text-left focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => { setSelected(row.id); setTab("cases"); setShowSpecialists(false); setAdding(false); setNotice(""); }}>
          <span className="font-medium">{row.due} · {byId.get(row.id)!.intake.payer}</span>
          <span className="block text-muted-foreground">{byId.get(row.id)!.intake.reference} · {row.task.title} · {row.task.owner}</span>
        </button>
      </li>)}</ul>
    </details>}
    {notice && <p role="status" className="rounded-lg border bg-card p-3 text-sm">{notice}</p>}
    {adding && <Card><CardContent className="space-y-4 p-4 sm:p-6"><h2 className="text-xl font-semibold">Bring an external receivable</h2><p className="text-sm text-muted-foreground">Reference the original invoice; no Stackivo accounting invoice will be created. Enter the remaining collectible cash, excluding historical receipts, credits and withholding.</p><form onSubmit={add} className="grid gap-4 sm:grid-cols-2">
      <Field label="Fictional payer" id="intake-payer"><Input id="intake-payer" name="payer" required maxLength={160} className="h-11" placeholder="Sample client" /></Field>
      <Field label="Invoice reference" id="intake-ref"><Input id="intake-ref" name="reference" required maxLength={160} className="h-11" placeholder="DEMO-042" /></Field>
      <Field label="Collectible cash" id="intake-amount"><Input id="intake-amount" name="amount" inputMode="decimal" required className="h-11" placeholder="48500.00" /></Field>
      <Field label="Currency" id="intake-currency"><select id="intake-currency" name="currency" className={selectClass}>{COLLECTANT_CURRENCIES.map((v) => <option key={v}>{v}</option>)}</select></Field>
      <Field label="Contractual due date" id="intake-due"><Input id="intake-due" name="due" type="date" required defaultValue={today} className="h-11" /></Field>
      <Field label="Known or reported blocker" id="intake-blocker"><BlockerSelect id="intake-blocker" name="blocker" /></Field>
      <Field label="Amount explicitly refused (optional)" id="intake-refused"><Input id="intake-refused" name="refused" inputMode="decimal" className="h-11" /></Field>
      <Field label="Fictional refusal and source (if refused)" id="intake-statement"><Input id="intake-statement" name="statement" maxLength={500} className="h-11" /></Field>
      <div className="sm:col-span-2"><Button size="lg" type="submit">Create sample case <ArrowRight /></Button></div>
    </form></CardContent></Card>}
    {tab === "outcomes" ? <Card><CardContent className="space-y-4 p-4 sm:p-6"><div className="flex items-center gap-2"><Wallet className="size-5 text-primary" /><h2 className="text-xl font-semibold">Session outcomes</h2></div><p className="text-sm text-muted-foreground">Attested cash, not verified recovery or attributable agent performance. Outstanding includes cases closed without recovery. Currencies are never combined.</p>{totals.map((t) => <div className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2" key={t.currency}><div><p className="text-sm text-muted-foreground">Remaining cash · {t.currency}</p><p className="font-mono text-xl tabular-nums">{money(t.remaining, t.currency)}</p></div><div><p className="text-sm text-muted-foreground">Operator-attested receipts</p><p className="font-mono text-xl tabular-nums">{money(t.received, t.currency)}</p></div></div>)}<p className="text-sm">{cases.length} sample cases · {cases.filter((c) => nextCollectantTask(c, today).kind === "closed").length} closed · independent verification unavailable</p></CardContent></Card> : <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <Card><CardContent className="space-y-3 p-4"><h2 className="text-lg font-semibold">{tab === "attention" ? "Needs attention" : "Case workspace"}</h2>{listed.length ? <ul className="space-y-2">{listed.map((c) => { const n = nextCollectantTask(c, today); return <li key={c.id}><button type="button" aria-pressed={selected === c.id} onClick={() => { setSelected(c.id); setNotice(""); }} className={`w-full rounded-lg border p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selected === c.id ? "border-primary bg-accent" : "bg-card hover:bg-muted"}`}><div className="flex flex-wrap items-center justify-between gap-2"><span className="break-words font-medium">{c.intake.payer}</span><Badge variant="outline">{pathLabel[collectionPath(c)]}</Badge></div><p className="mt-1 text-xs text-muted-foreground">{c.intake.reference} · {kindLabel[n.kind]}{tab === "attention" && dueById.has(c.id) && ` · Due for review ${dueById.get(c.id)}`}{n.reviewOn && n.kind === "wait" && ` · Review ${n.reviewOn}`}</p><p className="mt-2 font-mono text-sm tabular-nums">{money(remainingCash(c), c.intake.currency)}</p></button></li>; })}</ul> : <p className="text-sm text-muted-foreground">No cases need attention at this review date.</p>}</CardContent></Card>
      <div className="min-w-0 space-y-4">
        <Card><CardContent className="space-y-4 p-4 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap gap-2"><Badge variant="info">{pathLabel[collectionPath(current)]}</Badge><Badge variant={task.kind === "closed" ? "secondary" : task.kind === "wait" ? "outline" : "warning"}>{kindLabel[task.kind]}</Badge></div><h2 className="mt-2 break-words text-xl font-semibold">{current.intake.payer}</h2><p className="text-sm text-muted-foreground">{current.intake.reference} · External reference · due {current.intake.dueDate}</p></div><div><p className="text-xs text-muted-foreground">Remaining attested cash</p><p className="font-mono text-2xl font-semibold tabular-nums">{money(remainingCash(current), current.intake.currency)}</p></div></div>
        <div role="group" aria-label="Case detail modes" className="flex flex-wrap gap-2"><Button type="button" size="lg" variant={!showSpecialists ? "default" : "outline"} aria-pressed={!showSpecialists} onClick={() => setShowSpecialists(false)}>Case workflow</Button><Button type="button" size="lg" variant={showSpecialists ? "default" : "outline"} aria-pressed={showSpecialists} onClick={() => setShowSpecialists(true)}>Specialist assessment</Button></div>
        {showSpecialists ? <CollectantSpecialistPreview key={`${current.id}:${current.revision}:${today}`} current={current} today={today} reviewerAiEnabled={reviewerAiEnabled} /> : <>
        <div className="rounded-lg border border-primary/30 bg-accent p-4"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Next useful action · {task.owner}</p><h3 className="mt-1 text-lg font-semibold">{task.title}</h3><p className="mt-2 text-sm">{task.detail}</p><p className="mt-3 text-xs text-muted-foreground">{task.reviewOn ? `Review on ${task.reviewOn}` : "No scheduled contact"} · {hasCurrentApproval(current, today) ? "Manual action approved, not performed" : "No current action approval"}</p></div>
        {current.refusal && <p className="break-words border-l-2 border-primary pl-4 text-sm">Refusal recorded on {current.refusal.on} for <span className="font-mono tabular-nums">{money(current.refusal.amountMinor, current.intake.currency)}</span> · {current.refusal.reference}</p>}
        {current.referral && <p className="break-words text-sm">Referral {current.referral.status} · {current.referral.owner} · Review on {current.referral.reviewOn}</p>}
        {current.policy.promise && <p className="rounded-lg border p-3 text-sm">Recorded payment commitment: <span className="font-mono">{money(current.policy.promise.amount, current.intake.currency)}</span> by {current.policy.promise.date}. A commitment is not a receipt.</p>}
        <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-lg border p-3"><h3 className="flex items-center gap-2 font-semibold"><ClipboardCheck className="size-4 text-primary" /> Reviewer</h3><p className="mt-2 text-sm text-muted-foreground">{reviewerAssessment(current).missing.length ? `Missing: ${reviewerAssessment(current).missing.join(", ")}` : "Required reference types supplied; not independently validated."}</p><p className="mt-2 text-xs">Contact: {current.contact} · {current.policy.disputed ? "Dispute open" : "No dispute recorded"}</p>{current.upstreamClaim && <p className="mt-2 text-xs break-words">Upstream claim: {current.upstreamClaim} (not cash)</p>}</div><div className="rounded-lg border p-3"><h3 className="flex items-center gap-2 font-semibold"><ShieldCheck className="size-4 text-primary" /> Verifier</h3><p className="mt-2 text-sm text-muted-foreground">{current.pendingClaim ? "Unverified payment claim pending" : "Independent verification unavailable"}</p><p className="mt-2 font-mono text-sm">{money(verifierAssessment(current).attestedMinor, current.intake.currency)} attested</p></div></div>
        {task.kind !== "closed" && <CaseActions key={`${current.id}:${current.revision}:${today}`} current={current} today={today} chain={chain} record={record} />}</>}
        </CardContent></Card>
        <Card><CardContent className="space-y-3 p-4 sm:p-6"><h2 className="text-lg font-semibold">Evidence and action timeline</h2><ul className="space-y-3 border-l border-primary/30 pl-4">{[...current.audit].reverse().map((a) => <li key={a.revision} className="break-words"><p className="flex items-center gap-2 text-sm font-medium"><CheckCircle2 className="size-4 shrink-0 text-primary" /> {a.label}</p><p className="mt-1 text-xs text-muted-foreground">{a.on} · Revision {a.revision} · {a.reference}</p></li>)}</ul></CardContent></Card>
      </div>
    </div>}
  </div>;
}
