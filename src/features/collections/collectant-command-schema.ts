import { historyEntries } from "./collectant-conversation";
import { z } from "zod";
import { COLLECTANT_CURRENCIES } from "./collectant-workflow";

export const COLLECTANT_HISTORY_LIMIT = 1000;
const identifier = z.string().trim().min(1).max(160);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => {
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
});
const currency = z.enum(COLLECTANT_CURRENCIES);
const amountMinor = z.number().int().positive().max(100_000_000_000);
const blocker = z.enum(["unknown", "missing_document", "approval_pending", "cash_shortfall", "agency_dependency", "unresponsive"]);
const common = { expectedRevision: z.number().int().min(1).max(COLLECTANT_HISTORY_LIMIT - 1), reference: z.string().trim().min(1).max(500) };

export const collectantIntakeSchema = z.object({ payer: identifier, payerRoot: identifier.optional(), reference: identifier, currency, dueDate: day, cashDueMinor: amountMinor, blocker,
  payerEvidence: common.reference.optional(),
  initialContact: z.object({ status: z.enum(["authorized", "objected"]), reference: common.reference }).strict().optional(),
  initialRefusal: z.object({ amountMinor, reference: common.reference }).strict().optional(),
}).strict();

/** These are operator attestations, never model tool definitions. The strict
 * schemas reject actor, workspace, observed balance, timestamps and approval
 * action supplied by the caller. */
const mailKey = z.string().regex(/^[a-f0-9]{64}$/);
const reply = { replyTo: z.number().int().positive().optional() };
export const collectantCommandSchema = z.discriminatedUnion("type", [
  z.object({ ...common, type: z.literal("mail_sync"), items: z.array(z.object({
    key: mailKey, receivedAt: z.string().datetime(), delivery: z.number().int().positive().nullable(),
  }).strict()).min(1).max(100) }).strict(),
  z.object({ ...common, ...reply, type: z.literal("history"), entries: historyEntries, mailKey: mailKey.optional() }).strict(),
  z.object({ ...common, type: z.literal("evidence"), kind: z.enum(["agreement", "delivery", "obligor"]) }).strict(),
  z.object({ ...common, ...reply, type: z.literal("contact"), status: z.enum(["unknown", "authorized", "objected"]) }).strict(),
  z.object({ ...common, ...reply, type: z.literal("blocker"), blocker }).strict(),
  z.object({ ...common, ...reply, type: z.literal("claim"), status: z.enum(["reported", "resolved_no_payment"]) }).strict(),
  z.object({ ...common, ...reply, type: z.literal("upstream_claim") }).strict(),
  z.object({ ...common, type: z.literal("receipt"), amountMinor, currency }).strict(),
  z.object({ ...common, ...reply, type: z.literal("promise"), amountMinor, date: day }).strict(),
  z.object({ ...common, type: z.literal("reconcile_commitment") }).strict(),
  z.object({ ...common, ...reply, type: z.literal("dispute"), open: z.boolean() }).strict(),
  z.object({ ...common, type: z.literal("pause"), paused: z.boolean() }).strict(),
  z.object({ ...common, ...reply, type: z.literal("refusal"), amountMinor }).strict(),
  z.object({ ...common, ...reply, type: z.literal("resolve_refusal") }).strict(),
  z.object({ ...common, type: z.literal("refer"), owner: identifier, reviewOn: day }).strict(),
  z.object({ ...common, type: z.literal("referral_update"), status: z.enum(["pending", "accepted"]), reviewOn: day }).strict(),
  z.object({ ...common, type: z.literal("decline_referral") }).strict(),
  z.object({ ...common, type: z.literal("end_referral") }).strict(),
  z.object({ ...common, type: z.literal("email_outcome"), status: z.enum(["delivered", "bounced"]),
    occurredAt: z.string().datetime(), copyVersion: z.number().int().positive(), sourceVersion: z.number().int().positive(),
    proposalKey: z.string().regex(/^[a-f0-9]{64}$/), contentHash: z.string().regex(/^[a-f0-9]{64}$/), route: identifier }).strict(),
  z.object({ ...common, type: z.literal("approve") }).strict(),
  z.object({ ...common, type: z.literal("complete") }).strict(),
  z.object({ ...common, type: z.literal("close"), reason: z.enum(["withdrawn", "referred", "unresolved"]) }).strict(),
]);

export const collectantRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("enroll"), caseId: identifier, requestId: identifier, intake: collectantIntakeSchema }).strict(),
  z.object({ kind: z.literal("command"), caseId: identifier, requestId: identifier, command: collectantCommandSchema }).strict(),
]);

const storedCommon = { schemaVersion: z.literal(1), policyVersion: z.union([z.literal(1), z.literal(2)]), organizationId: identifier, caseId: identifier, requestId: identifier, actorId: identifier, on: day, revision: z.number().int().min(1).max(COLLECTANT_HISTORY_LIMIT) };
/** Storage boundary: metadata is supplied by the trusted application service. */
export const collectantEventSchema = z.discriminatedUnion("kind", [
  z.object({ ...storedCommon, kind: z.literal("enroll"), intake: collectantIntakeSchema }).strict(),
  z.object({ ...storedCommon, kind: z.literal("command"), command: collectantCommandSchema }).strict(),
]);

export type CollectantRequest = z.infer<typeof collectantRequestSchema>;
export type CollectantEvent = z.infer<typeof collectantEventSchema>;
