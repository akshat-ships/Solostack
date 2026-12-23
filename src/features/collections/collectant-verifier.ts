import { z } from "zod";
import { COLLECTANT_CURRENCIES } from "./collectant-workflow";

const id = z.string().trim().min(1).max(160);
const money = z.number().int().min(1).max(100_000_000_000);
const currency = z.enum(COLLECTANT_CURRENCIES);
const instant = z.string().datetime().refine((s) => Number.isFinite(Date.parse(s)));
const caseSchema = z.object({ organizationId: id, caseId: id, revision: z.number().int().positive(), payerId: id, invoiceReference: id, currency, remainingMinor: money, enrolledAt: instant }).strict();
const claimSchema = z.object({ organizationId: id, caseId: id, claimId: id, amountMinor: money, currency, transferReference: id.nullable() }).strict();
const creditSchema = z.object({ organizationId: id, creditId: id, accountId: id, transferReference: id.nullable(), payerId: id.nullable(), invoiceReference: id.nullable(), amountMinor: money, currency, postedAt: instant, source: z.enum(["bank_import", "native_ledger", "payer_claim", "operator_attested"]), status: z.enum(["posted", "pending", "reversed"]) }).strict();
const allocationSchema = z.object({ organizationId: id, accountId: id, transferReference: id, caseId: id, amountMinor: money, currency }).strict();
export type VerifierCase = z.infer<typeof caseSchema>;
export type VerifierClaim = z.infer<typeof claimSchema>;
export type VerifierCredit = z.infer<typeof creditSchema>;
export type VerifierAllocation = z.infer<typeof allocationSchema>;
const requestSchema = z.object({ targetCase: caseSchema, otherCases: z.array(caseSchema).max(500), claim: claimSchema.nullable(), credits: z.array(creditSchema).max(500), existingAllocations: z.array(allocationSchema).max(1000), asOf: instant }).strict();
const key = (accountId: string, reference: string) => JSON.stringify([accountId, reference]);
type MatchReason = "no_posted_bank_credit" | "claim_currency_mismatch" | "ambiguous_credit" | "ambiguous_case" | "already_allocated" | "duplicate_transfer" | "historical_credit" | "currency_mismatch" | "amount_mismatch" | "insufficient_identity" | "overpayment" | "conflicting_identity";

/** Deterministic, conservative external credit match proposal. All source
 * metadata, full competing case set and allocation registry must be loaded by
 * a trusted scoped repository. A bank import is not independently verified
 * here; no matching result creates a receipt, allocation or ledger write. */
export function assessVerifier(raw: unknown) {
  const input = requestSchema.parse(raw);
  const target = input.targetCase;
  const allCases = [target, ...input.otherCases];
  const org = target.organizationId;
  if ([...allCases, ...input.credits, ...input.existingAllocations, ...(input.claim ? [input.claim] : [])].some((r) => r.organizationId !== org) || (input.claim && input.claim.caseId !== target.caseId) || new Set(allCases.map((c) => c.caseId)).size !== allCases.length || new Set(input.credits.map((c) => c.creditId)).size !== input.credits.length) throw new Error("Invalid verifier scope or identity");
  const base = { caseId: target.caseId, revision: target.revision, independentlyVerified: false as const, executionAuthorized: false as const };
  const hold = (reason: MatchReason, creditIds: string[] = []) => ({ ...base, status: "review" as const, reason, creditIds: [...creditIds].sort() });
  if (input.claim?.currency && input.claim.currency !== target.currency) return hold("claim_currency_mismatch");
  // An explicit claim transfer reference narrows the candidate set; without it
  // require both payer ID and invoice reference, never amount alone.
  const claimRef = input.claim?.transferReference;
  const relevant = input.credits.filter((c) => claimRef ? c.transferReference === claimRef : c.payerId === target.payerId && c.invoiceReference === target.invoiceReference);
  const posted = relevant.filter((c) => c.source === "bank_import" && c.status === "posted");
  if (!posted.length) return hold(relevant.length ? "no_posted_bank_credit" : "insufficient_identity", relevant.map((c) => c.creditId));
  if (posted.length !== 1) return hold("ambiguous_credit", posted.map((c) => c.creditId));
  const credit = posted[0]!;
  const ids = [credit.creditId];
  if (!credit.transferReference) return hold("insufficient_identity", ids);
  const transferKey = key(credit.accountId, credit.transferReference);
  // Re-imports, conflicting rows or reversals sharing one transfer require
  // review, regardless of whether the duplicate itself was a candidate.
  if (input.credits.filter((c) => c.accountId === credit.accountId && c.transferReference === credit.transferReference).length !== 1) return hold("duplicate_transfer", ids);
  if (input.existingAllocations.some((a) => key(a.accountId, a.transferReference) === transferKey)) return hold("already_allocated", ids);
  // Actual bank posting time, not the time the statement was imported.
  if (Date.parse(credit.postedAt) <= Date.parse(target.enrolledAt) || Date.parse(credit.postedAt) > Date.parse(input.asOf)) return hold("historical_credit", ids);
  if (credit.currency !== target.currency) return hold("currency_mismatch", ids);
  if ((credit.payerId && credit.payerId !== target.payerId) || (credit.invoiceReference && credit.invoiceReference !== target.invoiceReference)) return hold("conflicting_identity", ids);
  // A claimed reference alone cannot select between cases or replace payer
  // identity. Require exact payer and invoice metadata as corroboration.
  if (credit.payerId !== target.payerId || credit.invoiceReference !== target.invoiceReference) return hold("insufficient_identity", ids);
  if (allCases.filter((c) => c.payerId === credit.payerId && c.invoiceReference === credit.invoiceReference).length !== 1) return hold("ambiguous_case", ids);
  if (input.claim && credit.amountMinor !== input.claim.amountMinor) return hold("amount_mismatch", ids);
  if (credit.amountMinor > target.remainingMinor) return hold("overpayment", ids);
  return { ...base, status: "match_proposed" as const, creditId: credit.creditId, accountId: credit.accountId, transferReference: credit.transferReference, amountMinor: credit.amountMinor, currency: credit.currency, remainingAfterMinor: target.remainingMinor - credit.amountMinor, allocationKind: credit.amountMinor === target.remainingMinor ? "full" as const : "partial" as const, claimId: input.claim?.claimId ?? null, provenance: "bank_import_candidate" as const };
}
