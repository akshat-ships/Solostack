"use client";
import { useContext, useState } from "react";

import { languages, paymentDraft, tones, type Language, type Tone } from "./drafts";
import { ChasePlan } from "./chase-plan";
import { planFor } from "./case-plan";
import { PlanCard } from "./plan-card";
import { PlanDesk } from "./plan-desk";
import { CaseBrief } from "./case-brief";
import { progress } from "./recovery";

import { cashReceived, remainingCash } from "../collections/collectant-workflow";
import { openingAmount, blockers, money, dealTask } from "./model";
import { shortDate, input, muted, heading, panel } from "./form";
import { cn } from "@/lib/utils";
import { chip } from "./outcome-panel";
import { paymentHabits, type Story } from "./story";
import { type RecoveryProps, Update } from "./payment-update";
import { Reply } from "./draft-card";

const guidance: Record<string, string> = {
  request_status: "Ask for a specific transfer date and check whether anything is missing.",
  resolve_document: "Confirm which document is missing and where the payer needs it submitted.",
  identify_approver: "Find out who still needs to approve the work and when they’ll review it.",
  request_payment_plan:
    "Ask what can be paid now and when the rest can be released. Review any proposal before agreeing.",
  clarify_dependency:
    "Check the agency’s own payment process and keep the conversation with the authorised contact.",
  follow_up_commitment: "Check for any new credit before asking about the missed payment date.",
  verify_contact:
    "Confirm who handles payment and whether you can contact them. Use the agency route if direct brand contact is restricted.",
  verify_claim:
    "Check your bank account before following up. Record any new credit separately, then finish checking the transfer.",
  review_dispute:
    "Identify the exact deliverable or fee being questioned. Keep follow-ups paused while you review.",
  review_balance:
    "The balance changed after the promise. Check the credit against it before requesting the remainder.",
  review_escalation:
    "Review earlier replies and look for a different authorised contact or a specific unresolved issue.",
};

function advice(deal: RecoveryProps["deal"], task: ReturnType<typeof dealTask>, reviewContact: boolean) {
  const c = deal.recovery!;
  if (task.kind === "closed")
    return deal.deduction?.verified
      ? "The recorded credit and documented deduction cover this balance."
      : "You recorded the full balance. No further follow-up is needed.";
  if (reviewContact)
    return "Check the original message and payer identity before taking any further action.";
  if (c.pendingClaim) return guidance.verify_claim;
  if (c.contact === "objected")
    return "Keep contact stopped. You can still reconcile credits and update the private record.";
  if (
    deal.privateReview ||
    (deal.disputedPart?.needsAllocation && remainingCash(c) > 0 && !c.policy.paused)
  )
    return task.detail;
  if (c.policy.disputed) return guidance.review_dispute;
  if (c.refusal && deal.admission && !c.policy.paused)
    return "Keep the written acknowledgement. If the payer offers a new payment date, check the amount and conditions before updating the refusal.";
  if (deal.deduction && !deal.deduction.verified) return task.detail;
  if (c.policy.paused) return "Follow-ups are paused. You can still check transfers and record credits.";
  if (c.refusal)
    return !c.facts.delivery
      ? "Add a delivery reference. Compare the refusal with the agreed work and any acceptance message. Keep outreach on hold."
      : "Separate the disputed work from any accepted work. Record a changed position only if the payer revises their decision. Keep outreach on hold.";
  if (task.kind === "wait" && task.reviewOn)
    return "Wait for the scheduled check unless you receive a reply or see a new credit.";
  if (
    task.kind === "proposal" &&
    c.upstreamClaim &&
    (task.action === "clarify_dependency" ||
      (task.action === "request_status" && c.policy.blocker === "unknown"))
  )
    return task.detail;
  if (c.policy.blocker === "unresponsive" && task.action === "request_status")
    return "Check whether the request reached finance. Stay in the existing conversation and ask for the payment reference.";
  return guidance[task.action ?? ""] ?? task.detail;
}

