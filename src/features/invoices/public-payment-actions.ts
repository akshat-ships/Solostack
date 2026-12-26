"use server";

/**
 * Public (anonymous) server actions invoked from the `/i/<token>`
 * payment page.
 *
 * Two flows are supported here, gated on the freelancer's
 * `payment_method_type`:
 *
 *   - stackivo_managed: orders are created and signatures verified
 *     against the PLATFORM Razorpay account. Money lands in Stackivo,
 *     ops pays the freelancer out manually within 1-2 business days.
 *     On successful verify we mark the invoice paid AND generate the
 *     receipt synchronously, so the client sees confirmation immediately.
 *     The webhook (`/api/billing/razorpay/webhook`) acts as a redundant
 *     idempotent backstop.
 *
 *   - upi_manual: this path is NOT used to confirm payments — the
 *     freelancer marks the invoice paid manually from their dashboard.
 *     We expose `getInvoicePaymentContextAction` so the public page can
 *     render the correct panel (QR vs Razorpay button) without leaking
 *     internal user-ids.
 *
 * The deprecated per-user-Razorpay-secret flow is GONE. We never read
 * `decrypt_user_razorpay_secret(...)` here anymore.
 */

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { isValidPublicShareToken } from "@/features/share/server";
import { getClientIp, publicSignLimit } from "@/lib/rate-limit";
import {
  createPlatformInvoiceOrder,
  PlatformRazorpayError,
} from "@/features/billing/razorpay/platform-orders";
import { getUserPaymentMethod } from "@/features/billing/payment-methods";
import { PLATFORM_RAILS_ON } from "@/features/billing/platform-rails";
import { requireServerEnv } from "@/config/env";
import { loadSettlement } from "./record-payment";
import { settleGatewayPayment } from "./gateway-settlement";
import type { InvoicePaymentAttemptRow, InvoiceRow } from "@/lib/supabase/types";

export type PublicPaymentResult =
  | {
      ok: true;
      keyId: string;
      orderId: string;
      amountPaise: number;
      currency: string;
      invoiceNumber: string;
    }
  | { ok: false; error: string };

/**
 * Create a Razorpay order against the PLATFORM account for this invoice.
 * Only valid for `stackivo_managed` freelancers — UPI manual freelancers
 * never hit this path.
 *
 * Idempotency: if an outstanding `created` order exists for this invoice
 * that's still on the platform account, reuse it so a refresh of the
 * checkout modal doesn't litter Razorpay with duplicate orders.
 */
