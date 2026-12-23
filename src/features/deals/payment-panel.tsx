"use client";
import { useState } from "react";

import { languages, paymentDraft, type Language } from "./drafts";
import { CaseBrief } from "./case-brief";
import { progress } from "./recovery";

import { cashReceived, remainingCash } from "../collections/collectant-workflow";
import { openingAmount, blockers, money, dealTask } from "./model";
import { shortDate, muted, heading } from "./form";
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

export function Recovery({ c, deal, today, save, restricted, review, entries }: RecoveryProps) {
  const [editing, setEditing] = useState(false);
  const task = dealTask(deal, today);
  const left = remainingCash(c);
  const [language, setLanguage] = useState<Language>("English");
  const draft = editing ? null : paymentDraft(deal, today, restricted, language);
  const reviewContact = restricted && (task.kind === "proposal" || task.action === "verify_contact");
  return (
    <>
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className={heading}>
          {reviewContact
            ? "Review contact restrictions"
            : task.kind === "closed"
              ? deal.deduction?.verified
                ? "Balance reconciled"
                : "All credits recorded"
              : task.title}
        </h2>
        {task.reviewOn && (
          <span className="text-sm text-muted-foreground">
            Review {task.reviewOn === today ? "today" : shortDate(task.reviewOn)}
          </span>
        )}
      </div>
      <p className={muted}>{advice(deal, task, reviewContact)}</p>
      <div className="space-y-2 rounded-lg bg-background p-4">
        <div className="flex flex-wrap justify-between gap-1 text-sm">
          <span>Credits recorded · {progress(deal)?.percent}</span>
          <span className="font-mono">
            {money(cashReceived(c))} of {money(openingAmount(deal))}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-border">
          <div
            className="h-full bg-primary"
            style={{ width: (100 * cashReceived(c)) / openingAmount(deal) + "%" }}
          />
        </div>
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
                Check whether the payer separately accepted any part of the fee. Keep payment requests on
                hold.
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
        {c.contact === "objected" && <p>Do not contact</p>}
      </div>
      <CaseBrief deal={deal} today={today} restricted={restricted} />
      {draft && (
        <section aria-label="Payment draft" className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-medium text-sm">Follow-up draft</h3>
            <select
              aria-label="Draft language"
              className="rounded-sm border bg-background px-2 min-h-11 text-sm"
              value={language}
              onChange={(e) => setLanguage(e.target.value as Language)}
            >
              {languages.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </div>
          <Reply key={draft}>{draft}</Reply>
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
    </>
  );
}
