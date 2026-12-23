import * as React from "react";
import { Check, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StackivoGrowthCta } from "@/components/marketing/stackivo-growth-cta";
import { PublicPayOptions } from "@/features/payments/components/public-pay-options";
import type { InvoicePdfData } from "@/features/documents/pdf/invoice-pdf";
import { invoiceAmountInWords } from "@/lib/number-to-words";
import { clientFacingInvoiceStatus } from "@/features/invoices/status";
import { PublicUpiPanel } from "@/features/invoices/components/public-upi-panel";
import { ReportPaymentForm } from "@/features/invoices/payment-claims/components/report-payment-form";
import { formatCurrencyAmount as fmt } from "@/lib/format";
import { getStateName } from "@/features/gst/state-codes";
import { cn } from "@/lib/utils";
import { ClientCard, ClientShell } from "./client-shell";

export interface PublicInvoiceViewProps {
  token: string;
  viewModel: InvoicePdfData;
  status: string;
  currency: string;
  invoiceTotal: number;
  /** What the client should send now: the balance less TDS they deduct. */
  payableNow: number;
  cashSoFar: number;
  tdsSoFar: number;
  tdsToDeduct: number;
  creditedSoFar: number;
  msmeInterest: number;
  isInternationalInvoice: boolean;
  payConnections: React.ComponentProps<typeof PublicPayOptions>["connections"];
  upiPanelProps: { qrSvg: string; vpa: string; upiUri: string } | null;
  /** True only when the UPI ID is the sender's own, so nothing sits in between. */
  paysDirectly: boolean;
  pendingClaim: { amount: number; paid_on: string } | null;
  defaultClaimMethod: "upi" | "bank_transfer";
  today: string;
  pdfUrl: string;
  showGrowthCta: boolean;
  whiteLabel: boolean;
}

const fmtDate = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : "Not set";

