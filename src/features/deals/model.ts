import { z } from "zod";
import {
  cashReceived,
  enrollCollectant,
  enrollUndatedBalance,
  nextCollectantTask,
  remainingCash,
  transitionCollectant,
  type CollectantCase,
  type NextTask,
  type WorkflowCommand,
} from "../collections/collectant-workflow";

const note = z.string().trim().max(160);
const required = note.min(1);
const cash = z.number().int().positive().max(100_000_000_000);
const day = z.string().date();
export const fields = {
  fee: "Cash fee",
  scope: "Deliverables",
  usage: "Usage & exclusivity",
  terms: "Payment trigger",
};
const offer = z.object({ fee: cash, scope: required, usage: note, terms: note }).strict();
export type Offer = z.infer<typeof offer>;
export const blockers = {
  unknown: "Waiting for an update",
  approval_pending: "Approval pending",
  missing_document: "Missing document",
  agency_dependency: "Waiting for the brand",
  cash_shortfall: "Cash shortage",
  unresponsive: "No response",
};
export const actions = {
  receipt: "Record bank credit",
  deduction: "Check a possible deduction",
  confirmDeduction: "Confirm a documented deduction",
  removeDeduction: "Remove deduction",
  dateConfirmed: "Confirm payment due date",
  claim: "Payer reports a transfer",
  upstream: "Agency reports receiving brand funds",
  clear: "Finish checking transfer",
  promise: "Record a promise",
  reconcile: "Review changed balance",
  authorize: "Confirm authorised contact",
  object: "Stop contact on request",
  objectClaim: "Stop contact and check a reported transfer",
  pause: "Pause follow-ups",
  resume: "Resume review",
  dispute: "Open dispute",
  accepted: "Record separately accepted amount",
  resolve: "Resolve dispute",
  refusal: "Record refusal",
  changed: "Review changed payer position",
  position: "Update payer breakdown",
  reviewLater: "Set private review date",
  recommit: "Record full payment promise",
  blocker: "Update blocker",
  sent: "Log manual follow-up",
  delivery: "Add delivery evidence",
} as const;
const blocker = z.enum([
  "unknown",
  "approval_pending",
  "missing_document",
  "agency_dependency",
  "cash_shortfall",
  "unresponsive",
]);
export const firstResponses = {
  claim: "Payer says they transferred the money",
  refusal: "Payer refused the full outstanding amount",
  dispute: "Payer disputes the work or fee",
  object: "Payer asked me to stop contacting them",
  objectClaim: "Payer reported a transfer and asked me to stop",
} as const;
const initialResponse = z.enum(["claim", "refusal", "dispute", "object", "objectClaim"]);
export const eventSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("start"),
      clientId: z.string().uuid().optional(),
      payer: required,
      name: required,
      offer,
      source: required,
      opening: z
        .object({ due: day.nullable(), blocker, response: initialResponse.optional() })
        .strict()
        .optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("correct"),
      // One-based position in the immutable history, even after a reference is reused.
      target: z.number().int().min(2).max(300),
      previous: cash,
      amount: z.union([z.literal(0), cash]),
      source: required,
    })
    .strict(),
  z.object({ type: z.literal("compare"), offer, source: required }).strict(),
  z.object({ type: z.literal("confirm"), useDraft: z.boolean(), source: required }).strict(),
  z
    .object({
      type: z.literal("collect"),
      due: day.nullable(),
      balance: cash,
      response: initialResponse.optional(),
      blocker,
      source: required,
    })
    .strict(),
  z
    .object({
      type: z.literal("update"),
      action: z.nativeEnum(
        Object.fromEntries(Object.keys(actions).map((k) => [k, k])) as {
          [K in keyof typeof actions]: K;
        },
      ),
      minutes: z.number().int().min(1).max(1440).optional(),
      amount: cash.optional(),
      acknowledged: cash.optional(),
      stopContact: z.literal(true).optional(),
      date: day.optional(),
      blocker: blocker.optional(),
      source: required,
    })
    .strict(),
]);
export type Change = z.infer<typeof eventSchema>;
export function openingResponse(change: Change) {
  const response =
    change.type === "start"
      ? change.opening?.response
      : change.type === "collect"
        ? change.response
        : undefined;
  return response ? firstResponses[response] : null;
}
export const entrySchema = z
  .object({ on: day, change: eventSchema })
  .strict()
  .refine(({ change: e }) => {
    if (e.type !== "update") return true;
    const moneyRequired = [
      "receipt",
      "refusal",
      "accepted",
      "promise",
      "deduction",
      "recommit",
    ].includes(e.action);
    return (
      (e.minutes === undefined || e.action === "sent") &&
      (!e.stopContact || e.action === "refusal" || e.action === "dispute") &&
      (e.acknowledged === undefined || ["position", "dispute", "refusal"].includes(e.action)) &&
      (e.action !== "dispute" || e.acknowledged === undefined || !!e.amount) &&
      (e.action !== "position" || !!e.amount || !!e.acknowledged) &&
      (["dispute", "position"].includes(e.action) || moneyRequired === (e.amount !== undefined)) &&
      ["dateConfirmed", "promise", "reviewLater", "recommit"].includes(e.action) ===
        (e.date !== undefined) &&
      (e.action === "blocker") === (e.blocker !== undefined)
    );
  }, "Check the fields for this update.");