export async function createInvoicePaymentOrderAction(
  token: string,
): Promise<PublicPaymentResult> {
  if (!isValidPublicShareToken(token)) {
    return { ok: false, error: "Invalid invoice link." };
  }

  const ip = await getClientIp();
  const gate = await publicSignLimit(`pay:${ip}:${token}`);
  if (!gate.ok) return { ok: false, error: gate.message };

  const admin = getAdminSupabase();
  const { data: invoiceRow } = await admin
    .from("invoices")
    .select("*")
    .eq("public_token", token)
    .maybeSingle();
  if (!invoiceRow) return { ok: false, error: "Invoice not found." };
  const invoice = invoiceRow as unknown as InvoiceRow;

  if (invoice.status === "paid") {
    return { ok: false, error: "This invoice has already been paid." };
  }
  if (invoice.status === "cancelled") {
    return { ok: false, error: "This invoice has been cancelled." };
  }

  // Charge what is due NOW: the balance after earlier payments, minus any TDS
  // the client is expected to deduct (Track 1.2). Not the invoice total.
  const loaded = await loadSettlement(admin, invoice.id);
  if (!loaded || loaded.settlement.total <= 0) {
    return { ok: false, error: "This invoice has no amount due." };
  }
  const payable = loaded.settlement.payableNow;
  if (payable <= 0) {
    return {
      ok: false,
      error: loaded.settlement.settled
        ? "This invoice has already been paid."
        : "Nothing is left to pay online. The remaining amount is TDS for your accounts team to deposit.",
    };
  }
  const amountPaise = Math.round(payable * 100);
  const currency = invoice.currency || "INR";

  // Gate: freelancer must be on stackivo_managed.
  const method = await getUserPaymentMethod(invoice.user_id);
  if (!PLATFORM_RAILS_ON || !method || method.type !== "stackivo_managed") {
    return {
      ok: false,
      error:
        "Online card / netbanking payment isn't available for this invoice. Please use the UPI option on the invoice page.",
    };
  }

  const env = requireServerEnv();
  if (!env.razorpayKeyId) {
    return {
      ok: false,
      error: "Payments are temporarily unavailable. Please try again shortly.",
    };
  }

  // Idempotent reuse of an outstanding platform order.
  const { data: existingRow } = await admin
    .from("invoice_payment_attempts")
    .select("*")
    .eq("invoice_id", invoice.id)
    .eq("status", "created")
    .eq("payment_method", "stackivo_managed")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const existing = existingRow as InvoicePaymentAttemptRow | null;
  // Reuse only if it is for the amount due now (a part-payment changes it)
  // and that order hasn't already been paid.
  let reusable = Boolean(existing?.razorpay_order_id) && Math.round(Number(existing?.amount) * 100) === amountPaise;
  if (reusable && existing?.razorpay_order_id) {
    const { count } = await admin
      .from("invoice_payment_attempts")
      .select("id", { count: "exact", head: true })
      .eq("razorpay_order_id", existing.razorpay_order_id)
      .eq("status", "captured");
    reusable = (count ?? 0) === 0;
  }
  if (reusable && existing?.razorpay_order_id) {
    return {
      ok: true,
      keyId: env.razorpayKeyId,
      orderId: existing.razorpay_order_id,
      amountPaise,
      currency,
      invoiceNumber: invoice.invoice_number,
    };
  }

  let order;
  try {
    order = await createPlatformInvoiceOrder({
      amountPaise,
      currency,
      receipt: `inv_${invoice.invoice_number}`.slice(0, 40),
      notes: {
        invoice_id: invoice.id,
        invoice_number: invoice.invoice_number,
        user_id: invoice.user_id,
        public_token: token,
        flow: "invoice_managed",
      },
    });
  } catch (err) {
    const message =
      err instanceof PlatformRazorpayError
        ? err.message
        : "We couldn't start the payment. Please try again.";
    await admin.from("invoice_payment_attempts").insert({
      invoice_id: invoice.id,
      user_id: invoice.user_id,
      amount: payable,
      currency,
      status: "failed",
      payment_method: "stackivo_managed",
      payout_status: "not_applicable",
      error_description: message,
    } as never);
    return { ok: false, error: message };
  }

  await admin.from("invoice_payment_attempts").insert({
    invoice_id: invoice.id,
    user_id: invoice.user_id,
    razorpay_order_id: order.id,
    amount: payable,
    currency,
    status: "created",
    payment_method: "stackivo_managed",
    payout_status: "pending",
  } as never);

  return {
    ok: true,
    keyId: env.razorpayKeyId,
    orderId: order.id,
    amountPaise,
    currency,
    invoiceNumber: invoice.invoice_number,
  };
}

export type VerifyPaymentResult =
  | { ok: true; alreadyPaid: boolean }
  | { ok: false; error: string };

/**
 * Verify a Razorpay one-off payment using the PLATFORM secret.
 *
 * On success we:
 *   - Upsert the payment attempt as `captured`, leave `payout_status` as
 *     `pending` so the ops team's payout dashboard sees it.
 *   - Flip the invoice to `paid` + stamp payment metadata.
 *   - Generate the receipt row (idempotent — keyed on payment_id).
 *   - Fire the receipt email to the client.
 *
 * The webhook handles the same state transition idempotently; this path
 * exists so the payer gets immediate confirmation in the UI.
 */
