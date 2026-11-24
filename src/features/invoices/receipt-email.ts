import "server-only";

/**
 * Post-payment receipt email.
 *
 * SECURITY: this lives in a server-only module on purpose. It previously sat
 * in `delivery.ts` ("use server"), which made it a public server action: any
 * visitor could pass any invoice id + any email address and have the invoice
 * and receipt PDFs mailed to themselves (and use it as a spam relay under the
 * freelancer's brand). Only trusted server code may call it — the Razorpay
 * webhook, the public payment verify flow (with the gateway-reported payer
 * email) and manual payment recording.
 */

import { getAdminSupabase } from "@/lib/supabase/admin";
import {
  buildInvoicePdfDataByToken,
  buildReceiptPdfDataByToken,
} from "@/features/documents/builders";
import { renderPdfToBuffer } from "@/features/documents/pdf/render";
import { InvoicePdf } from "@/features/documents/pdf/invoice-pdf";
import { ReceiptPdf } from "@/features/documents/pdf/receipt-pdf";
import { buildEmailBrand, renderInvoicePaidEmail } from "@/features/email/templates";
import { dispatchDelivery, pdfAttachment } from "@/features/email/send";
import { getEmailSender } from "@/features/email/senders";
import { resolveEmailLogoUrl } from "@/features/email/logo";
import { formatCurrencyAmount } from "@/lib/format";
import type { ActionResult } from "./delivery";

/**
 * Send a thank-you receipt email to the client AFTER a payment has been
 * captured. Called from the Razorpay invoice-payment webhook handler.
 *
 * Idempotency: the underlying `dispatchDelivery` is keyed on
 * `idempotencyKey` so concurrent webhook retries cannot duplicate the
 * receipt.
 */
export async function sendInvoiceReceipt(input: {
  invoiceId: string;
  toEmail: string;
  toName?: string | null;
}): Promise<ActionResult<{ logId: string | null }>> {
  // Use the admin client throughout — this action is called from both
  // authenticated paths AND the anonymous post-payment verify flow, where
  // there's no user session. Admin reads bypass RLS safely; we never let
  // user input into table writes here.
  const admin = getAdminSupabase();

  const { data: invoiceRow } = await admin
    .from("invoices")
    .select("id, user_id, public_token, invoice_number, currency, total_amount")
    .eq("id", input.invoiceId)
    .maybeSingle();
  const invoice = invoiceRow as
    | {
        id: string;
        user_id: string | null;
        public_token: string | null;
        invoice_number: string;
        currency: string;
        total_amount: number;
      }
    | null;
  if (!invoice || !invoice.user_id || !invoice.public_token) {
    return { ok: false, error: "Invoice not found or not shareable." };
  }

  const pdfData = await buildInvoicePdfDataByToken(invoice.public_token);
  if (!pdfData) return { ok: false, error: "Could not render invoice." };
  const pdfBuffer = await renderPdfToBuffer(InvoicePdf({ data: pdfData }));

  // Prefer the new receipt PDF (when one exists for this invoice). If the
  // payment is logged but the receipt row was never written for some
  // reason, we fall back to attaching the invoice PDF with a "paid" stamp.
  const receiptData = await buildReceiptPdfDataByToken(invoice.public_token);
  const receiptPdfBuffer = receiptData
    ? await renderPdfToBuffer(ReceiptPdf({ data: receiptData }))
    : null;

  const { data: profile } = await admin
    .from("user_profiles")
    .select(
      "business_name, legal_name, full_name, email, brand_color, logo_url, business_email, business_phone, website",
    )
    .eq("id", invoice.user_id)
    .maybeSingle();
  const p = profile as
    | {
        business_name?: string | null;
        legal_name?: string | null;
        full_name?: string | null;
        email?: string | null;
        brand_color?: string | null;
        logo_url?: string | null;
        business_email?: string | null;
        business_phone?: string | null;
        website?: string | null;
      }
    | null;
  const senderName =
    p?.business_name ?? p?.legal_name ?? p?.full_name ?? "Stackivo";

  const emailBrand = buildEmailBrand({
    businessName: p?.business_name ?? null,
    legalName: p?.legal_name ?? null,
    fullName: p?.full_name ?? null,
    brandColor: pdfData.brandColor,
    logoUrl: await resolveEmailLogoUrl(p?.logo_url, admin),
    businessEmail: p?.business_email ?? null,
    businessPhone: p?.business_phone ?? null,
    email: p?.email ?? null,
    website: p?.website ?? null,
  });

  const invoiceTotal = Number(invoice.total_amount) || 0;
  const amountFormatted = formatCurrencyAmount(invoiceTotal, invoice.currency);

  const rendered = renderInvoicePaidEmail({
    invoiceNumber: invoice.invoice_number,
    amountFormatted,
    clientName: input.toName ?? "there",
    senderName,
    senderEmail: getEmailSender("billing").email,
    receiptNumber: receiptData?.receiptNumber,
    paymentMethod:
      receiptData?.paymentMethod === "stackivo_managed"
        ? "Razorpay Checkout"
        : receiptData?.paymentMethod === "upi_smart"
          ? "UPI (Smart Collect)"
          : receiptData?.paymentMethod === "upi_manual"
            ? "UPI"
            : receiptData?.paymentMethod,
    paidAtFormatted: receiptData
      ? new Date(receiptData.paidAt).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : undefined,
    reference: receiptData?.reference ?? undefined,
    brand: emailBrand,
  });

  const dispatch = await dispatchDelivery({
    userId: invoice.user_id,
    kind: "invoice_paid",
    entityType: "invoice",
    senderType: "billing",
    entityId: invoice.id,
    to: { email: input.toEmail, name: input.toName ?? undefined },
    replyTo: p?.email ? { email: p.email, name: senderName } : undefined,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    attachments: receiptPdfBuffer && receiptData
      ? [
          pdfAttachment(
            `receipt-${receiptData.receiptNumber}.pdf`,
            receiptPdfBuffer,
          ),
          pdfAttachment(`invoice-${invoice.invoice_number}.pdf`, pdfBuffer),
        ]
      : [pdfAttachment(`invoice-${invoice.invoice_number}.pdf`, pdfBuffer)],
    metadata: { invoiceId: invoice.id, receipt: true },
    tags: ["invoice_receipt", "billing"],
    idempotencyKey: `invoice-receipt:${invoice.id}`,
  });

  if (!dispatch.ok) {
    return {
      ok: false,
      error: `Receipt email failed: ${dispatch.error}.`,
    };
  }
  return {
    ok: true,
    data: { logId: dispatch.logId },
    message: "Receipt emailed.",
  };
}
