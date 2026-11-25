import "server-only";

/**
 * Email an invoice to its client without a signed-in user (Track 2.4) —
 * e.g. the deposit invoice raised when a client accepts a proposal. Same
 * email and PDF as "Send invoice"; uses the service-role client.
 */

import { getAdminSupabase } from "@/lib/supabase/admin";
import { buildInvoicePdfDataByToken } from "@/features/documents/builders";
import { renderPdfToBuffer } from "@/features/documents/pdf/render";
import { InvoicePdf } from "@/features/documents/pdf/invoice-pdf";
import { buildEmailBrand, renderInvoiceSentEmail } from "@/features/email/templates";
import { dispatchDelivery, pdfAttachment } from "@/features/email/send";
import { getEmailSender } from "@/features/email/senders";
import { resolveEmailLogoUrl } from "@/features/email/logo";
import { ensureInvoicePublicToken } from "@/features/share/server";
import { getInvoiceShareUrl } from "@/features/documents/urls";
import { formatCurrencyAmount } from "@/lib/format";

export async function emailInvoiceAsService(args: {
  invoiceId: string;
  message?: string | null;
  idempotencyKey: string;
}): Promise<{ ok: boolean; token: string | null; error?: string }> {
  const admin = getAdminSupabase();
  const token = await ensureInvoicePublicToken(args.invoiceId);
  if (!token) return { ok: false, token: null, error: "Could not create the invoice link." };

  const { data: inv } = await admin
    .from("invoices")
    .select("id, user_id, client_id, invoice_number, due_date, total_amount, currency")
    .eq("id", args.invoiceId)
    .maybeSingle();
  const invoice = inv as {
    id: string;
    user_id: string;
    client_id: string | null;
    invoice_number: string;
    due_date: string;
    total_amount: number;
    currency: string;
  } | null;
  if (!invoice?.client_id) return { ok: false, token, error: "Invoice has no client." };

  const [{ data: clientRow }, { data: profileRow }] = await Promise.all([
    admin.from("clients").select("email, full_name").eq("id", invoice.client_id).maybeSingle(),
    admin
      .from("user_profiles")
      .select("business_name, legal_name, full_name, email, logo_url, business_email, business_phone, website")
      .eq("id", invoice.user_id)
      .maybeSingle(),
  ]);
  const client = clientRow as { email?: string | null; full_name?: string | null } | null;
  if (!client?.email) return { ok: false, token, error: "Client has no email." };
  const p = profileRow as Record<string, string | null> | null;
  const senderName = p?.business_name ?? p?.legal_name ?? p?.full_name ?? "Stackivo";

  const pdfData = await buildInvoicePdfDataByToken(token);
  const attachments = pdfData
    ? [pdfAttachment(`invoice-${invoice.invoice_number}.pdf`, await renderPdfToBuffer(InvoicePdf({ data: pdfData })))]
    : undefined;

  const publicUrl = getInvoiceShareUrl(token);
  const rendered = renderInvoiceSentEmail({
    invoiceNumber: invoice.invoice_number,
    amountFormatted: formatCurrencyAmount(Number(invoice.total_amount), invoice.currency),
    dueDate: invoice.due_date,
    clientName: client.full_name ?? "there",
    senderName,
    senderEmail: getEmailSender("billing").email,
    message: args.message ?? null,
    publicUrl,
    brand: buildEmailBrand({
      businessName: p?.business_name ?? null,
      legalName: p?.legal_name ?? null,
      fullName: p?.full_name ?? null,
      brandColor: pdfData?.brandColor ?? null,
      logoUrl: await resolveEmailLogoUrl(p?.logo_url, admin),
      businessEmail: p?.business_email ?? null,
      businessPhone: p?.business_phone ?? null,
      email: p?.email ?? null,
      website: p?.website ?? null,
    }),
  });

  const dispatch = await dispatchDelivery({
    userId: invoice.user_id,
    kind: "invoice_sent",
    entityType: "invoice",
    senderType: "billing",
    entityId: invoice.id,
    to: { email: client.email, name: client.full_name ?? undefined },
    replyTo: p?.email ? { email: p.email, name: senderName } : undefined,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    attachments,
    metadata: { invoiceId: invoice.id, total: Number(invoice.total_amount), currency: invoice.currency, publicUrl },
    tags: ["invoice_sent", "billing"],
    idempotencyKey: args.idempotencyKey,
  });
  return dispatch.ok ? { ok: true, token } : { ok: false, token, error: dispatch.error };
}
