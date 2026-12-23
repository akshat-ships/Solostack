"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import type { PayerStrategy } from "../collectant-strategy";
import type { ContactReview } from "../collectant-contact-review";
import type { DraftDecision, DraftReview } from "../collectant-draft";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/format";
import type { CollectantRequest } from "../collectant-command-schema";
import { COLLECTANT_CURRENCIES, parseMinor, type CollectantCase } from "../collectant-workflow";
import { planActionChain } from "../collectant-action-chain";
import { ConversationReview } from "./collectant-conversation";
import { historyLabels } from "../collectant-conversation";
import { ReplyReview, type ReplyAction } from "./collectant-reply-review";
import { Field, BlockerSelect, CaseActions } from "./collectant-case-actions";

type Props = {
  linked: { payer: string; payerRoot: string; reference: string } | null;
  strategy: (NonNullable<PayerStrategy> & { alternative?: string | null }) | "unavailable" | null;
  replyAction: ReplyAction | null;
  contact: ContactReview | null;
  combinedAction: (input: DraftDecision) => Promise<{ ok: boolean }>;
  contactAction: () => Promise<{ ok: boolean }>;
  draft: DraftReview | null;
  reviewAction: (input: DraftDecision) => Promise<{ ok: boolean }>;
  current: CollectantCase | null;
  caseId: string;
  today: string;
  saveAction: (input: CollectantRequest) => Promise<{ ok: boolean }>;
};