export function Recovery({
  c,
  deal,
  today,
  save,
  restricted,
  review,
  entries,
  story,
}: RecoveryProps & { story: Story }) {
  const [editing, setEditing] = useState(false);
  const task = dealTask(deal, today);
  const left = remainingCash(c);
  const [language, setLanguage] = useState<Language>("English");
  const [tone, setTone] = useState<Tone>("Straight");
  const desk = useContext(PlanDesk);
  // One place to act from: while a plan can run, its message replaces the one-off draft.
  const plan = planFor(deal, today, restricted, desk?.plans);
  const planned = plan !== undefined;
  const following = !!plan;
  const draft = editing || planned ? null : paymentDraft(deal, today, restricted, language, tone);
  const habits = paymentHabits(deal);
  const total = openingAmount(deal);
  const reviewContact = restricted && (task.kind === "proposal" || task.action === "verify_contact");
  return (
    <>
      <section aria-label="Balance" className={panel}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="text-muted-foreground">{left > 0 ? "Still due" : "Nothing left to pay"}</p>
          <p className="figure text-3xl">{money(left)}</p>
        </div>
        <div
          role="img"
          aria-label={money(cashReceived(c)) + " of " + money(total) + " received"}
          className="flex h-3 gap-1"
        >
          {cashReceived(c) > 0 && (
            <span className="rounded-full bg-success" style={{ flexGrow: cashReceived(c) }} />
          )}
          {left > 0 && (
            <span
              className="rounded-full border border-dashed border-input bg-muted"
              style={{ flexGrow: left }}
            />
          )}
        </div>
        <div className="space-y-1.5">
          <p>
            <span className="font-semibold text-success-strong">{money(cashReceived(c))} received</span>{" "}
            <span className="text-muted-foreground">
              of {money(total)} · {progress(deal)?.percent}
            </span>
          </p>
          <p className={muted}>
            {c.intake.dueDate ? "Due " + shortDate(c.intake.dueDate) : "Payment date unconfirmed"}
            {left > 0 && c.policy.blocker !== "unknown" && " · " + blockers[c.policy.blocker]}
          </p>
          {left > 0 && c.policy.promise && (
            <p>
              Promised {money(c.policy.promise.amount)} by {shortDate(c.policy.promise.date)}
            </p>
          )}
          {left > 0 && c.refusal && (
            <p className="text-warning-strong">
              Refusal recorded · {money(c.refusal.amountMinor)} on {shortDate(c.refusal.on)}
            </p>
          )}
          {deal.admission && left > 0 && (
            <p>
              Debt acknowledged · <span className="font-mono">{money(deal.admission.amount)}</span>. The
              refusal is still open.
            </p>
          )}
          {c.upstreamClaim && left > 0 && (
            <p>Brand payment to agency reported · check your own credit separately</p>
          )}
          {c.pendingClaim && <p className="text-warning-strong">Transfer awaiting reconciliation</p>}
          {deal.deduction && (
            <p className="font-medium">
              {deal.deduction.verified ? "Confirmed deduction" : "Deduction under review"} ·{" "}
              {money(deal.deduction.amount)} <span className={muted}>· Excluded from credits</span>
            </p>
          )}
          {deal.disputedPart && (
            <div className="space-y-1">
              <p className="font-medium">
                Dispute open{" "}
                {deal.disputedPart.amount &&
                  " · " +
                    money(deal.disputedPart.amount) +
                    (deal.disputedPart.needsAllocation ? " previously questioned" : " questioned")}
              </p>
              <p className={muted}>{deal.disputedPart.source}</p>
              {!left ? (
                <p>All cash is recorded. Check whether the dispute can now be resolved.</p>
              ) : deal.disputedPart.needsAllocation ? (
                <p className="text-warning-strong">
                  The balance changed. Check how the credit applies before relying on the original split.
                </p>
              ) : deal.disputedPart.accepted ? (
                <p>
                  Separately acknowledged · {money(deal.disputedPart.accepted.amount)}. Still awaiting
                  payment.
                </p>
              ) : (
                <p>
                  Check whether the payer separately accepted any part of the fee. Keep payment requests
                  on hold.
                </p>
              )}
              {!deal.disputedPart.needsAllocation &&
                deal.disputedPart.amount &&
                left > deal.disputedPart.amount + (deal.disputedPart.accepted?.amount ?? 0) && (
                  <p className={muted}>
                    Unconfirmed ·{" "}
                    {money(left - deal.disputedPart.amount - (deal.disputedPart.accepted?.amount ?? 0))}
                  </p>
                )}
            </div>
          )}
          {c.contact === "objected" && <p className="font-medium">Do not contact</p>}
        </div>
      </section>
      {desk && !editing && <PlanCard deal={deal} today={today} restricted={restricted} save={save} />}
      <section aria-label="Next step" className={panel}>
        <div className="space-y-1.5">
          <h2 className="font-display text-xl font-bold tracking-tight sm:text-2xl">
            {planned
              ? "Heard from them?"
              : reviewContact
                ? "Check whether you can contact them"
                : task.kind === "closed"
                  ? deal.deduction?.verified
                    ? "Balance reconciled"
                    : "All credits recorded"
                  : (story.ask ?? task.title)}
          </h2>
          <p className="text-muted-foreground">
            {following
              ? "Tell me what they said, or record money that arrived. I’ll plan again if it changes things."
              : planned
                ? "If they’ve replied or paid something, record it here first."
                : advice(deal, task, reviewContact)}
          </p>
          {!planned && task.reviewOn && task.reviewOn !== today && (
            <p className="text-sm font-medium">Next check on {shortDate(task.reviewOn)}</p>
          )}
        </div>
        {draft && (
          <section aria-label="Payment draft" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Tone">
                {tones.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={chip}
                    aria-pressed={t === tone}
                    onClick={() => setTone(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <select
                aria-label="Message language"
                className={cn(input, "w-auto pr-8")}
                value={language}
                onChange={(e) => setLanguage(e.target.value as Language)}
              >
                {languages.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </div>
            <Reply key={draft} label={"Message to " + deal.payer} whatsapp>
              {draft}
            </Reply>
          </section>
        )}
        {(task.kind !== "closed" || deal.deduction?.verified) && (
          <Update
            deal={deal}
            review={review}
            entries={entries}
            c={c}
            save={save}
            today={today}
            restricted={restricted}
            onEditing={setEditing}
          />
        )}
      </section>
      {!desk &&
        !restricted &&
        c.contact !== "objected" &&
        !c.pendingClaim &&
        !c.policy.disputed &&
        !c.policy.paused &&
        !c.refusal &&
        !(c.policy.promise && c.policy.promise.date >= today) && <ChasePlan deal={deal} today={today} />}
      <section className={panel}>
        <h2 className={heading}>How {deal.payer} pays</h2>
        <dl className="divide-y">
          {habits.map(([label, detail]) => (
            <div key={label} className="py-3 first:pt-0">
              <dt className="font-semibold">{label}</dt>
              <dd className="text-muted-foreground">{detail}</dd>
            </div>
          ))}
        </dl>
        <CaseBrief deal={deal} today={today} restricted={restricted} />
      </section>
    </>
  );
}