export type Entry = z.infer<typeof entrySchema>;
export type RecordSet = { id: string; entries: Entry[] };
export type Deal = RecordSet & {
  clientId?: string;
  payer: string;
  name: string;
  offer: Offer;
  source: string;
  confirmed: boolean;
  draft?: Extract<Change, { type: "compare" }>;
  recovery?: CollectantCase;
  creditEntries: number[];
  deduction?: { amount: number; verified: boolean };
  lastRequest?: string;
  privateReview?: string;
  admission?: { amount: number; source: string };
  disputedPart?: {
    amount?: number;
    source: string;
    accepted?: { amount: number; source: string };
    needsAllocation: boolean;
  };
};
const rupees = [0, 2].map(
  (digits) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: digits,
    }),
);
export const money = (minor: number) => rupees[minor % 100 ? 1 : 0].format(minor / 100);
export function compare(a: Offer, b: Offer) {
  return (Object.keys(fields) as (keyof Offer)[]).filter(
    (k) => String(a[k]).trim().replace(/\s+/g, " ") !== String(b[k]).trim().replace(/\s+/g, " "),
  );
}
export function estimate(fee: number, hours: number, rate: number, costs: number) {
  if (
    ![fee, rate, costs].every(Number.isSafeInteger) ||
    !Number.isFinite(hours) ||
    hours <= 0 ||
    rate <= 0 ||
    costs < 0 ||
    fee <= 0
  )
    throw Error("Enter hours, a positive hourly minimum and valid costs.");
  const floor = Math.round(hours * rate) + costs;
  const hourly = Math.round((fee - costs) / hours);
  if (!Number.isSafeInteger(floor) || !Number.isSafeInteger(hourly)) throw Error("Check the amounts.");
  return { floor, hourly, gap: Math.max(0, floor - fee) };
}
function command(
  c: CollectantCase,
  e: Extract<Change, { type: "update" }>,
  on: string,
): WorkflowCommand {
  const base = { reference: e.source, expectedRevision: c.revision };
  switch (e.action) {
    case "position":
    case "reviewLater":
      throw Error("Private reviews are recorded on the deal only.");
    case "recommit":
      return { ...base, type: "promise", amountMinor: cash.parse(e.amount), date: day.parse(e.date) };
    case "deduction":
    case "confirmDeduction":
    case "removeDeduction":
      return { ...base, type: "pause", paused: true };
    case "dateConfirmed":
      if (c.intake.dueDate || !remainingCash(c))
        throw Error("Check the existing payment date and balance.");
      return { ...base, type: "history", entries: [{ kind: "note", on, quote: e.source }] };
    case "receipt":
      return { ...base, type: "receipt", currency: "INR", amountMinor: cash.parse(e.amount) };
    case "promise":
      return { ...base, type: "promise", amountMinor: cash.parse(e.amount), date: day.parse(e.date) };
    case "refusal":
      return { ...base, type: "refusal", amountMinor: cash.parse(e.amount) };
    case "changed":
      return { ...base, type: "resolve_refusal" };
    case "upstream":
      return { ...base, type: "upstream_claim" };
    case "claim":
    case "clear":
      return {
        ...base,
        type: "claim",
        status: e.action === "claim" ? "reported" : "resolved_no_payment",
      };
    case "objectClaim":
      if (c.pendingClaim || c.contact === "objected")
        throw Error("One of these updates is already recorded. Add only the missing one.");
      return {
        ...base,
        type: "history",
        entries: [
          { kind: "objection", on, quote: e.source },
          { kind: "claim", on, quote: e.source },
        ],
      };
    case "authorize":
    case "object":
      return { ...base, type: "contact", status: e.action === "authorize" ? "authorized" : "objected" };
    case "accepted":
      return { ...base, type: "history", entries: [{ kind: "note", on, quote: e.source }] };
    case "dispute":
    case "resolve":
      return { ...base, type: "dispute", open: e.action === "dispute" };
    case "pause":
    case "resume":
      return { ...base, type: "pause", paused: e.action === "pause" };
    case "blocker":
      return { ...base, type: "blocker", blocker: blocker.parse(e.blocker) };
    case "reconcile":
      return { ...base, type: "reconcile_commitment" };
    case "delivery":
      return { ...base, type: "evidence", kind: "delivery" };
    case "sent":
      if (nextCollectantTask(c, on).kind !== "proposal") throw Error("Review the current hold first.");
      return { ...base, type: "history", entries: [{ kind: "reminder", on, quote: e.source }] };
  }
}