export function CollectantCaseEditor({ current, caseId, today, saveAction, draft, reviewAction, contact, combinedAction, contactAction, replyAction, linked, strategy }: Props) {
  const [message, setMessage] = useState(draft?.body ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const retry = useRef<{ key: string; id: string } | null>(null);
  const saving = useRef(false);
  async function submit(action: () => Promise<{ ok: boolean }>, failure: string) {
    if (saving.current) return;
    saving.current = true;
    setError("");
    setBusy(true);
    try {
      const result = await action();
      if (!result.ok) throw new Error();
      window.location.assign("/dashboard/collections/cases?id=" + encodeURIComponent(caseId));
    } catch {
      setError(failure);
      saving.current = false;
      setBusy(false);
    }
  }
  function save(request: CollectantRequest) {
    return submit(() => {
      const key = JSON.stringify(request);
      if (retry.current?.key !== key) retry.current = { key, id: crypto.randomUUID() };
      return saveAction({ ...request, requestId: retry.current.id });
    }, "Save could not be confirmed. Check the invoice reference and case history. Reload if your workspace or case changed.");
  }
  function review(approved: boolean) {
    if (!draft) return;
    void submit(() => reviewAction({ approved, body: message, key: draft.key, version: draft.version }),
      "Review could not be saved. Reload to check the latest case and wording before retrying.");
  }
  function enroll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    const amount = value("refused"), reference = value("statement");
    try {
      if (!!amount !== !!reference) throw new Error("Include both the refused amount and the payer’s statement.");
      const status = value("contactStatus"), source = value("contactSource");
      const initialContact = status === "authorized" || status === "objected" ? { status, reference: source } as const : undefined;
      if (!!initialContact !== !!source) throw new Error("Choose the contact status and include its source, or leave both for later.");
      const cashDueMinor = parseMinor(value("amount"));
      const initialRefusal = amount ? { amountMinor: parseMinor(amount), reference } : undefined;
      if (initialRefusal && initialRefusal.amountMinor > cashDueMinor) throw new Error("The refusal exceeds the balance.");
      void save({ caseId, requestId: "", kind: "enroll", intake: {
        payer: value("payer"), ...(linked ? { payerRoot: linked.payerRoot } : {}), reference: value("reference"), cashDueMinor, dueDate: value("due"),
        currency: value("currency") as CollectantCase["intake"]["currency"],
        blocker: value("blocker") as CollectantCase["intake"]["blocker"], initialRefusal,
        ...(value("payerEvidence") ? { payerEvidence: value("payerEvidence") } : {}),
        ...(initialContact ? { initialContact } : {}),
      } });
    } catch (err) { setError(err instanceof Error ? err.message : "Check your invoice details."); }
  }

  const advice = strategy && strategy !== "unavailable" ? strategy.branch : null;
  const plan = current && planActionChain(current, today, advice);
  const money = (value: number) => formatMoney(value / 100, current!.intake.currency);
  return <fieldset className="min-w-0 space-y-4" disabled={busy} aria-busy={busy}>
    {current && plan ? <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 break-words"><h2 className="text-xl font-semibold">{current.intake.payer}</h2>
          <p className="text-sm text-muted-foreground">{current.intake.reference} · Due {current.intake.dueDate}</p></div>
        <div className="text-right"><p className="text-xs text-muted-foreground">Outstanding</p>
          <p className="font-mono text-xl tabular-nums">{money(plan.remainingMinor)}</p></div>
      </div>
      <div className="space-y-2 break-words rounded-lg border border-primary/30 bg-accent p-4 text-sm">
        <p>{plan.task.owner}{plan.task.reviewOn && ` · Review ${plan.task.reviewOn}`}</p>
        <h3 className="text-lg font-semibold">{plan.task.title}</h3>
        <p>{plan.task.detail}</p>
        {plan.task.kind === "proposal" && !draft && <p>Draft unavailable. Review the invoice reference and case history.</p>}
      </div>
      <div className="space-y-1 break-words text-sm">
        <p>Recorded receipts · {money(plan.receivedMinor)} · Contact {current.contact}</p>
        {current.refusal && <p>Refusal · {money(current.refusal.amountMinor)} · {current.refusal.reference}</p>}
        {current.policy.promise && <p>Commitment · {money(current.policy.promise.amount)} by {current.policy.promise.date}</p>}
        {current.referral && <p>Referral {current.referral.status} · {current.referral.owner} · {current.referral.reviewOn}</p>}
        {current.pendingClaim && <p>Unverified payment · {current.pendingClaim}</p>}
        {current.policy.disputed && <p>Dispute open</p>}
      </div>
      {strategy === "unavailable" ? <p role="status" className="text-sm">Payer history unavailable. Review this invoice on its own.</p>
      : strategy && <section className="space-y-2 rounded-lg border p-4 text-sm">
        <p className="text-muted-foreground">Payer history · This case{strategy.facts.prior > 0 && ` and ${strategy.facts.prior} earlier linked invoice${strategy.facts.prior === 1 ? "" : "s"}`}</p>
        <h3 className="font-semibold">{strategy.title}</h3>
        <p>{strategy.reason}</p>
        <ul className="space-y-1 text-muted-foreground">
          {strategy.facts.recentUnanswered > 0 && <li>This invoice · Recent deliveries without a linked reply after three days · {strategy.facts.recentUnanswered}</li>}
          {strategy.facts.importedReminders > 0 && <li>This invoice · Earlier reminders entered manually · {strategy.facts.importedReminders}</li>}
          {strategy.facts.lastReply > 0 && <li>Latest linked reply on this invoice · Step #{strategy.facts.lastReply}</li>}
          {strategy.facts.settled > 0 && <li>Final receipt recorded after the due date on {strategy.facts.late} of {strategy.facts.settled} earlier completed invoices.</li>}
          {strategy.facts.dates > 0 && <li>Elapsed commitment dates without a matching receipt on record · {strategy.facts.dates}</li>}
          {strategy.facts.delivered > 0 && <li>Delivered emails with linked replies · {strategy.facts.replies} of {strategy.facts.delivered}</li>}
        </ul>
        {strategy.question && draft && !draft.approved && <>
          <blockquote className="border-l border-primary/30 pl-3">{strategy.question}</blockquote>
          {strategy.alternative && draft.version === 0 && (message === draft.body || message === strategy.alternative) &&
            <Button size="lg" type="button" variant="outline" onClick={() => setMessage(message === draft.body ? strategy.alternative! : draft.body)}>
              {message === draft.body ? "Try this question in the draft" : "Restore original question"}
            </Button>}
        </>}
      </section>}
      {current.emails?.length && <section className="space-y-2 border-t pt-4">
        <h3 className="font-semibold">Email history</h3>
        {[...current.emails].reverse().map(e => <div key={e.revision} className="break-words text-sm">
          <p className="font-medium">#{e.revision} · {e.route} · {e.on}</p>
          <p className="text-muted-foreground">{e.status === "bounced" ? "Bounced · Check the address" :
            e.replies.length ? `Delivered · Replies at case steps ${e.replies.map(n => "#" + n).join(", ")}` : current.pendingMail?.some(m => m.delivery === e.revision) ? "Delivered · Incoming message awaiting review" : "Delivered · No reply recorded"}</p>
        </div>)}
      </section>}
      {plan.task.kind !== "closed" && <ConversationReview current={current} today={today}
        record={command => void save({ caseId, requestId: "", kind: "command", command })} />}
      {replyAction && !current.pendingMail?.length && plan.task.kind !== "closed" && <ReplyReview state={current} today={today} previewAction={replyAction}
        record={command => void save({ caseId, requestId: "", kind: "command", command })} />}
      {draft && <section className="space-y-3 rounded-lg border p-4" aria-labelledby="draft-heading">
        <h3 id="draft-heading" className="font-semibold">{draft.approved ? "Wording approved" : "Review payment email"}</h3>
        <p className="text-sm text-muted-foreground">Test review only. No email will be sent. Approval expires when the case changes or at midnight IST.</p>
        <p className="break-words text-sm font-medium">{draft.subject}</p>
        <Field id="draft-body" label="Message">
          <Textarea id="draft-body" rows={9} maxLength={1600} value={message} readOnly={draft.approved}
            onChange={e => setMessage(e.target.value)} />
        </Field>
        {!draft.approved && contact?.token && <div className="space-y-1 text-sm">
          <p className="break-words font-medium">Email route · {contact.route}</p>
          <p>Permission, balance, evidence and follow-up ownership checked. Withdrawing wording cancels both approvals.</p>
        </div>}
        <div className="flex flex-wrap gap-2">
          {draft.approved ? <Button size="lg" variant="outline" type="button" onClick={() => review(false)}>Withdraw approval</Button>
            : <>
              {contact?.token && <Button size="lg" type="button" disabled={!message.trim()}
                onClick={() => void submit(() => combinedAction({ approved: true, body: message, key: draft.key, version: draft.version }),
                  "Approval could not be confirmed. Reload to check the latest wording and contact records.")}>
                Approve wording and contact
              </Button>}
              <Button size="lg" type="button" variant={contact?.token ? "outline" : "default"} disabled={!message.trim()}
                onClick={() => review(true)}>Approve wording only</Button>
              <Button size="lg" type="button" variant="outline" disabled={!message.trim() || message === draft.body}
                onClick={() => review(false)}>Save draft</Button>
            </>}
        </div>
        {contact && (draft.approved || !contact.token) && <section className="space-y-2 border-t pt-3 text-sm" aria-labelledby="contact-review">
          <h4 id="contact-review" className="font-semibold">{contact.approved ? "Contact review approved" :
            contact.token ? "Review proposed contact" : "Contact on hold"}</h4>
          {contact.issues.length > 0 && <ul className="list-disc space-y-1 pl-5">
            {contact.issues.map((issue, index) => <li key={index}>{issue}</li>)}
          </ul>}
          {contact.token && <>
            <p className="break-words">Email route · {contact.route}</p>
            <p>Permission, payment balance, supporting evidence and follow-up ownership checked.</p>
            <p>Test approval only. Withdrawing the wording also cancels this review.</p>
            {!contact.approved && <Button size="lg" type="button" onClick={() => void submit(contactAction,
              "Contact approval could not be confirmed. Reload and check the latest wording, permissions and payment records.")}>
              Approve contact review
            </Button>}
          </>}
        </section>}
        {!draft.approved && message !== draft.body && <p className="text-sm text-muted-foreground">Save your edits before recording another case step.</p>}
      </section>}
      {plan.task.kind !== "closed" && <CaseActions supervised current={current} today={today} chain={plan}
        record={command => void save({ caseId, requestId: "", kind: "command", command })} />}
    </> : <form onSubmit={enroll} className="grid gap-4 sm:grid-cols-2">
      <h2 className="text-xl font-semibold sm:col-span-2">Add an external invoice</h2>
      {linked && <label className="flex min-h-11 items-center gap-3 break-words text-sm sm:col-span-2">
        <input type="checkbox" required />I confirm this is the same contracting payer as invoice {linked.reference}. Use its linked history.
      </label>}
      <Field id="payer" label="Fictional payer"><Input readOnly={!!linked} defaultValue={linked?.payer} className="h-11" id="payer" name="payer" maxLength={160} required /></Field>
      <Field id="reference" label="Invoice reference"><Input className="h-11" id="reference" name="reference" maxLength={160} required /></Field>
      <Field id="amount" label="Outstanding amount"><Input className="h-11" inputMode="decimal" id="amount" name="amount" required /></Field>
      <Field id="currency" label="Currency"><select className="h-11 w-full rounded-sm border border-input bg-background px-3 text-base focus-visible:ring-2 focus-visible:ring-ring md:text-sm" name="currency" id="currency">{COLLECTANT_CURRENCIES.map(code => <option key={code}>{code}</option>)}</select></Field>
      <Field id="due" label="Due date"><Input className="h-11" id="due" name="due" type="date" required /></Field>
      <Field id="blocker" label="Payment blocker"><BlockerSelect id="blocker" name="blocker" /></Field>
      <Field id="refused" label="Amount refused (optional)"><Input className="h-11" id="refused" name="refused" inputMode="decimal" /></Field>
      <Field id="statement" label="Refusal and source (if applicable)"><Input className="h-11" id="statement" name="statement" maxLength={500} /></Field>
      <fieldset className="grid min-w-0 gap-3 rounded-lg border p-4 sm:col-span-2 sm:grid-cols-2">
        <legend className="px-1 text-sm font-semibold">Payer and contact checks (optional)</legend>
        <div className="space-y-2 sm:col-span-2">
          <p className="text-sm text-muted-foreground">Enter a reference only if you checked who owes payment. You can complete either check later.</p>
          <Field id="payerEvidence" label="Source confirming the contracting payer">
            <Input className="h-11" id="payerEvidence" name="payerEvidence" maxLength={500} placeholder="Signed agreement, section 2" />
          </Field>
        </div>
        <Field id="contactStatus" label="Payment contact">
          <select id="contactStatus" name="contactStatus" className="h-11 w-full rounded-sm border border-input bg-background px-3 text-base focus-visible:ring-2 focus-visible:ring-ring md:text-sm">
            <option value="">Check later</option>
            <option value="authorized">Permission confirmed</option>
            <option value="objected">Objected to contact</option>
          </select>
        </Field>
        <Field id="contactSource" label="Source of permission or objection">
          <Input className="h-11" id="contactSource" name="contactSource" maxLength={500} placeholder="Finance email, 18 Dec" />
        </Field>
        <p className="text-sm text-muted-foreground sm:col-span-2">An objection stops outreach. Saving this case sends no message.</p>
      </fieldset>
      <div><Button size="lg" type="submit">Save case</Button></div>
    </form>}
    {busy && <p role="status">Saving case…</p>}
    {error && <p role="alert" className="text-sm text-destructive-strong">{error}</p>}
    {current && <section className="space-y-3 border-t pt-4"><h3 className="font-semibold">Case history</h3>
      <ol className="space-y-3 border-l border-primary/30 pl-4 text-sm">{[...current.audit].reverse().map(a =>
        <li key={a.revision} className="break-words"><p className="font-medium">{current.emails?.length ? `#${a.revision} · ` : ""}{a.label}</p><p className="text-muted-foreground">{a.on} · {a.reference}</p>
          {a.entries?.map((entry, i) => <p key={i} className="mt-2">{entry.on} · {historyLabels[entry.kind]}
            {"amountMinor" in entry && " · " + money(entry.amountMinor)}
            {entry.kind === "promise" && " due " + entry.date}
            <span className="block text-muted-foreground">{entry.quote}</span></p>)}
          {a.revision === 1 && current.intake.payerEvidence && <p>Contracting payer confirmed · {current.intake.payerEvidence}</p>}
          {a.revision === 1 && current.intake.initialContact && <p>Contact {current.intake.initialContact.status} · {current.intake.initialContact.reference}</p>}
        </li>)}</ol>
    </section>}
  </fieldset>;
}