/** What a client sees when they open an invoice link. */
export function PublicInvoiceView({
  token,
  viewModel,
  status,
  currency,
  invoiceTotal,
  payableNow,
  cashSoFar,
  tdsSoFar,
  tdsToDeduct,
  creditedSoFar,
  msmeInterest,
  isInternationalInvoice,
  payConnections,
  upiPanelProps,
  paysDirectly,
  pendingClaim,
  defaultClaimMethod,
  today,
  pdfUrl,
  showGrowthCta,
  whiteLabel,
}: PublicInvoiceViewProps) {
  const isPaid = status === "paid";
  const isOverdue = status === "overdue";
  const isCancelled = status === "cancelled";
  const senderName = viewModel.seller.businessName ?? "Stackivo";
  const isGstRegistered = Boolean(viewModel.seller.gstin);
  const isBillOfSupply = viewModel.taxMode === "non_gst" && isGstRegistered;
  const docLabel =
    viewModel.taxMode !== "non_gst" ? "Tax Invoice" : isGstRegistered ? "Bill of Supply" : "Invoice";
  const paidSoFar = Math.min(cashSoFar + tdsSoFar, invoiceTotal);
  const showRunningBalance = paidSoFar > 0 || tdsToDeduct > 0 || creditedSoFar > 0;
  const balanceDue = payableNow;
  const amountFormatted = fmt(payableNow, currency);
  const canPay = !isPaid && !isCancelled && payableNow > 0;

  return (
    <ClientShell
      senderName={senderName}
      logoUrl={viewModel.seller.logoDataUrl}
      accent={viewModel.brandColor}
      aside={viewModel.client.companyName ?? viewModel.client.name}
      whiteLabel={whiteLabel}
    >
      <div
        className={cn(
          "grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]",
          canPay && "pb-16 lg:pb-0",
        )}
      >
        <ClientCard className="min-w-0">
          <div className="mb-8">
            <h1 className="figure text-3xl sm:text-4xl">
              {isCancelled
                ? "This invoice was cancelled"
                : isPaid
                  ? `${fmt(invoiceTotal, currency)} paid`
                  : `${amountFormatted} ${showRunningBalance ? "left to pay" : "to pay"}`}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {docLabel} {viewModel.invoiceNumber}
              {isPaid ? `, paid on ${fmtDate(viewModel.paidAt)}` : null}
              {isOverdue ? (
                <span className="font-semibold text-destructive-strong">
                  , was due {fmtDate(viewModel.dueDate)}
                </span>
              ) : null}
            </p>
            {tdsToDeduct > 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">
                After {fmt(tdsToDeduct, currency)} TDS you deduct
              </p>
            ) : null}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button asChild variant="outline">
                <a href={pdfUrl} download={`invoice-${viewModel.invoiceNumber}.pdf`} rel="noopener">
                  <Download className="h-4 w-4" /> Download PDF
                </a>
              </Button>
              <span className="text-sm text-muted-foreground">{clientFacingInvoiceStatus(status)}</span>
            </div>
          </div>

          {/* Parties + dates */}
          <div className="mb-8 grid gap-6 border-y border-border py-6 sm:grid-cols-3">
            {/* From */}
            <div>
              <p className="mb-1.5 text-xs font-semibold text-muted-foreground">From</p>
              <p className="text-sm font-semibold text-foreground">{senderName}</p>
              {viewModel.seller.legalName && viewModel.seller.legalName !== senderName && (
                <p className="text-xs text-muted-foreground">{viewModel.seller.legalName}</p>
              )}
              {viewModel.seller.email && (
                <p className="mt-0.5 text-xs text-muted-foreground">{viewModel.seller.email}</p>
              )}
              {viewModel.seller.addressLines.slice(0, 2).map((l, i) => (
                <p key={i} className="text-xs text-muted-foreground">
                  {l}
                </p>
              ))}
              {viewModel.seller.gstin && (
                <p className="mt-0.5 text-xs text-muted-foreground">GSTIN: {viewModel.seller.gstin}</p>
              )}
            </div>

            {/* Billed to */}
            <div>
              <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Billed To</p>
              <p className="text-sm font-semibold text-foreground">{viewModel.client.name}</p>
              {viewModel.client.companyName && (
                <p className="text-xs text-muted-foreground">{viewModel.client.companyName}</p>
              )}
              {viewModel.client.email && (
                <p className="mt-0.5 text-xs text-muted-foreground">{viewModel.client.email}</p>
              )}
              {viewModel.client.addressLines.map((line) => (
                <p key={line} className="text-xs text-muted-foreground">
                  {line}
                </p>
              ))}
              {viewModel.client.gstin && (
                <p className="mt-0.5 text-xs text-muted-foreground">GSTIN: {viewModel.client.gstin}</p>
              )}
            </div>

            {/* Dates */}
            <div className="sm:text-right">
              <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Details</p>
              <dl className="space-y-1">
                <div className="flex justify-between gap-3 text-xs sm:justify-end">
                  <dt className="text-muted-foreground">Issue date</dt>
                  <dd className="font-medium text-muted-foreground">{fmtDate(viewModel.issueDate)}</dd>
                </div>
                <div className="flex justify-between gap-3 text-xs sm:justify-end">
                  <dt className="text-muted-foreground">Due date</dt>
                  <dd
                    className={`font-medium ${isOverdue ? "text-destructive-strong" : "text-muted-foreground"}`}
                  >
                    {fmtDate(viewModel.dueDate)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 text-xs sm:justify-end">
                  <dt className="text-muted-foreground">Type</dt>
                  <dd className="font-medium text-muted-foreground">{docLabel}</dd>
                </div>
                {/* Same as the PDF: a GST invoice must state the place of supply. */}
                {!viewModel.isExport && viewModel.taxMode !== "non_gst" && viewModel.client.stateCode ? (
                  <div className="flex justify-between gap-3 text-xs sm:justify-end">
                    <dt className="text-muted-foreground">Place of supply</dt>
                    <dd className="font-medium text-muted-foreground">
                      {getStateName(viewModel.client.stateCode) ?? viewModel.client.stateCode} (
                      {viewModel.client.stateCode})
                    </dd>
                  </div>
                ) : null}
              </dl>
            </div>
          </div>

          {/* Line items */}
          <div className="mb-6 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="pb-2.5 text-left">Description</th>
                  <th className="hidden pb-2.5 w-12 text-right sm:table-cell">Qty</th>
                  <th className="hidden pb-2.5 w-32 pr-6 text-right sm:table-cell">Rate</th>
                  {viewModel.taxMode !== "non_gst" && (
                    <th className="hidden pb-2.5 w-16 pr-4 text-right sm:table-cell">GST</th>
                  )}
                  <th className="pb-2.5 w-32 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {viewModel.items.map((item, i) => (
                  <tr key={i} className="border-b border-border last:border-0">
                    <td className="py-3 pr-4 text-foreground">
                      {item.description}
                      <span className="block text-xs text-muted-foreground sm:hidden">
                        {item.quantity} at {fmt(item.unitPrice, viewModel.currency)}
                        {viewModel.taxMode !== "non_gst" ? `, ${item.gstRate}% GST` : ""}
                      </span>
                    </td>
                    <td className="hidden py-3 text-right tabular-nums text-muted-foreground sm:table-cell">
                      {item.quantity}
                    </td>
                    <td className="hidden py-3 pr-6 text-right tabular-nums text-muted-foreground sm:table-cell">
                      {fmt(item.unitPrice, viewModel.currency)}
                    </td>
                    {viewModel.taxMode !== "non_gst" && (
                      <td className="hidden py-3 pr-4 text-right tabular-nums text-muted-foreground sm:table-cell">
                        {item.gstRate}%
                      </td>
                    )}
                    <td className="py-3 text-right font-semibold tabular-nums text-foreground">
                      {fmt(item.amount, viewModel.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="flex justify-end">
            <dl className="grid w-full max-w-[280px] grid-cols-[1fr_auto] gap-x-6 gap-y-2 border-t border-border pt-4">
              <dt className="text-xs text-muted-foreground">Subtotal</dt>
              <dd className="text-right text-sm tabular-nums text-muted-foreground">
                {fmt(viewModel.subtotal, viewModel.currency)}
              </dd>
              {viewModel.discount > 0 && (
                <>
                  <dt className="text-xs text-muted-foreground">Discount</dt>
                  <dd className="text-right text-sm tabular-nums text-success-strong">
                    -{fmt(viewModel.discount, viewModel.currency)}
                  </dd>
                </>
              )}
              {viewModel.cgstAmount > 0 && (
                <>
                  <dt className="text-xs text-muted-foreground">CGST</dt>
                  <dd className="text-right text-sm tabular-nums text-muted-foreground">
                    {fmt(viewModel.cgstAmount, viewModel.currency)}
                  </dd>
                </>
              )}
              {viewModel.sgstAmount > 0 && (
                <>
                  <dt className="text-xs text-muted-foreground">SGST</dt>
                  <dd className="text-right text-sm tabular-nums text-muted-foreground">
                    {fmt(viewModel.sgstAmount, viewModel.currency)}
                  </dd>
                </>
              )}
              {viewModel.igstAmount > 0 && (
                <>
                  <dt className="text-xs text-muted-foreground">IGST</dt>
                  <dd className="text-right text-sm tabular-nums text-muted-foreground">
                    {fmt(viewModel.igstAmount, viewModel.currency)}
                  </dd>
                </>
              )}
              {viewModel.taxMode === "non_gst" && (
                <>
                  <dt className="text-xs text-muted-foreground">GST</dt>
                  <dd className="text-right text-xs text-muted-foreground">Not applicable</dd>
                </>
              )}
              {creditedSoFar > 0 && (
                <>
                  <dt className="text-xs text-muted-foreground">Less: credit notes</dt>
                  <dd className="text-right text-sm tabular-nums text-muted-foreground">
                    -{fmt(creditedSoFar, viewModel.currency)}
                  </dd>
                </>
              )}
              {cashSoFar > 0 && (
                <>
                  <dt className="text-xs text-muted-foreground">Paid to date</dt>
                  <dd className="text-right text-sm tabular-nums text-success-strong">
                    -{fmt(cashSoFar, viewModel.currency)}
                  </dd>
                </>
              )}
              {tdsSoFar > 0 && (
                <>
                  <dt className="text-xs text-muted-foreground">TDS deducted</dt>
                  <dd className="text-right text-sm tabular-nums text-success-strong">
                    -{fmt(tdsSoFar, viewModel.currency)}
                  </dd>
                </>
              )}
              {tdsToDeduct > 0 && (
                <>
                  <dt className="text-xs text-muted-foreground">
                    Less: TDS{viewModel.tdsSectionLabel ? ` (${viewModel.tdsSectionLabel})` : ""},
                    deducted by you
                  </dt>
                  <dd className="text-right text-sm tabular-nums text-muted-foreground">
                    -{fmt(tdsToDeduct, viewModel.currency)}
                  </dd>
                </>
              )}
              <dt className="border-t border-border pt-2 text-sm font-bold text-foreground">
                {isPaid ? "Total Paid" : showRunningBalance ? "Net Payable" : "Amount Due"}
              </dt>
              <dd className="border-t border-border pt-2 text-right text-sm font-bold tabular-nums text-foreground">
                {fmt(isPaid ? viewModel.totalAmount : balanceDue, viewModel.currency)}
              </dd>
            </dl>
          </div>

          {/* Legal — amount in words, HSN/SAC, reverse charge */}
          <div className="mt-6 space-y-1 border-t border-border pt-4 text-micro text-muted-foreground">
            <p>
              Amount in words:{" "}
              <span className="font-medium text-muted-foreground">
                {invoiceAmountInWords(viewModel.totalAmount, viewModel.currency)}
              </span>
            </p>
            {viewModel.taxMode !== "non_gst" ? (
              <p>
                {viewModel.hsnSac ? `HSN/SAC: ${viewModel.hsnSac}  ·  ` : ""}
                Tax payable on reverse charge: No
              </p>
            ) : null}
            {isBillOfSupply ? (
              <p>This is a Bill of Supply. No GST is charged on this document.</p>
            ) : null}
            {viewModel.msmeUdyamNumber && viewModel.msmeDueDate ? (
              <p>
                Supplier is a micro/small enterprise under the MSMED Act, 2006 (Udyam No.{" "}
                {viewModel.msmeUdyamNumber}). Payment is due by {fmtDate(viewModel.msmeDueDate)}; delayed
                payment attracts compound interest at three times the RBI bank rate (section 16).
                {msmeInterest > 0
                  ? ` Interest accrued so far (estimate): ${fmt(msmeInterest, currency)}.`
                  : ""}
              </p>
            ) : null}
          </div>

          {/* Notes / Terms */}
          {(viewModel.notes || viewModel.terms) && (
            <div className="mt-6 grid gap-4 border-t border-border pt-6 sm:grid-cols-2">
              {viewModel.notes && (
                <div>
                  <p className="mb-1 text-xs font-semibold text-muted-foreground">Notes</p>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                    {viewModel.notes}
                  </p>
                </div>
              )}
              {viewModel.terms && (
                <div>
                  <p className="mb-1 text-xs font-semibold text-muted-foreground">Terms</p>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                    {viewModel.terms}
                  </p>
                </div>
              )}
            </div>
          )}

          {viewModel.seller.signature && (
            <div className="mt-8 border-t border-border pt-6">
              <p className="mb-3 text-xs font-semibold text-muted-foreground">Authorised signature</p>
              <div className="w-full max-w-[280px]">
                <div className="flex h-20 items-end border-b border-border pb-2">
                  {viewModel.seller.signature.type === "type" && viewModel.seller.signature.textValue ? (
                    <p
                      className="text-3xl leading-none text-foreground"
                      style={{
                        fontFamily: viewModel.seller.signature.fontFamily ?? "cursive",
                      }}
                    >
                      {viewModel.seller.signature.textValue}
                    </p>
                  ) : viewModel.seller.signature.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={viewModel.seller.signature.imageUrl}
                      alt="Authorised signature"
                      className="max-h-16 max-w-full object-contain"
                    />
                  ) : null}
                </div>
                <p className="mt-2 text-sm font-semibold text-foreground">
                  {viewModel.seller.signature.legalName ?? senderName}
                </p>
                {viewModel.seller.signature.signedAt ? (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Signed {fmtDate(viewModel.seller.signature.signedAt)}
                  </p>
                ) : null}
              </div>
            </div>
          )}
        </ClientCard>

        <aside id="pay" className="scroll-mt-4 space-y-4">
          {isCancelled ? (
            <div className="rounded-2xl border bg-card p-5">
              <p className="text-sm font-semibold text-foreground">Invoice cancelled</p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                This invoice has been cancelled by {senderName} and is no longer payable. If you have
                questions, reply to the email it came from.
              </p>
            </div>
          ) : isInternationalInvoice ? (
            isPaid ? (
              <div className="rounded-2xl bg-success-subtle p-5 text-center">
                <Check className="mx-auto mb-2 h-7 w-7 text-success-strong" />
                <p className="text-sm font-semibold text-success-strong">This invoice has been paid.</p>
                <p className="mt-1 text-xs text-success-strong">
                  Thank you. No further action is needed.
                </p>
              </div>
            ) : payConnections.length > 0 ? (
              <PublicPayOptions connections={payConnections} compact />
            ) : (
              <div className="rounded-2xl border bg-card p-5">
                <p className="text-sm font-semibold text-foreground">Pay internationally</p>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {senderName} hasn’t connected an international payment method yet. Reply to the invoice
                  email for bank transfer or platform details.
                </p>
              </div>
            )
          ) : upiPanelProps ? (
            <PublicUpiPanel
              qrSvg={upiPanelProps.qrSvg}
              vpa={upiPanelProps.vpa}
              upiUri={upiPanelProps.upiUri}
              amountFormatted={amountFormatted}
              invoiceNumber={viewModel.invoiceNumber}
              alreadyPaid={isPaid}
              payeeName={senderName}
              paysDirectly={paysDirectly}
            />
          ) : (
            <div className="rounded-2xl border bg-card p-5">
              <p className="text-sm font-semibold text-foreground">
                {whiteLabel ? "How to pay" : "Pay outside Stackivo"}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {senderName} hasn’t set up UPI payments yet. Reply to the invoice email for their UPI or
                bank details before paying.
              </p>
            </div>
          )}

          {!isPaid && !isCancelled && (
            <ReportPaymentForm
              token={token}
              senderName={senderName}
              defaultAmount={payableNow}
              today={today}
              pendingReport={
                pendingClaim
                  ? {
                      amountFormatted: fmt(Number(pendingClaim.amount), currency),
                      paidOn: pendingClaim.paid_on,
                    }
                  : null
              }
              defaultMethod={defaultClaimMethod}
            />
          )}

          <div className="rounded-2xl border bg-card p-5">
            <p className="text-sm font-semibold text-muted-foreground">Need help?</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {viewModel.seller.email ? (
                <>
                  Questions about this invoice? Email{" "}
                  <a
                    href={`mailto:${viewModel.seller.email}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {senderName}
                  </a>
                  .
                </>
              ) : (
                <>
                  Contact <span className="font-medium text-muted-foreground">{senderName}</span>{" "}
                  directly.
                </>
              )}
            </p>
          </div>
        </aside>
      </div>

      {showGrowthCta ? <StackivoGrowthCta kind="invoice" /> : null}

      {/* Phones: the pay panel sits below the whole invoice, so keep the one
          action the client came for in reach. */}
      {canPay ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-card px-4 py-3 lg:hidden">
          <Button asChild size="lg" className="w-full">
            <a href="#pay">Pay {amountFormatted}</a>
          </Button>
        </div>
      ) : null}
    </ClientShell>
  );
}
