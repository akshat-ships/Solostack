import { isCurrentUserPaymentReady } from "@/features/billing/payment-ready";
import * as React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Download,
  Pencil,
  FileText,
  Send,
  Eye,
  CheckCircle2,
  Clock,
  Plus,
  CreditCard,
  Sparkles,
  MailWarning,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatMoney } from "@/lib/format";
import { getInvoice, listInvoicePayments, type InvoicePaymentRecord } from "@/features/invoices/server";
import { getClient } from "@/features/clients/server";
import { getClientDisplayName } from "@/features/clients/utils";
import { computeSettlement } from "@/features/invoices/settlement";
import { TdsCertificateCard } from "@/features/compliance/tds/components/tds-certificate-card";
import { MsmeClaimCard } from "@/features/compliance/msme/components/msme-claim-card";
import { getMsmeInvoiceView } from "@/features/compliance/msme/server";
import { CreditNotesCard } from "@/features/compliance/credit-notes/components/credit-notes-card";
import { listCreditNotesForInvoice } from "@/features/compliance/credit-notes/server";
import { istDateOf } from "@/features/compliance/msme/claim";
import { checkInvoiceById } from "@/features/compliance/check/server";
import { PaymentClaimsCard } from "@/features/invoices/payment-claims/components/payment-claims-card";
import { listClaimsForInvoice } from "@/features/invoices/payment-claims/server";
import { InvoiceRemindersCard } from "@/features/invoices/reminders/components/invoice-reminders-card";
import { getReminderView } from "@/features/invoices/reminders/server";
import { getCurrentOrgRole, isReadOnlyRole } from "@/features/organizations/server-context";
import { InvoiceStatusBadge } from "@/features/invoices/components/invoice-status-badge";
import { MarkPaidManuallyDialog } from "@/features/invoices/components/mark-paid-manually-dialog";
import { InvoiceShareButtons } from "@/features/invoices/components/invoice-share-buttons";
import { SendInvoiceButton } from "@/features/invoices/components/send-invoice-button";
import { DuplicateInvoiceButton } from "@/features/invoices/components/duplicate-invoice-button";
import { CancelInvoiceButton } from "@/features/invoices/components/cancel-invoice-button";
import { listActivity, type ActivityRecord } from "@/features/activity/server";
import { friendlyEmailError } from "@/features/email/friendly-error";
import {
  IvoContextActions,
  type IvoContextAction,
} from "@/features/ai-workflows/components/ivo-context-actions";
import { getClientBehaviorInsights, type ClientInsightTone } from "@/features/clients/insights";

/** Tone → chip styling for the ambient client-behaviour insights. */
const INSIGHT_TONE_STYLES: Record<ClientInsightTone, string> = {
  positive: "border-success-subtle bg-success-subtle text-success-strong",
  info: "border-primary/20 bg-primary/5 text-foreground/80",
  warning: "border-warning-subtle bg-warning-subtle text-warning-strong",
  danger: "border-destructive/30 bg-destructive/10 text-destructive",
};

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await getInvoice(id);
  return { title: result ? `Invoice ${result.invoice.invoiceNumber}` : "Invoice" };
}

import { InternationalComplianceNote } from "@/features/invoices/components/international-compliance-note";