// A brand payment changes the proposed question only when funding or an
// unknown blocker was the issue. Keep other holds and repeat limits intact.
export function askAgencyForDate(c: CollectantCase) {
  return (
    !!c.upstreamClaim && (c.policy.blocker === "agency_dependency" || c.policy.blocker === "unknown")
  );
}

// Keep past sends replayable even where the current recommendation is stricter.
export function requestBasis(c: CollectantCase) {
  return JSON.stringify([
    c.policy.blocker,
    remainingCash(c),
    c.policy.promise?.date,
    c.policy.promise?.amount,
    askAgencyForDate(c),
  ]);
}

export function nextDay(day: string) {
  if (day === "9999-12-31") return day;
  const next = new Date(day + "T00:00:00Z");
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

export function dealTask(d: Deal, today: string): NextTask {
  const c = d.recovery;
  if (!c) throw Error("Start tracking payment first.");
  const task = nextCollectantTask(c, today);
  if (c.pendingClaim && task.action !== "verify_claim") {
    return {
      kind: "review",
      title: "Check the reported payment",
      detail: "Review the transfer privately and keep contact on hold.",
      action: "verify_claim",
      owner: "Verifier",
      reviewOn: today,
    };
  }
  const promise = c.policy.promise;
  // Evidence for a subsequent follow-up can wait through a confirmed payment date.
  if (
    promise &&
    task.kind === "review" &&
    !task.action &&
    !c.pendingClaim &&
    !c.policy.disputed &&
    !c.refusal &&
    !c.policy.paused &&
    c.contact !== "objected" &&
    !c.referral &&
    !c.pendingMail?.length &&
    promise.cashReceivedAtConfirmation === cashReceived(c) &&
    today <= promise.date
  ) {
    return {
      kind: "wait",
      title: "Await the agreed payment date",
      owner: "Collectant",
      reviewOn: nextDay(promise.date),
      detail: "Check your bank account after the agreed payment date.",
    };
  }
  if (d.privateReview && !c.pendingClaim && remainingCash(c) > 0 && (c.refusal || c.policy.disputed)) {
    const waiting = today < d.privateReview;
    return {
      kind: waiting ? "wait" : "review",
      owner: "Reviewer",
      reviewOn: waiting ? d.privateReview : today,
      title: waiting ? "Private review scheduled" : "Review the payer’s position",
      detail: waiting
        ? "Check again on the date you chose. A new update brings the case back for review."
        : "Check for a revised position or new credit. Payment requests stay on hold.",
    };
  }
  if (d.disputedPart?.needsAllocation && !c.pendingClaim && remainingCash(c) > 0 && !c.policy.paused) {
    return {
      kind: "review",
      owner: "Reviewer",
      reviewOn: today,
      title: "Check the remaining split",
      detail:
        "Use the latest breakdown to separate the disputed amount from any amount confirmed in writing.",
    };
  }
  if (d.deduction && !d.deduction.verified && !c.pendingClaim && !c.policy.disputed && !c.refusal) {
    return {
      kind: "review",
      owner: "Verifier",
      title: "Check the reported deduction",
      detail:
        "Compare the short credit with the payer’s breakdown. Only confirm a deduction that is documented and was included in the starting balance.",
      reviewOn: today,
    };
  }
  if (task.kind === "proposal" && d.lastRequest === requestBasis(c)) {
    return {
      kind: "review",
      title: "Review the last follow-up",
      owner: "Reviewer",
      reviewOn: today,
      detail:
        "Check for a reply, a credit or a different approval blocker. The last request still covers this balance.",
    };
  }
  if (
    task.kind === "proposal" &&
    (task.action === "clarify_dependency" || task.action === "request_status") &&
    askAgencyForDate(c)
  ) {
    return {
      ...task,
      title: "Confirm the agency’s transfer date",
      detail:
        "The agency reports receiving the brand payment. Check which payment run includes your work and when your transfer is due.",
    };
  }
  return task;
}

// A private bank check stays actionable even when outreach is paused.
export function availableUpdates(deal: Deal, today: string, restricted = false) {
  const c = deal.recovery;
  if (!c) return [];
  const balance = remainingCash(c);
  const allowed: (keyof typeof actions)[] = [];
  if (deal.deduction) allowed.push("removeDeduction");
  if (balance) {
    if (cashReceived(c) > 0 && !c.policy.disputed && !c.refusal && !c.pendingClaim) {
      if (!deal.deduction) allowed.push("deduction");
      else if (!deal.deduction.verified && deal.deduction.amount <= balance)
        allowed.push("confirmDeduction");
    }
    if (c.refusal || c.policy.disputed) {
      allowed.push("position");
      if (!c.pendingClaim && !c.policy.paused) allowed.push("reviewLater");
    }
    if (
      c.refusal &&
      c.intake.dueDate &&
      !c.pendingClaim &&
      !c.policy.disputed &&
      !c.policy.paused &&
      c.contact !== "objected" &&
      !restricted
    )
      allowed.push("recommit");
    if (!c.intake.dueDate) allowed.push("dateConfirmed");
    allowed.push("receipt");
    if (!c.pendingClaim) allowed.push("claim");
    if (!c.upstreamClaim) allowed.push("upstream");
    if (
      c.intake.dueDate &&
      !c.refusal &&
      !c.pendingClaim &&
      !c.policy.disputed &&
      !c.policy.paused &&
      c.contact !== "objected"
    )
      allowed.push("promise");
    if (!restricted && c.contact === "unknown") allowed.push("authorize");
    if (!restricted && dealTask(deal, today).kind === "proposal") allowed.push("sent");
    allowed.push("blocker", "delivery", c.refusal ? "changed" : "refusal");
    if (!c.policy.disputed) allowed.push("dispute");
    if (c.contact !== "objected") allowed.push(c.policy.paused ? "resume" : "pause", "object");
    if (c.policy.promise && c.policy.promise.cashReceivedAtConfirmation !== cashReceived(c))
      allowed.push("reconcile");
  }
  if (deal.deduction && !deal.deduction.verified && allowed.includes("resume"))
    allowed.splice(allowed.indexOf("resume"), 1);
  if (c.pendingClaim) allowed.push("clear");
  if (c.policy.disputed) allowed.push("resolve");
  const part = deal.disputedPart;
  if (part?.amount && part.amount < balance && !part.needsAllocation && !part.accepted)
    allowed.push("accepted");

  if (allowed.includes("object") && allowed.includes("claim")) allowed.push("objectClaim");
  return allowed;
}
export function validateNewAction(d: Deal, entry: Entry) {
  if (entry.change.type === "update" && entry.change.action === "promise" && !d.recovery?.intake.dueDate)
    throw Error("Confirm the agreed due date before recording a separate promise.");
  if (
    entry.change.type === "update" &&
    entry.change.action === "sent" &&
    dealTask(d, entry.on).kind !== "proposal"
  ) {
    throw Error("Check for a new payment fact before repeating a request.");
  }
  if (entry.change.type === "update" && !availableUpdates(d, entry.on).includes(entry.change.action))
    throw Error("This update no longer applies. Check the current payment record.");
}

// Actor input is replayed against the same policy on the server and in the preview.
// No event can invoke a provider, approve a send or change an invoice.
export function replay(record: RecordSet): Deal {
  const entries = z.array(entrySchema).min(1).max(300).parse(record.entries);
  const first = entries[0].change;
  if (first.type !== "start") throw Error("Missing opening terms.");
  const d: Deal = {
    id: record.id,
    entries,
    payer: first.payer,
    clientId: first.clientId,
    name: first.name,
    offer: first.offer,
    source: first.source,
    confirmed: false,
    creditEntries: [],
  };
  if (first.opening) {
    d.confirmed = true;
    d.recovery = open(
      d,
      first.opening.due,
      first.offer.fee,
      first.opening.blocker,
      first.source,
      entries[0].on,
      first.opening.response,
    );
  }
  for (let i = 1; i < entries.length; i++) {
    const { on, change: e } = entries[i];
    if (on < entries[i - 1].on) throw Error("Reload to review the latest activity.");
    // A review date is a personal reminder. New evidence or money supersedes it.
    delete d.privateReview;
    if (e.type === "update" && d.recovery) {
      const remaining = remainingCash(d.recovery);
      if (e.stopContact) {
        const allowed = availableUpdates(d, on);
        if (!allowed.includes("object") || !allowed.includes(e.action))
          throw Error("Check whether the stop request or payment issue is already recorded.");
        d.recovery = transitionCollectant(
          d.recovery,
          command(d.recovery, { type: "update", action: "object", source: e.source }, on),
          on,
        );
      }
      if (e.action === "reviewLater" || e.action === "position" || e.action === "recommit") {
        if (!availableUpdates(d, on).includes(e.action))
          throw Error("Check the current case and its holds first.");
        if (e.action === "reviewLater") {
          if (!e.date || e.date <= on) throw Error("Choose a future date for your private review.");
          d.privateReview = e.date;
          continue;
        }
        if (e.action === "position") {
          if (d.disputedPart) {
            if (!e.amount || e.amount + (e.acknowledged ?? 0) > remaining)
              throw Error(
                "Enter the current disputed amount. Both amounts together must fit the remaining balance.",
              );
            d.disputedPart = {
              amount: e.amount,
              source: e.source,
              needsAllocation: false,
              ...(e.acknowledged ? { accepted: { amount: e.acknowledged, source: e.source } } : {}),
            };
            delete d.admission;
          } else {
            if (
              !d.recovery.refusal ||
              e.amount !== undefined ||
              !e.acknowledged ||
              e.acknowledged > remaining
            )
              throw Error("Enter only the amount the payer acknowledges within the remaining balance.");
            d.admission = { amount: e.acknowledged, source: e.source };
          }
          continue;
        }
        if (e.amount !== remaining)
          throw Error("The revised promise must cover the full remaining balance.");
        // Keep the earlier refusal in the journal. A failed promise validation
        // discards the whole replay so no intermediate outreach state is exposed.
        d.recovery = transitionCollectant(
          d.recovery,
          command(d.recovery, { type: "update", action: "changed", source: e.source }, on),
          on,
        );
        delete d.admission;
      }
      if (
        e.action === "changed" ||
        e.action === "receipt" ||
        e.action === "dispute" ||
        e.action === "removeDeduction"
      )
        delete d.admission;
      if (e.action === "refusal" && e.acknowledged) {
        if (e.acknowledged > remaining || d.disputedPart)
          throw Error("Check the amount acknowledged against the open balance and dispute.");
        d.admission = { amount: e.acknowledged, source: e.source };
      }
      if (
        e.action === "deduction" ||
        e.action === "confirmDeduction" ||
        e.action === "removeDeduction"
      ) {
        if (!availableUpdates(d, on).includes(e.action))
          throw Error("Check the credit and other holds before updating a deduction.");
        const c = d.recovery;
        if (e.action === "deduction") {
          if (!e.amount || e.amount > remaining)
            throw Error("Enter a deduction within the remaining balance.");
          d.deduction = { amount: e.amount, verified: false };
        } else if (e.action === "removeDeduction") {
          if (d.deduction?.verified) {
            c.intake = { ...c.intake, cashDueMinor: c.intake.cashDueMinor + d.deduction.amount };
            if (d.disputedPart) d.disputedPart.needsAllocation = true;
          }
          delete d.deduction;
        }
        // Reopen the original cash obligation before recording a reversal.
        d.recovery = transitionCollectant(c, command(c, e, on), on);
        if (e.action === "confirmDeduction" && d.deduction) {
          d.deduction.verified = true;
          d.recovery.intake = { ...c.intake, cashDueMinor: c.intake.cashDueMinor - d.deduction.amount };
        }
        continue;
      }
      if (e.action === "resume" && d.deduction && !d.deduction.verified)
        throw Error("Finish reviewing the reported deduction first.");
      if (e.action === "sent") d.lastRequest = requestBasis(d.recovery);
      if (e.action === "dispute") {
        if (d.disputedPart || (e.amount && e.amount > remaining))
          throw Error("Check the disputed amount and any existing dispute.");
        if (e.acknowledged && (!e.amount || e.amount + e.acknowledged > remaining))
          throw Error("The two amounts exceed the open balance.");
        d.disputedPart = {
          amount: e.amount,
          source: e.source,
          needsAllocation: false,
          ...(e.acknowledged ? { accepted: { amount: e.acknowledged, source: e.source } } : {}),
        };
      }
      if (e.action === "accepted") {
        const part = d.disputedPart;
        if (
          !part ||
          !part.amount ||
          part.needsAllocation ||
          part.accepted ||
          !e.amount ||
          e.amount + part.amount > remaining
        )
          throw Error("Check the payer’s written confirmation and the balance outside the dispute.");
        part.accepted = { amount: e.amount, source: e.source };
      }
      if (e.action === "resolve") delete d.disputedPart;
      if (e.action === "receipt" && d.disputedPart) d.disputedPart.needsAllocation = true;
      d.recovery = transitionCollectant(d.recovery, command(d.recovery, e, on), on);
      if (e.action === "dateConfirmed")
        d.recovery.intake = { ...d.recovery.intake, dueDate: day.parse(e.date) };
      if (e.action === "receipt") d.creditEntries.push(i + 1);
      if (!remainingCash(d.recovery) && !d.deduction?.verified) delete d.deduction;
    } else if (e.type === "correct" && d.recovery) {
      // Preserve later contact decisions, commitments and disputes. Replaying as
      // if the original credit never happened would invalidate later events.
      const c = d.recovery;
      delete d.admission;
      const index = d.creditEntries.indexOf(e.target);
      const original = c.receipts[index];
      if (!original || original.amountMinor !== e.previous)
        throw Error("This credit has changed. Check the latest amount.");
      if (d.deduction?.verified)
        throw Error("Remove the confirmed deduction before correcting the credit, then check it again.");
      if (e.previous === e.amount) throw Error("Change the amount or cancel this correction.");
      if (e.amount > remainingCash(c) + e.previous)
        throw Error("Credits cannot exceed the opening balance.");
      const receipts = [...c.receipts];
      if (e.amount) receipts[index] = { ...original, amountMinor: e.amount };
      else {
        receipts.splice(index, 1);
        d.creditEntries.splice(index, 1);
      }
      if (d.disputedPart) d.disputedPart.needsAllocation = true;
      const revised = { ...c, receipts };
      if (!remainingCash(revised) || !cashReceived(revised)) delete d.deduction;
      // A correction is a private bookkeeping action. Never restart follow-ups.
      d.recovery =
        remainingCash(revised) > 0
          ? transitionCollectant(
              revised,
              { type: "pause", paused: true, reference: e.source, expectedRevision: c.revision },
              on,
            )
          : revised;
    } else if (d.recovery) throw Error("This balance is already being tracked.");
    else if (e.type === "compare") d.draft = e;
    else if (e.type === "confirm") {
      if (e.useDraft && !d.draft) throw Error("No revised terms to accept.");
      if (e.useDraft) d.offer = d.draft!.offer;
      d.source = e.source;
      d.confirmed = true;
      delete d.draft;
    } else if (e.type === "collect" && d.confirmed && !d.draft) {
      if (e.balance > d.offer.fee) throw Error("Opening balance exceeds the agreed fee.");
      d.recovery = open(d, e.due, e.balance, e.blocker, e.source, on, e.response);
    } else throw Error("Resolve the terms and confirm the agreement first.");
  }
  return d;
}

export function openingAmount(d: Deal) {
  return (d.recovery?.intake.cashDueMinor ?? 0) + (d.deduction?.verified ? d.deduction.amount : 0);
}

export function creditOwner(records: Deal[], reference: string) {
  return records.find((d) =>
    d.recovery?.receipts.some((r) => payerKey(r.reference) === payerKey(reference)),
  );
}

export function summary(d: Deal, on: string, restricted = false) {
  const c = d.recovery;
  if (!c)
    return {
      title: d.draft ? "Resolve changes" : d.confirmed ? "Confirm balance" : "Review offer",
      open: 0,
      rank: d.draft ? 1 : 3,
    };
  const task = dealTask(d, on);
  if (restricted && (task.kind === "proposal" || task.action === "verify_contact")) {
    return { title: "Review the contact objection", open: remainingCash(c), rank: 0 };
  }
  return {
    title:
      task.kind === "closed"
        ? d.deduction?.verified
          ? "Settled with deduction"
          : "Received"
        : task.title,
    open: remainingCash(c),
    rank: task.kind === "closed" ? 5 : task.kind === "wait" ? 4 : 0,
  };
}

function open(
  d: Deal,
  dueDate: string | null,
  cashDueMinor: number,
  reason: keyof typeof blockers,
  source: string,
  on: string,
  response?: keyof typeof firstResponses,
) {
  const input = {
    payer: d.payer,
    reference: d.name,
    currency: "INR" as const,
    cashDueMinor,
    blocker: reason,
    payerEvidence: source,
  };
  const opened =
    dueDate === null
      ? enrollUndatedBalance(d.id, input, on)
      : enrollCollectant([], d.id, { ...input, dueDate }, on);
  const agreed = transitionCollectant(
    opened,
    { type: "evidence", kind: "agreement", expectedRevision: 1, reference: d.source },
    on,
  );
  if (!response) return agreed;
  if (response === "dispute") d.disputedPart = { source, needsAllocation: false };
  return transitionCollectant(
    agreed,
    command(
      agreed,
      {
        type: "update",
        action: response,
        source,
        ...(response === "refusal" ? { amount: cashDueMinor } : {}),
      },
      on,
    ),
    on,
  );
}

// A name match is context only. Never merge entities or transfer contact permission.
export const payerKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
export function payerContext(deals: Deal[], current: Deal) {
  const matches = deals.filter(
    (d) =>
      payerKey(d.payer) === payerKey(current.payer) ||
      (!!current.clientId && d.clientId === current.clientId),
  );
  const others = matches.filter((d) => d.id !== current.id && d.recovery);
  return {
    restricted: matches.some((d) => d.recovery?.contact === "objected"),
    balances: others.length,
    remaining: others.reduce((total, d) => total + remainingCash(d.recovery!), 0),
  };
}
