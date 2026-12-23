/**
 * Zod schemas for the persistent client CRUD surface.
 *
 * Kept separate from older UI form schemas so the
 * GST-aware shape can evolve independently. Onboarding's "first client"
 * step has its own schema in `@/features/onboarding/schemas`.
 */

import { z } from "zod";
import { coerceFormValues } from "@/lib/form";
import { isValidGstin } from "@/features/gst/validation";
import { isValidStateCode } from "@/features/gst/state-codes";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v && v.length > 0 ? v : undefined));

const optionalEmail = z
  .string()
  .trim()
  .email("Enter a valid email")
  .optional()
  .or(z.literal(""))
  .transform((v) => (v ? v : undefined));

const stateCodeSchema = z.string().trim().refine(isValidStateCode, "Pick a valid Indian state");

const gstinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine(isValidGstin, "Enter a valid 15-character GSTIN");

const billingAddressSchema = z
  .string()
  .trim()
  .min(1, "Billing address is required")
  .max(300, "Address is too long");

// ISO-2 country code; defaults to IN. Currency ISO-4217; defaults to INR.
const countrySchema = z
  .string()
  .trim()
  .optional()
  .transform((v) => {
    const c = (v ?? "").toUpperCase();
    return c.length === 2 ? c : "IN";
  });
const currencySchema = z
  .string()
  .trim()
  .optional()
  .transform((v) => {
    const c = (v ?? "").toUpperCase();
    return c.length >= 3 ? c.slice(0, 3) : "INR";
  });

/**
 * TDS the client deducts from payments (Track 1.2). Off by default; ignored
 * for foreign clients. Rate override is for clients with a lower-deduction
 * certificate or who tell you a different rate.
 */
const tdsShape = {
  tdsApplicable: z.boolean().default(false),
  tdsKind: z.enum(["professional", "technical"]).default("professional"),
  tdsRateOverride: z.coerce
    .number()
    .min(0, "Rate can't be negative")
    .max(100, "Rate can't exceed 100%")
    .optional(),
  /** Stop automatic payment reminders to this client (Track 2.2). */
  remindersPaused: z.boolean().default(false),
};

/**
 * Discriminated by `gstRegistered` so the resolver can require GSTIN +
 * billing address only on the GST branch.
 */
export const clientCrudSchema = z
  .discriminatedUnion("gstRegistered", [
    z.object({
      gstRegistered: z.literal(false),
      fullName: z.string().trim().min(1, "Client name is required").max(120, "Name is too long"),
      businessName: optionalText(120),
      email: optionalEmail,
      phone: optionalText(20),
      country: countrySchema,
      currency: currencySchema,
      locale: optionalText(20),
      // The country check below makes the state mandatory for domestic clients.
      stateCode: optionalText(2),
      // Optional for unregistered clients — it was the one required field that
      // stopped a first invoice. Rule 46's ₹50k case is checked at send time.
      billingAddress: optionalText(300),
      notes: optionalText(500),
      gstin: z.literal("").optional(),
      ...tdsShape,
    }),
    z.object({
      gstRegistered: z.literal(true),
      fullName: z.string().trim().min(1, "Client name is required").max(120, "Name is too long"),
      businessName: optionalText(120),
      email: optionalEmail,
      phone: optionalText(20),
      country: countrySchema,
      currency: currencySchema,
      locale: optionalText(20),
      stateCode: stateCodeSchema,
      billingAddress: billingAddressSchema,
      notes: optionalText(500),
      gstin: gstinSchema,
      ...tdsShape,
    }),
  ])
  .superRefine((client, ctx) => {
    if (client.country === "IN" && !client.gstRegistered && !isValidStateCode(client.stateCode ?? "")) {
      ctx.addIssue({ code: "custom", path: ["stateCode"], message: "Choose the client’s state." });
    }
    if (client.gstRegistered && client.country !== "IN") {
      ctx.addIssue({
        code: "custom",
        path: ["country"],
        message: "Check the client’s country and registration.",
      });
    } else if (client.gstRegistered && client.gstin.slice(0, 2) !== client.stateCode) {
      ctx.addIssue({
        code: "custom",
        path: ["stateCode"],
        message: "Choose the state shown in the GSTIN.",
      });
    }
  });

export type ClientCrudInput = z.infer<typeof clientCrudSchema>;

export const clientIdSchema = z.string().uuid("Invalid client id");

export function parseClientForm(formData: FormData) {
  return clientCrudSchema.safeParse(
    coerceFormValues({
      gstRegistered: formData.get("gstRegistered") === "true",
      fullName: formData.get("fullName"),
      businessName: formData.get("businessName"),
      email: formData.get("email"),
      phone: formData.get("phone"),
      country: formData.get("country") ?? undefined,
      currency: formData.get("currency") ?? undefined,
      locale: formData.get("locale") ?? undefined,
      stateCode: formData.get("stateCode") ?? "",
      billingAddress: formData.get("billingAddress") ?? "",
      notes: formData.get("notes"),
      gstin: formData.get("gstin") ?? "",
      tdsApplicable: formData.get("tdsApplicable") === "true",
      tdsKind: formData.get("tdsKind") || undefined,
      tdsRateOverride: formData.get("tdsRateOverride") || undefined,
      remindersPaused: formData.get("remindersPaused") === "true",
    }),
  );
}
