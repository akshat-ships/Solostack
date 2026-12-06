import { createHash } from "node:crypto";
import { decideCollection, type ActionKind, type CollectionCase, type InvoiceObservation } from "./case-policy";

export interface ReviewSnapshot {
  organizationId: string;
  revision: number;
  clientId: string | null;
  currency: string;
  today: string;
  state: CollectionCase;
  observation: InvoiceObservation;
}

export interface ReviewItem {
  key: string;
  organizationId: string;
  invoiceId: string;
  revision: number;
  action: ActionKind;
  kind: "internal_review" | "proposed_communication";
  payableNow: number;
  currency: string;
}

/** Fingerprints a review, NOT an execution capability or authentication token. */
export function projectReviewItem(s: ReviewSnapshot): ReviewItem | null {
  if (!s.organizationId || !s.currency || !Number.isInteger(s.revision) || s.revision !== s.state.eventIds.length) throw new Error("Incomplete collection snapshot");
  const d = decideCollection(s.state, s.observation, s.today);
  if (d.kind !== "review" && d.kind !== "proposal") return null;
  const o = s.observation;
  // The native invoice ID is the transitional case ID. Preserve the existing
  // serialized fingerprint exactly; a new source must get an explicit version.
  const caseId = o.invoiceId;
  const key = createHash("sha256").update(JSON.stringify([
    s.organizationId, caseId, s.revision, s.clientId, s.currency, s.today,
    s.state.eventIds, o.dueDate, o.payableNow, o.cashReceived, o.settled, o.cancelled, o.pendingClaim, o.remindersPaused, d.kind, d.action,
    ...(o.settlementUncertain ? ["settlement_uncertain"] : []),
  ])).digest("hex");
  return { key, organizationId: s.organizationId, invoiceId: caseId, revision: s.revision, action: d.action, kind: d.kind === "review" ? "internal_review" : "proposed_communication", payableNow: o.payableNow, currency: s.currency };
}

export type ReviewDisposition = "accepted_for_manual_review" | "declined";
export interface ReviewReceipt {
  itemKey: string;
  organizationId: string;
  invoiceId: string;
  revision: number;
  disposition: ReviewDisposition;
}

/** Validates that the reviewed recommendation still matches fresh evidence.
 * An accepted receipt only records review intent. It never authorizes a send. */
export function recordReviewIntent(itemKey: string, fresh: ReviewSnapshot, disposition: ReviewDisposition): ReviewReceipt {
  if (disposition !== "accepted_for_manual_review" && disposition !== "declined") throw new Error("Invalid review disposition");
  const current = projectReviewItem(fresh);
  if (!current || current.key !== itemKey) throw new Error("Collection recommendation changed; review again");
  return { itemKey, organizationId: current.organizationId, invoiceId: current.invoiceId, revision: current.revision, disposition };
}

export function buildReviewQueue(snapshots: readonly ReviewSnapshot[], organizationId: string, receipts: readonly ReviewReceipt[] = []): ReviewItem[] {
  const handled = new Set(receipts.filter((r) => r.organizationId === organizationId && (r.disposition === "accepted_for_manual_review" || r.disposition === "declined")).map((r) => JSON.stringify([r.invoiceId, r.revision, r.itemKey])));
  const items = new Map<string, ReviewItem>();
  for (const s of snapshots) {
    if (s.organizationId !== organizationId) throw new Error("Mixed workspace collection queue");
    const item = projectReviewItem(s);
    if (item && !handled.has(JSON.stringify([item.invoiceId, item.revision, item.key]))) {
      const existing = items.get(item.invoiceId);
      if (existing && existing.key !== item.key) throw new Error("Conflicting collection snapshots");
      items.set(item.invoiceId, item);
    }
  }
  // Resolve blockers before communications. Never sort by raw mixed-currency amounts.
  return [...items.values()].sort((a, b) => Number(a.kind !== "internal_review") - Number(b.kind !== "internal_review") || a.invoiceId.localeCompare(b.invoiceId));
}
