/**
 * Track 4.2: actions Ivo can PREPARE on Tracks 1–3 records. Pure types.
 * Nothing runs until the user approves the exact card returned by
 * prepareMoneyActionAction.
 */

import { z } from "zod";

export const MONEY_ACTIONS = [
  "payment_claim.confirm",
  "payment_claim.reject",
  "milestone.invoice",
  "invoice.reminders_pause",
  "invoice.reminders_resume",
  "client.reminders_pause",
  "client.reminders_resume",
  "credit_note.issue",
  "invoice.whatsapp_reminder",
] as const;
export type MoneyAction = (typeof MONEY_ACTIONS)[number];

export const CREDIT_REASONS = ["deficiency", "post_sale_discount", "rate_correction", "cancellation", "return", "other"] as const;

export const moneyActionParamsSchema = z
  .object({
    reason: z.string().trim().max(300).optional(),
    creditMode: z.enum(["full", "partial"]).optional(),
    creditTaxableAmount: z.number().positive().max(1e12).optional(),
    creditReason: z.enum(CREDIT_REASONS).optional(),
  })
  .default({});
export type MoneyActionParams = z.infer<typeof moneyActionParamsSchema>;

export const moneyActionRequestSchema = z.object({
  action: z.enum(MONEY_ACTIONS),
  entityId: z.string().uuid(),
  params: moneyActionParamsSchema,
});
export type MoneyActionRequest = z.infer<typeof moneyActionRequestSchema>;

/** The approval card. Everything the user agrees to is on it. */
export interface MoneyActionCard {
  approvalId: string;
  action: MoneyAction;
  entityId: string;
  params: MoneyActionParams;
  title: string;
  lines: string[];
  /** One plain sentence on what happens when approved. */
  effect: string;
  confirmLabel: string;
  tone: "money" | "client" | "neutral";
  href: string | null;
}
