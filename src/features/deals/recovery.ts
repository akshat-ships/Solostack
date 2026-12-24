import { percent } from "./outcomes";
import { connectionHold, type LinkedClient } from "./connections";
import { daysBetween } from "../collections/ageing";
import { cashReceived, remainingCash } from "../collections/collectant-workflow";
import {
  openingResponse,
  openingAmount,
  actions,
  dealTask,
  money,
  payerKey,
  summary,
  type Deal,
} from "./model";

export const queueFilters = ["All", "Today", "Waiting", "Terms", "Settled"] as const;
export type QueueFilter = (typeof queueFilters)[number];

export function workQueue(
  records: Deal[],
  today: string,
  clients: LinkedClient[] = [],
  incomplete = false,
  invoiceKeys: ReadonlySet<string> = new Set(),
  invoiceUnavailable = false,
) {
  const stoppedIds = new Set(
    records.filter((d) => d.recovery?.contact === "objected" && d.clientId).map((d) => d.clientId),
  );
  const stopped = new Set(
    records.filter((d) => d.recovery?.contact === "objected").map((d) => payerKey(d.payer)),
  );
  return records
    .map((d) => {
      const restricted = stopped.has(payerKey(d.payer)) || stoppedIds.has(d.clientId);
      const linkedHold = connectionHold(d, clients);
      const state = summary(d, today, restricted);
      const c = d.recovery;
      const task = c ? dealTask(d, today) : null;
      if ((linkedHold || incomplete) && (task?.kind === "proposal" || task?.action === "verify_contact"))
        state.title = incomplete ? "Check missing history" : "Review the linked client";
      if (
        invoiceKeys.has(payerKey(d.name)) &&
        (!task || task.kind === "proposal" || task.action === "verify_contact")
      )
        state.title = "Check matching invoice";
      if (invoiceUnavailable && (task?.kind === "proposal" || task?.action === "verify_contact"))
        state.title = "Check invoices you sent";
      const queue: QueueFilter = !task
        ? "Terms"
        : task.kind === "closed"
          ? "Settled"
          : task.kind === "wait"
            ? "Waiting"
            : "Today";
      const overdue = c?.intake.dueDate ? daysBetween(c.intake.dueDate, today) : 0;
      const review = task?.reviewOn ?? null;
      const sortKey =
        queue === "Today"
          ? c?.pendingClaim
            ? 0
            : c?.policy.disputed || c?.refusal || restricted
              ? 1
              : 2
          : queue === "Waiting"
            ? 3
            : queue === "Terms"
              ? 4
              : 5;
      return { d, ...state, queue, overdue, review, sortKey };
    })
    .sort(
      (a, b) =>
        a.sortKey - b.sortKey ||
        (a.queue === "Waiting" ? (a.review ?? "9999").localeCompare(b.review ?? "9999") : 0) ||
        b.overdue - a.overdue ||
        b.open - a.open ||
        a.d.name.localeCompare(b.d.name),
    );
}

export function progress(d: Deal) {
  const c = d.recovery;
  if (!c) return null;
  const opening = openingAmount(d),
    received = cashReceived(c);
  return {
    opening,
    received,
    open: remainingCash(c),
    percent: percent(received, opening),
  };
}

const clean = (value: string) => value.replace(/[\p{Cc}\p{Cf}]+/gu, " ").trim();
export function caseBrief(d: Deal, today: string, restricted: boolean, includeSources = false) {
  const c = d.recovery;
  const amounts = progress(d);
  if (!c || !amounts) throw Error("Only tracked payments have a recovery record.");
  const part = d.disputedPart;
  const lines = [
    "STACKIVO   /   PRIVATE PAYMENT RECORD",
    "Prepared " + today + " · INR",
    "",
    clean(d.name) + " · " + clean(d.payer),
    "Work · " + clean(d.offer.scope),
    ...(d.offer.terms ? ["Payment terms · " + clean(d.offer.terms)] : []),
    "Due · " + (c.intake.dueDate || "Date unconfirmed"),
    "",
    "Opening amount still due · " + money(amounts.opening),
    "Creator-recorded credits · " + money(amounts.received) + " (" + amounts.percent + ")",
    ...(d.deduction
      ? [
          (d.deduction.verified ? "Confirmed deduction" : "Possible deduction under review") +
            " · " +
            money(d.deduction.amount) +
            " (excluded from cash received)",
        ]
      : []),
    "Remaining · " + money(amounts.open),
    "Credits are manually recorded. They have not been independently verified.",
    "",
    "Review",
    restricted &&
    (dealTask(d, today).kind === "proposal" || dealTask(d, today).action === "verify_contact")
      ? "Review contact restrictions"
      : summary(d, today).title,
  ];
  if (restricted || c.contact === "objected") lines.push("Contact restricted. Keep outreach on hold.");
  if (c.policy.paused) lines.push("Follow-ups paused.");
  if (c.pendingClaim) lines.push("A reported transfer still needs checking.");
  if (c.upstreamClaim) lines.push("Brand payment to agency reported separately.");
  if (c.refusal && amounts.open)
    lines.push("Refusal recorded for " + money(c.refusal.amountMinor) + " on " + c.refusal.on + ".");
  if (d.admission)
    lines.push("Acknowledged while refusing payment · " + money(d.admission.amount) + ". Still unpaid.");
  if (d.privateReview) lines.push("Private review · " + d.privateReview + ". No message scheduled.");
  if (part) {
    lines.push(
      part.amount ? "Disputed at last review · " + money(part.amount) : "Amount in dispute unconfirmed.",
    );
    if (part.needsAllocation)
      lines.push("Review the allocation of later credits before relying on this split.");
    else if (part.accepted)
      lines.push(
        "Separately acknowledged · " + money(part.accepted.amount) + ". This is not a receipt.",
      );
    else lines.push("No separate acceptance recorded.");
  }
  if (c.policy.promise && amounts.open)
    lines.push(
      "Promise · " +
        money(c.policy.promise.amount) +
        " by " +
        c.policy.promise.date +
        ". Check credits separately.",
    );
  lines.push("", "Activity · dates reflect when updates were logged");
  for (const [index, { on, change: e }] of d.entries.entries()) {
    const label =
      e.type === "start"
        ? e.opening
          ? "Balance added"
          : "Offer saved"
        : e.type === "confirm"
          ? "Terms confirmed"
          : e.type === "compare"
            ? "Revision added"
            : e.type === "collect"
              ? "Payment tracking started"
              : e.type === "correct"
                ? "Correction to entry " + e.target + " · " + money(e.previous) + " → " + money(e.amount)
                : actions[e.action] +
                  (e.stopContact ? " · Contact stopped at payer’s request" : "") +
                  (e.amount
                    ? (e.action === "position" || e.action === "dispute" ? " · Disputed " : " · ") +
                      money(e.amount)
                    : "") +
                  (e.acknowledged ? " · Acknowledged " + money(e.acknowledged) : "") +
                  (e.date ? " · " + e.date : "");
    lines.push(
      String(index + 1) +
        ". " +
        on +
        "   " +
        label +
        (openingResponse(e) ? " · " + openingResponse(e) : "") +
        (includeSources ? "   /   " + clean(e.source) : ""),
    );
  }
  return lines.join("\n");
}