export async function verifyInvoicePaymentAction(input: {
  token: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): Promise<VerifyPaymentResult> {
  if (!isValidPublicShareToken(input.token)) {
    return { ok: false, error: "Invalid invoice link." };
  }
  const ip = await getClientIp();
  const gate = await publicSignLimit(`pay-verify:${ip}:${input.token}`);
  if (!gate.ok) return { ok: false, error: gate.message };

  const admin = getAdminSupabase();
  const { data: invoiceRow } = await admin
    .from("invoices")
    .select("*")
    .eq("public_token", input.token)
    .maybeSingle();
  if (!invoiceRow) return { ok: false, error: "Invoice not found." };
  const invoice = invoiceRow as unknown as InvoiceRow;

  if (invoice.status === "paid") {
    return { ok: true, alreadyPaid: true };
  }

  const env = requireServerEnv();
  if (!env.razorpayKeySecret) {
    return {
      ok: false,
      error: "Payment verification is unavailable right now.",
    };
  }

  const { data: attemptRow } = await admin
    .from("invoice_payment_attempts")
    .select("invoice_id, amount, currency, status, payment_method")
    .eq("invoice_id", invoice.id)
    .eq("razorpay_order_id", input.razorpayOrderId)
    .eq("payment_method", "stackivo_managed")
    .maybeSingle();
  const attempt =
    attemptRow as
      | {
          invoice_id: string;
          amount: number | string | null;
          currency: string | null;
          status: string | null;
          payment_method: string | null;
        }
      | null;
  if (!attempt) {
    return { ok: false, error: "Payment order does not match this invoice." };
  }
  // The order amount was fixed server-side when the order was created, and
  // the signature below binds this payment to that order, so the attempt's
  // amount is what was captured.
  const attemptAmount = Number(attempt.amount);
  if (
    !Number.isFinite(attemptAmount) ||
    attemptAmount <= 0 ||
    (attempt.currency || "INR").toUpperCase() !== (invoice.currency || "INR").toUpperCase()
  ) {
    return { ok: false, error: "Payment order does not match this invoice." };
  }

  // HMAC verify with PLATFORM secret -----------------------------------
  const expected = crypto
    .createHmac("sha256", env.razorpayKeySecret)
    .update(`${input.razorpayOrderId}|${input.razorpayPaymentId}`)
    .digest("hex");
  if (expected.length !== input.razorpaySignature.length) {
    return { ok: false, error: "Invalid payment signature." };
  }
  const ok = crypto.timingSafeEqual(
    Buffer.from(expected, "hex"),
    Buffer.from(input.razorpaySignature, "hex"),
  );
  if (!ok) {
    return { ok: false, error: "Invalid payment signature." };
  }

  // Ledger + status + receipt + notifications (shared with the webhook) --
  const now = new Date().toISOString();
  const settled = await settleGatewayPayment({
    invoiceId: invoice.id,
    paymentId: input.razorpayPaymentId,
    amountPaise: Math.round(attemptAmount * 100),
    currency: invoice.currency,
    paidAt: now,
    via: "stackivo_managed",
    origin: "checkout_verify",
    orderId: input.razorpayOrderId,
  });
  if (!settled.ok) {
    return { ok: false, error: "Could not record the payment. Please contact the sender." };
  }

  await admin
    .from("invoice_payment_attempts")
    .upsert(
      {
        invoice_id: invoice.id,
        user_id: invoice.user_id,
        razorpay_order_id: input.razorpayOrderId,
        razorpay_payment_id: input.razorpayPaymentId,
        amount: attemptAmount,
        currency: invoice.currency,
        status: "captured",
        payment_method: "stackivo_managed",
        payout_status: "pending",
      } as never,
      { onConflict: "razorpay_payment_id" },
    );

  if (settled.duplicate) return { ok: true, alreadyPaid: true };

  revalidatePath("/dashboard/invoices");
  revalidatePath(`/dashboard/invoices/${invoice.id}`);

  return { ok: true, alreadyPaid: false };
}