export default async function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await getInvoice(id);
  if (!result) notFound();
  const { invoice, items } = result;
  const cur = (invoice as { currency?: string }).currency ?? "INR";
  const isExport =
    (invoice as { isExport?: boolean; is_export?: boolean }).isExport ??
    (invoice as { is_export?: boolean }).is_export ??
    false;
  const [client, activities, payments, insights] = await Promise.all([
    invoice.clientId ? getClient(invoice.clientId) : Promise.resolve(null),
    listActivity({ entityType: "invoice", entityId: id, limit: 20 }),
    listInvoicePayments(id),
    invoice.clientId ? getClientBehaviorInsights(invoice.clientId).catch(() => []) : Promise.resolve([]),
  ]);
  // Settlement from the ledger: cash + TDS the client deducted (Track 1.2).
  const settlement = computeSettlement({
    total: Number(invoice.totalAmount),
    payments: payments.map((p) => ({ amount: p.amount, tdsAmount: p.tdsAmount })),
    tdsApplicable: invoice.tdsApplicable,
    tdsExpected: invoice.tdsExpectedAmount,
    credited: invoice.creditedAmount,
  });
  const paidAmount = settlement.cashReceived;
  const tdsDeducted = settlement.tdsRecorded;
  const balanceDue = settlement.balance;
  const hasTds = invoice.tdsApplicable || tdsDeducted > 0;
  const [msme, creditNotes, complianceIssues, claims] = await Promise.all([
    getMsmeInvoiceView(invoice, payments),
    listCreditNotesForInvoice(invoice.id),
    checkInvoiceById(invoice.id).then((r) => r ?? []),
    listClaimsForInvoice(invoice.id),
  ]);
  const complianceErrors = complianceIssues.filter((i) => i.severity === "error");
  // Status says "sent" even when the email bounced off the provider (issuing
  // and emailing are separate). Surface the last email failure plainly.
  const lastDelivery = activities.find(
    (a) => a.kind === "invoice_sent" || a.kind === "invoice_delivery_failed",
  );
  const emailFailed = lastDelivery?.kind === "invoice_delivery_failed" && invoice.status !== "paid";
  const paymentReady = invoice.status === "draft" ? await isCurrentUserPaymentReady() : true;
  const reminderView = await getReminderView({
    invoice,
    client: client
      ? {
          id: client.id,
          email: client.email,
          phone: client.phone,
          remindersPaused: client.remindersPaused,
          name: client.fullName,
        }
      : null,
    payableNow: settlement.payableNow,
    paymentReported: claims.some((c) => c.status === "pending"),
  });
  // Viewers and accountants (Track 1.8) can read but not change anything.
  const readOnly = isReadOnlyRole(await getCurrentOrgRole());

  const fmtDate = (iso: string | null) =>
    iso
      ? new Date(iso).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "—";

  // Track 4.4: Ivo on this page — prompts carry the record's context, and
  // approval-card actions are offered only to roles that can change things.
  const ivoRes = [
    {
      type: "invoice" as const,
      id: invoice.id,
      label: invoice.invoiceNumber,
      subtitle: client ? getClientDisplayName(client) : "No client",
    },
  ];
  const pendingClaim = claims.find((c) => c.status === "pending");
  const isOpenInvoice = ["sent", "viewed", "overdue", "partially_paid"].includes(invoice.status);
  const ivoActions: IvoContextAction[] = [
    ...(!readOnly && pendingClaim
      ? [
          {
            label: "Confirm reported payment",
            moneyAction: {
              action: "payment_claim.confirm" as const,
              entityId: pendingClaim.id,
              params: {},
            },
          },
        ]
      : []),
    // No "WhatsApp reminder" here: the Reminders card below has it, with the
    // same message. One WhatsApp button per page.
    {
      label: "Explain invoice",
      prompt: `Explain invoice ${invoice.invoiceNumber}. Client: ${client ? getClientDisplayName(client) : "No client"}. Status: ${invoice.status}. Total: ${formatMoney(invoice.totalAmount, cur)}. Received: ${formatMoney(paidAmount, cur)}. TDS recorded: ${formatMoney(tdsDeducted, cur)}. Credited: ${formatMoney(Number(invoice.creditedAmount) || 0, cur)}. Balance due: ${formatMoney(balanceDue, cur)} (cash payable now ${formatMoney(settlement.payableNow, cur)}). Tax mode: ${invoice.taxMode}. Export: ${isExport ? "yes" : "no"}. MSME: ${invoice.msmeApplicable ? `yes, 45-day limit ${fmtDate(invoice.msmeDueDate)}` : "no"}. Payment report pending: ${pendingClaim ? "yes" : "no"}. Tell me what needs attention.`,
      resources: ivoRes,
    },
    {
      label: "Follow-up draft",
      prompt: `Draft a polite payment follow-up email for invoice ${invoice.invoiceNumber}. Status: ${invoice.status}. Due date: ${fmtDate(invoice.dueDate)}. Cash payable now: ${formatMoney(settlement.payableNow, cur)}.`,
      resources: ivoRes,
    },
    ...(!readOnly && isOpenInvoice
      ? [
          invoice.remindersPaused
            ? {
                label: "Resume reminders",
                moneyAction: {
                  action: "invoice.reminders_resume" as const,
                  entityId: invoice.id,
                  params: {},
                },
              }
            : {
                label: "Pause reminders",
                moneyAction: {
                  action: "invoice.reminders_pause" as const,
                  entityId: invoice.id,
                  params: {},
                },
              },
        ]
      : []),
    ...(!readOnly && invoice.status !== "draft" && invoice.status !== "cancelled"
      ? [
          {
            label: "Credit note",
            prompt: `I want to issue a credit note against invoice ${invoice.invoiceNumber}. Ask me the reason and whether it's full or partial (and the amount before GST), then prepare it for my approval.`,
            resources: ivoRes,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {isExport ? <InternationalComplianceNote /> : null}
      {/* Header: stacks vertically on mobile so action buttons get full width
          and don't collide with the invoice number. */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Button asChild variant="ghost" size="icon" className="h-8 w-8 shrink-0">
            <Link href="/dashboard/invoices" aria-label="Back to invoices">
              <ArrowLeft />
            </Link>
          </Button>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 className="page-title">{invoice.invoiceNumber}</h1>
              <InvoiceStatusBadge status={invoice.status} />
            </div>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              Issued {fmtDate(invoice.issueDate)} · Due {fmtDate(invoice.dueDate)}
              {invoice.status === "paid" && invoice.paidAt ? ` · Paid ${fmtDate(invoice.paidAt)}` : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 xl:ml-auto xl:justify-end">
          {/* Send button — only for draft invoices that haven't been sent yet */}
          {!readOnly && invoice.status === "draft" && (
            <SendInvoiceButton
              invoiceId={invoice.id}
              invoiceNumber={invoice.invoiceNumber}
              compact
              complianceErrors={complianceErrors.map((i) => i.message)}
              paymentReady={paymentReady}
            />
          )}

          {/* Draft → Edit. Once sent, the invoice is locked for credibility +
              legal integrity; corrections go through "Duplicate to edit". */}
          {readOnly ? null : invoice.status === "draft" ? (
            <Button asChild variant="outline" size="sm" className="flex-1 sm:flex-none">
              <Link href={`/dashboard/invoices/${invoice.id}/edit`}>
                <Pencil className="h-4 w-4" />
                <span className="hidden sm:inline">Edit</span>
              </Link>
            </Button>
          ) : (
            <DuplicateInvoiceButton
              invoiceId={invoice.id}
              invoiceNumber={invoice.invoiceNumber}
              label="Duplicate to edit"
            />
          )}

          <InvoiceShareButtons
            invoiceId={invoice.id}
            invoiceNumber={invoice.invoiceNumber}
            totalAmount={invoice.totalAmount}
            clientName={client ? getClientDisplayName(client) : null}
            clientPhone={client?.phone ?? null}
            publicToken={invoice.publicToken}
            showWhatsApp={!readOnly && !reminderView.open}
          />
          <Button asChild variant="outline" size="sm" className="flex-1 sm:flex-none">
            <a
              href={`/api/invoices/${invoice.id}/pdf`}
              target="_blank"
              rel="noreferrer"
              aria-label="View or download invoice PDF"
            >
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">Invoice PDF</span>
              <span className="sm:hidden">PDF</span>
            </a>
          </Button>
          {invoice.status === "paid" && (
            <Button asChild variant="outline" size="sm" className="flex-1 sm:flex-none">
              <a
                href={`/api/invoices/${invoice.id}/receipt/pdf`}
                target="_blank"
                rel="noreferrer"
                aria-label="View or download receipt PDF"
              >
                <Download className="h-4 w-4" />
                <span className="hidden sm:inline">Receipt PDF</span>
                <span className="sm:hidden">Receipt</span>
              </a>
            </Button>
          )}
          {!readOnly &&
            (invoice.status === "sent" ||
              invoice.status === "viewed" ||
              invoice.status === "overdue") && (
              <CancelInvoiceButton invoiceId={invoice.id} invoiceNumber={invoice.invoiceNumber} />
            )}
          {!readOnly && invoice.status !== "cancelled" && (
            <MarkPaidManuallyDialog
              invoiceId={invoice.id}
              invoiceNumber={invoice.invoiceNumber}
              amountLabel={formatMoney(balanceDue, cur)}
              defaultAmount={settlement.payableNow}
              currency={cur}
              alreadyPaid={invoice.status === "paid" || settlement.settled}
              tdsEnabled={hasTds}
              defaultTds={settlement.tdsOutstanding}
            />
          )}
        </div>
      </div>

      {emailFailed ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4"
        >
          <MailWarning className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden />
          <div className="min-w-0 space-y-1 text-sm">
            <p className="font-semibold">Your client hasn&apos;t received this invoice by email</p>
            <p className="text-muted-foreground">
              {friendlyEmailError(String(lastDelivery?.metadata?.error ?? ""))} Use{" "}
              <strong>Copy link</strong> or <strong>WhatsApp</strong> above to send it now, or try{" "}
              <strong>Email reminder now</strong> below once email is working.
            </p>
          </div>
        </div>
      ) : null}

      <IvoContextActions
        title={`Invoice help for ${invoice.invoiceNumber}`}
        description="Ivo knows this invoice's client, GST, TDS, MSME and payment context. Shield buttons open an approval card."
        actions={ivoActions}
      />

      {insights.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {insights.map((insight) => (
            <span
              key={insight.id}
              className={`inline-flex items-start gap-1.5 rounded-lg border px-3 py-1.5 text-xs leading-relaxed ${INSIGHT_TONE_STYLES[insight.tone]}`}
            >
              <Sparkles className="mt-0.5 h-3 w-3 shrink-0" />
              {insight.text}
            </span>
          ))}
        </div>
      ) : null}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Card>
          <CardContent className="space-y-6 p-4 sm:p-6">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-muted-foreground">Bill to</p>
                <p className="mt-2 truncate text-sm font-medium">
                  {client ? getClientDisplayName(client) : "—"}
                </p>
                {client?.email && (
                  <p className="truncate text-xs text-muted-foreground">{client.email}</p>
                )}
                {client?.gstin && (
                  <p className="truncate text-xs text-muted-foreground tabular-nums">
                    GSTIN {client.gstin}
                  </p>
                )}
              </div>
              <div className="min-w-0 sm:text-right">
                <p className="text-xs font-semibold text-muted-foreground">Total</p>
                <p className="mt-2 text-2xl font-semibold tabular-nums sm:text-3xl">
                  {formatMoney(invoice.totalAmount, cur)}
                </p>
                {invoice.taxTotal > 0 && (
                  <p className="text-xs text-muted-foreground tabular-nums">
                    incl. {formatMoney(invoice.taxTotal, cur)} GST
                  </p>
                )}
                {invoice.status === "paid" && (
                  <p className="mt-2 text-xs text-success">Paid {fmtDate(invoice.paidAt)}</p>
                )}
                {paidAmount + tdsDeducted > 0 && invoice.status !== "paid" && (
                  <p className="mt-2 text-xs text-warning-strong">
                    {formatMoney(paidAmount, cur)} received
                    {tdsDeducted > 0 ? ` + ${formatMoney(tdsDeducted, cur)} TDS` : ""} ·{" "}
                    {formatMoney(balanceDue, cur)} due
                  </p>
                )}
              </div>
            </div>

            {/* Mobile: stacked line-item cards. Desktop: classic table.
              We render both and toggle with md: utilities — the
              underlying data is the same. */}
            <div className="md:hidden">
              {items.length === 0 ? (
                <div className="rounded-lg border bg-muted/20 px-4 py-6 text-center text-xs text-muted-foreground">
                  No line items
                </div>
              ) : (
                <ul className="space-y-2">
                  {items.map((item) => (
                    <li key={item.id} className="rounded-lg border bg-card p-3 text-sm">
                      <p className="break-words font-medium leading-snug">{item.description}</p>
                      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <dt>Qty</dt>
                        <dd className="text-right tabular-nums text-foreground">{item.quantity}</dd>
                        <dt>Rate</dt>
                        <dd className="text-right tabular-nums text-foreground">
                          {formatMoney(item.unitPrice, cur)}
                        </dd>
                        <dt>GST</dt>
                        <dd className="text-right tabular-nums text-foreground">
                          {invoice.taxMode === "non_gst" ? "N/A" : `${item.gstRate}%`}
                        </dd>
                        <dt className="font-medium text-foreground">Amount</dt>
                        <dd className="text-right text-sm font-semibold tabular-nums">
                          {formatMoney(item.amount, cur)}
                        </dd>
                      </dl>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="hidden overflow-hidden rounded-lg border md:block">
              <div className="w-full overflow-x-auto overscroll-x-contain scrollbar-thin">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="bg-muted/40">
                    <tr className="text-left text-xs font-semibold text-muted-foreground">
                      <th className="px-4 py-2">Description</th>
                      <th className="px-4 py-2 text-right">Qty</th>
                      <th className="px-4 py-2 text-right">Rate</th>
                      <th className="px-4 py-2 text-right">GST</th>
                      <th className="px-4 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-xs text-muted-foreground">
                          No line items
                        </td>
                      </tr>
                    )}
                    {items.map((item) => (
                      <tr key={item.id} className="border-t">
                        <td className="px-4 py-3">{item.description}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{item.quantity}</td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatMoney(item.unitPrice, cur)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {invoice.taxMode === "non_gst" ? "N/A" : `${item.gstRate}%`}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatMoney(item.amount, cur)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1 text-xs text-muted-foreground">
                {invoice.notes && (
                  <>
                    <p className="text-xs font-semibold ">Notes</p>
                    <p className="whitespace-pre-line">{invoice.notes}</p>
                  </>
                )}
              </div>
              <div className="space-y-1 text-xs text-muted-foreground">
                {invoice.terms && (
                  <>
                    <p className="text-xs font-semibold ">Terms</p>
                    <p className="whitespace-pre-line">{invoice.terms}</p>
                  </>
                )}
              </div>
            </div>

            <dl className="ml-auto grid w-full max-w-sm grid-cols-[1fr_auto] gap-x-4 gap-y-2 border-t pt-4 sm:w-auto">
              <Row label="Subtotal" value={formatMoney(invoice.subtotal, cur)} />
              {invoice.discount > 0 && (
                <Row label="Discount" value={`-${formatMoney(invoice.discount, cur)}`} />
              )}
              {invoice.cgstAmount > 0 && (
                <Row label="CGST" value={formatMoney(invoice.cgstAmount, cur)} />
              )}
              {invoice.sgstAmount > 0 && (
                <Row label="SGST" value={formatMoney(invoice.sgstAmount, cur)} />
              )}
              {invoice.igstAmount > 0 && (
                <Row label="IGST" value={formatMoney(invoice.igstAmount, cur)} />
              )}
              <Row label="Total" value={formatMoney(invoice.totalAmount, cur)} bold />
              {settlement.credited > 0 && (
                <Row label="Credit notes" value={`-${formatMoney(settlement.credited, cur)}`} />
              )}
              {paidAmount > 0 && <Row label="Received" value={`-${formatMoney(paidAmount, cur)}`} />}
              {settlement.refundDue > 0 && (
                <Row label="Refund due to client" value={formatMoney(settlement.refundDue, cur)} bold />
              )}
              {tdsDeducted > 0 && (
                <Row label="TDS deducted" value={`-${formatMoney(tdsDeducted, cur)}`} />
              )}
              {settlement.tdsOutstanding > 0 && (
                <Row
                  label="TDS to be deducted (est.)"
                  value={`-${formatMoney(settlement.tdsOutstanding, cur)}`}
                />
              )}
              {(paidAmount > 0 || hasTds) && !settlement.settled && (
                <Row label="Net payable" value={formatMoney(settlement.payableNow, cur)} bold />
              )}
            </dl>
          </CardContent>
        </Card>

        {reminderView.open && (
          <InvoiceRemindersCard
            invoiceId={invoice.id}
            paused={invoice.remindersPaused}
            clientPaused={reminderView.clientPaused}
            sellerOff={reminderView.sellerOff}
            paymentReported={claims.some((c) => c.status === "pending")}
            nextReminder={reminderView.nextReminder}
            history={reminderView.history}
            canPrepareWhatsapp={reminderView.canPrepareWhatsapp}
            clientNeedsReview={Boolean(client?.needsReview || (invoice.clientId && !client))}
            hasClientEmail={Boolean(client?.email)}
            readOnly={readOnly}
          />
        )}
        <div className="min-w-0 space-y-5 empty:hidden">
          <PaymentClaimsCard
            readOnly={readOnly}
            tdsOutstanding={settlement.tdsOutstanding}
            claims={claims.map((c) => ({
              id: c.id,
              amount: Number(c.amount),
              currency: c.currency,
              paidOn: c.paid_on,
              method: c.method,
              reference: c.reference,
              payerName: c.payer_name,
              note: c.note,
              status: c.status,
              rejectReason: c.reject_reason,
              createdAt: c.created_at,
            }))}
          />

          {complianceIssues.length > 0 && (
            <Card className={complianceErrors.length ? "border-warning-subtle" : undefined}>
              <CardContent className="space-y-2 p-4 sm:p-6">
                <p className="section-title">
                  GST check · {complianceErrors.length} problem{complianceErrors.length === 1 ? "" : "s"}
                  , {complianceIssues.length - complianceErrors.length} warning
                  {complianceIssues.length - complianceErrors.length === 1 ? "" : "s"}
                </p>
                <ul className="space-y-1.5">
                  {complianceIssues.map((i) => (
                    <li
                      key={i.code}
                      className={
                        "text-sm " +
                        (i.severity === "error" ? "text-destructive" : "text-muted-foreground")
                      }
                    >
                      {i.message}{" "}
                      <Link
                        className="underline"
                        href={
                          i.fix === "profile"
                            ? "/dashboard/settings/company"
                            : i.fix === "client" && invoice.clientId
                              ? `/dashboard/clients/${invoice.clientId}`
                              : invoice.status === "draft"
                                ? `/dashboard/invoices/${invoice.id}/edit`
                                : "#credit-notes"
                        }
                      >
                        {i.fix === "profile"
                          ? "Fix in settings"
                          : i.fix === "client"
                            ? "Fix client"
                            : invoice.status === "draft"
                              ? "Edit invoice"
                              : "Use a credit note"}
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <CreditNotesCard
            invoiceId={invoice.id}
            invoiceNumber={invoice.invoiceNumber}
            currency={cur}
            invoice={{
              issueDate: invoice.issueDate,
              taxableValue: Math.max(0, Number(invoice.subtotal) - Number(invoice.discount ?? 0)),
              cgst: Number(invoice.cgstAmount) || 0,
              sgst: Number(invoice.sgstAmount) || 0,
              igst: Number(invoice.igstAmount) || 0,
              total: Number(invoice.totalAmount) || 0,
              credited: invoice.creditedAmount,
            }}
            creditNotes={creditNotes}
            received={paidAmount + tdsDeducted}
            canIssue={!readOnly && invoice.status !== "draft" && invoice.status !== "cancelled"}
            readOnly={readOnly}
            today={istDateOf()}
          />

          {msme && invoice.msmeUdyamNumber && (
            <MsmeClaimCard
              invoiceId={invoice.id}
              invoiceNumber={invoice.invoiceNumber}
              currency={cur}
              udyamNumber={invoice.msmeUdyamNumber}
              claim={msme.claim}
              notice={msme.notice}
              clientEmail={msme.clientEmail}
            />
          )}

          {hasTds && (
            <TdsCertificateCard
              invoiceId={invoice.id}
              currency={cur}
              section={invoice.tdsSection}
              ratePct={invoice.tdsRatePct}
              expected={invoice.tdsExpectedAmount}
              deducted={tdsDeducted}
              status={invoice.tdsCertificateStatus}
              certificateRef={invoice.tdsCertificateRef}
              receivedAt={invoice.tdsCertificateReceivedAt}
              readOnly={readOnly}
            />
          )}

          <PaymentLedgerCard payments={payments} invoiceCurrency={cur} />
        </div>
        <div className="min-w-0 space-y-5">
          {/* Activity timeline */}
          {activities.length > 0 && (
            <Card>
              <CardContent className="p-4 sm:p-6">
                <p className="mb-4 section-title">Activity</p>
                <ol className="relative space-y-0 border-l border-border pl-5">
                  {activities.map((event) => (
                    <ActivityItem key={event.id} event={event} />
                  ))}
                </ol>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={"text-right tabular-nums " + (bold ? "text-sm font-semibold" : "text-sm")}>
        {value}
      </dd>
    </>
  );
}

function PaymentLedgerCard({
  payments,
  invoiceCurrency,
}: {
  payments: InvoicePaymentRecord[];
  invoiceCurrency: string;
}) {
  return (
    <Card>
      <CardContent className="p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <p className="section-title">Payments</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Offline and gateway payments recorded against this invoice.
            </p>
          </div>
          <CreditCard className="h-5 w-5 text-muted-foreground" />
        </div>
        {payments.length === 0 ? (
          <div className="rounded-lg border border-dashed bg-muted/20 px-4 py-6 text-center text-sm text-muted-foreground">
            No payments recorded yet.
          </div>
        ) : (
          <div className="divide-y rounded-lg border">
            {payments.map((payment) => (
              <div
                key={payment.id}
                className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium capitalize">{payment.method}</p>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                      {payment.source}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Received {fmtPaymentDate(payment.paidAt)}
                    {payment.reference ? ` · Ref ${payment.reference}` : ""}
                  </p>
                  {payment.receivedCurrency !== invoiceCurrency && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Actual receipt: {formatMoney(payment.receivedAmount, payment.receivedCurrency)} ·
                      FX {payment.fxRateToInvoice.toFixed(4)}
                    </p>
                  )}
                  {payment.proofUrl ? (
                    <a
                      href={payment.proofUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex text-xs font-medium text-primary hover:underline"
                    >
                      View proof
                    </a>
                  ) : null}
                  {payment.notes ? (
                    <p className="mt-1 text-xs text-muted-foreground">{payment.notes}</p>
                  ) : null}
                </div>
                <div className="text-left sm:text-right">
                  <p className="font-semibold tabular-nums">
                    {formatMoney(payment.amount, payment.currency)}
                  </p>
                  {payment.tdsAmount > 0 ? (
                    <p className="text-xs text-muted-foreground">
                      + {formatMoney(payment.tdsAmount, payment.currency)} TDS
                    </p>
                  ) : null}
                  {payment.inrEquivalent !== null && payment.currency !== "INR" ? (
                    <p className="text-xs text-muted-foreground">
                      {formatMoney(payment.inrEquivalent, "INR")}
                    </p>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function fmtPaymentDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const ACTIVITY_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  invoice_created: Plus,
  invoice_sent: Send,
  invoice_viewed: Eye,
  invoice_paid: CheckCircle2,
  invoice_partially_paid: CreditCard,
  invoice_overdue: Clock,
  invoice_draft: FileText,
};

function ActivityItem({ event }: { event: ActivityRecord }) {
  const Icon = ACTIVITY_ICON[event.kind] ?? FileText;
  return (
    <li className="relative pb-4 last:pb-0">
      {/* Dot on the timeline rail */}
      <span className="absolute -left-[21px] flex h-5 w-5 items-center justify-center rounded-full border bg-background">
        <Icon className="h-2.5 w-2.5 text-muted-foreground" />
      </span>
      <div className="ml-1">
        <p className="text-sm font-medium leading-snug">{event.title}</p>
        {event.message && <p className="mt-0.5 text-xs text-muted-foreground">{event.message}</p>}
        <p className="mt-1 text-micro text-muted-foreground/70">
          {new Date(event.createdAt).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "Asia/Kolkata",
          })}
        </p>
      </div>
    </li>
  );
}
