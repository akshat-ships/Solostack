import { notFound } from "next/navigation";
import { after } from "next/server";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Check, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getSharedInvoice, recordInvoiceView } from "@/features/share/server";
import { ownerHasCustomBranding } from "@/features/billing/branding-check";
import { StackivoGrowthCta } from "@/components/marketing/stackivo-growth-cta";
import { resolveWhiteLabel } from "@/features/white-label/server";
import { getActiveConnectionsForOwner } from "@/features/payments/connections";
import { PublicPayOptions } from "@/features/payments/components/public-pay-options";
import { buildInvoicePdfDataByToken } from "@/features/documents/builders";
import { getInvoicePdfShareUrl } from "@/features/documents/urls";
import { invoiceAmountInWords } from "@/lib/number-to-words";
import { clientFacingInvoiceStatus } from "@/features/invoices/status";
import { getUserPaymentMethod } from "@/features/billing/payment-methods";
import { PublicUpiPanel } from "@/features/invoices/components/public-upi-panel";
import { renderUpiQrSvg } from "@/features/invoices/upi";
import { getOrCreateInvoiceVirtualAccount } from "@/features/billing/razorpay/smart-collect";
import { formatCurrencyAmount } from "@/lib/format";
import { getStateName } from "@/features/gst/state-codes";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { loadSettlement } from "@/features/invoices/record-payment";
import { computeMsmeClaim, istDateOf } from "@/features/compliance/msme/claim";
import { DEFAULT_DOCUMENT_BRAND, DOCUMENT_ON_DARK, DOCUMENT_ON_LIGHT } from "@/config/brand-colors";
import { ReportPaymentForm } from "@/features/invoices/payment-claims/components/report-payment-form";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface Props {
  params: Promise<{ token: string }>;
}

export async function generateMetadata({ params }: Props) {
  const { token } = await params;
  const data = await buildInvoicePdfDataByToken(token);
  if (!data) return { title: "Invoice not found" };
  return {
    title: `Invoice ${data.invoiceNumber} – ${data.seller.businessName}`,
    robots: { index: false, follow: false },
  };
}

export default async function PublicInvoicePage({ params }: Props) {
  const { token } = await params;
  const [shared, viewModel] = await Promise.all([
    getSharedInvoice(token),
    buildInvoicePdfDataByToken(token),
  ]);
  if (!shared || !viewModel) notFound();

  // View counter after the response — off the page's critical path, and not
  // cut off mid-write the way a bare fire-and-forget can be on serverless.
  after(() => recordInvoiceView(token));

  const status = shared.invoice.status;
  const isPaid = status === "paid";
  const isOverdue = status === "overdue";
  const isCancelled = status === "cancelled";

  const senderName = viewModel.seller.businessName ?? "Stackivo";
  // Independent reads in one round — they ran one after another, and this is
  // the page every client opens.
  // Settlement from the payment ledger (cash + TDS). The client pays
  // `payableNow`: the balance minus TDS they are expected to deduct.
  const [method, isInvoiceBranded, whiteLabel, payConnections, settlementLoaded, pendingClaimResult] = await Promise.all([
    getUserPaymentMethod(shared.invoice.user_id),
    ownerHasCustomBranding(shared.invoice.user_id),
    resolveWhiteLabel(shared.invoice.user_id, (shared.invoice as { organization_id?: string | null }).organization_id),
    getActiveConnectionsForOwner(shared.invoice.user_id),
    loadSettlement(getAdminSupabase(), shared.invoice.id),
    // Client-reported payment still waiting for the freelancer (Track 2.1).
    !isPaid && !isCancelled
      ? getAdminSupabase()
          .from("payment_claims")
          .select("amount, paid_on")
          .eq("invoice_id", shared.invoice.id)
          .eq("status", "pending")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const accent = viewModel.brandColor ?? DEFAULT_DOCUMENT_BRAND;
  const settlement = settlementLoaded?.settlement ?? null;
  const invoiceTotal = Number(shared.invoice.total_amount);
  const payableNow = settlement ? settlement.payableNow : invoiceTotal;
  const amountFormatted = fmt(payableNow, shared.invoice.currency);
  const isInrInvoice = (shared.invoice.currency || "INR").toUpperCase() === "INR";
  const isInternationalInvoice = Boolean(viewModel.isExport) || !isInrInvoice;

  // UPI QR is rendered server-side so there's no client-side bundle.
  let upiPanelProps: { qrSvg: string; vpa: string; upiUri: string } | null = null;

  if (method?.type === "upi_manual" && isInrInvoice) {
    const { svg, uri } = await renderUpiQrSvg({
      vpa: method.payout.vpa,
      payeeName: senderName,
      amount: payableNow,
      note: `Invoice ${viewModel.invoiceNumber}`,
      ref: viewModel.invoiceNumber,
    });
    upiPanelProps = { qrSvg: svg, vpa: method.payout.vpa, upiUri: uri };
  } else if (method?.type === "upi_smart" && isInrInvoice && !isPaid && payableNow > 0) {
    // Smart Collect: lazily create (or reuse) a per-invoice virtual account.
    try {
      const va = await getOrCreateInvoiceVirtualAccount(shared.invoice.id);
      const { svg, uri } = await renderUpiQrSvg({
        vpa: va.vpa,
        payeeName: senderName,
        amount: payableNow,
        note: `Invoice ${viewModel.invoiceNumber}`,
        ref: viewModel.invoiceNumber,
      });
      upiPanelProps = { qrSvg: svg, vpa: va.vpa, upiUri: uri };
    } catch {
      // VA creation failed — fall through to "Pay outside Stackivo" fallback.
    }
  }

  const fmtDate = (iso: string | null | undefined) =>
    iso
      ? new Date(iso).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "—";

  const isGstRegistered = Boolean(viewModel.seller.gstin);
  const isBillOfSupply = viewModel.taxMode === "non_gst" && isGstRegistered;
  const docLabel =
    viewModel.taxMode !== "non_gst"
      ? "Tax Invoice"
      : isGstRegistered
        ? "Bill of Supply"
        : "Invoice";
  const pdfUrl = getInvoicePdfShareUrl(token);

  const isPartiallyPaid = status === "partially_paid";
  const cashSoFar = isPaid ? 0 : (settlement?.cashReceived ?? 0);
  const tdsSoFar = isPaid ? 0 : (settlement?.tdsRecorded ?? 0);
  const paidSoFar = Math.min(cashSoFar + tdsSoFar, invoiceTotal);
  const tdsToDeduct = isPaid ? 0 : (settlement?.tdsOutstanding ?? 0);
  const creditedSoFar = isPaid ? 0 : (settlement?.credited ?? 0);
  const showRunningBalance = paidSoFar > 0 || tdsToDeduct > 0 || creditedSoFar > 0;
  const balanceDue = payableNow;

  const pendingClaimRow = pendingClaimResult.data;
  const pendingClaim = pendingClaimRow as { amount: number; paid_on: string } | null;

  // MSMED Act interest: shown to the client only if the seller opted in
  // (same switch as interest in overdue reminders).
  let msmeInterest = 0;
  if (viewModel.msmeDueDate && settlement && !isPaid && !isCancelled) {
    const { data: sellerFlags } = await getAdminSupabase()
      .from("user_profiles")
      .select("msme_interest_in_reminders")
      .eq("id", shared.invoice.user_id)
      .maybeSingle();
    if ((sellerFlags as { msme_interest_in_reminders?: boolean } | null)?.msme_interest_in_reminders) {
      const { data: paymentRows } = await getAdminSupabase()
        .from("invoice_payments")
        .select("amount, tds_amount, paid_at")
        .eq("invoice_id", shared.invoice.id);
      msmeInterest = computeMsmeClaim({
        msmeDueDate: viewModel.msmeDueDate,
        asOf: istDateOf(),
        payments: ((paymentRows as Array<{ amount: number; tds_amount: number; paid_at: string }> | null) ?? []).map((p) => ({
          amount: Number(p.amount) + Number(p.tds_amount ?? 0),
          paidOn: istDateOf(p.paid_at),
        })),
        balance: settlement.balance,
      }).interest;
    }
  }

  const statusChip = isCancelled
    ? "bg-muted text-muted-foreground border-border line-through"
    : isPaid
    ? "bg-success-subtle text-success-strong border-success-subtle"
    : isOverdue
      ? "bg-destructive-subtle text-destructive-strong border-destructive-subtle"
      : isPartiallyPaid
        ? "bg-warning-subtle text-warning-strong border-warning-subtle"
        : "bg-muted text-muted-foreground border-border";

  const statusLabel = clientFacingInvoiceStatus(status);

  return (
    <div className={cn("min-h-svh bg-muted", !isPaid && !isCancelled && payableNow > 0 && "pb-20 lg:pb-0")}>
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">

        {/* Top bar — sender identity + PDF download */}
        <div className="mb-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {viewModel.seller.logoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={viewModel.seller.logoDataUrl}
                alt={senderName}
                className="h-10 w-10 shrink-0 rounded-lg object-contain border border-border bg-white p-0.5"
              />
            ) : (
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-white"
                style={{ backgroundColor: accent }}
              >
                {senderName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{senderName}</p>
              <p className="text-xs text-muted-foreground">Sent you {/^[aeiou]/i.test(docLabel) ? "an" : "a"} {docLabel.toLowerCase()}</p>
            </div>
          </div>
          <Button asChild variant="outline" size="sm" className="shrink-0">
            <a href={pdfUrl} download={`invoice-${viewModel.invoiceNumber}.pdf`} rel="noopener">
              <Download className="h-4 w-4" />
              <span className="hidden xs:inline">Download PDF</span>
            </a>
          </Button>
        </div>

        <div className="grid gap-5 lg:grid-cols-[1fr_300px]">

          {/* ── INVOICE CARD ─────────────────────────────────────────── */}
          <div className="overflow-hidden rounded-lg border border-border bg-white shadow-sm">
            {/* Brand accent bar */}
            <div className="h-1.5 w-full" style={{ backgroundColor: accent }} />

            <div className="p-6 sm:p-8">

              {/* Invoice header — number + amount */}
              <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {docLabel}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-micro font-bold uppercase tracking-wide ${statusChip}`}
                    >
                      {isPaid && <Check className="h-3 w-3" />}
                      {statusLabel}
                    </span>
                  </div>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                    {viewModel.invoiceNumber}
                  </h1>
                  {isPaid ? (
                    <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-success-strong">
                      <Check className="h-4 w-4" />
                      Paid on {fmtDate(viewModel.paidAt)}
                    </p>
                  ) : (
                    <p className={`mt-1.5 text-sm ${isOverdue ? "font-medium text-destructive-strong" : "text-muted-foreground"}`}>
                      {isOverdue
                        ? `Overdue — was due ${fmtDate(viewModel.dueDate)}`
                        : `Due ${fmtDate(viewModel.dueDate)}`}
                    </p>
                  )}
                </div>
                <div className="shrink-0 sm:text-right">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {isPaid ? "Amount Paid" : "Amount Due"}
                  </p>
                  <p className="mt-1 text-3xl font-bold tabular-nums text-foreground">
                    {isPaid ? fmt(invoiceTotal, shared.invoice.currency) : amountFormatted}
                  </p>
                  {paidSoFar > 0 && (
                    <p className="mt-1 text-xs font-medium text-warning-strong">
                      {fmt(paidSoFar, shared.invoice.currency)} received
                    </p>
                  )}
                  {tdsToDeduct > 0 && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      After {fmt(tdsToDeduct, shared.invoice.currency)} TDS you deduct
                    </p>
                  )}
                </div>
              </div>

              {/* Parties + dates */}
              <div className="mb-8 grid gap-6 border-y border-border py-6 sm:grid-cols-3">
                {/* From */}
                <div>
                  <p className="mb-1.5 text-micro font-bold uppercase tracking-wider text-muted-foreground">
                    From
                  </p>
                  <p className="text-sm font-semibold text-foreground">{senderName}</p>
                  {viewModel.seller.legalName && viewModel.seller.legalName !== senderName && (
                    <p className="text-xs text-muted-foreground">{viewModel.seller.legalName}</p>
                  )}
                  {viewModel.seller.email && (
                    <p className="mt-0.5 text-xs text-muted-foreground">{viewModel.seller.email}</p>
                  )}
                  {viewModel.seller.addressLines.slice(0, 2).map((l, i) => (
                    <p key={i} className="text-xs text-muted-foreground">{l}</p>
                  ))}
                  {viewModel.seller.gstin && (
                    <p className="mt-0.5 text-xs text-muted-foreground">GSTIN: {viewModel.seller.gstin}</p>
                  )}
                </div>

                {/* Billed to */}
                <div>
                  <p className="mb-1.5 text-micro font-bold uppercase tracking-wider text-muted-foreground">
                    Billed To
                  </p>
                  <p className="text-sm font-semibold text-foreground">{viewModel.client.name}</p>
                  {viewModel.client.companyName && (
                    <p className="text-xs text-muted-foreground">{viewModel.client.companyName}</p>
                  )}
                  {viewModel.client.email && (
                    <p className="mt-0.5 text-xs text-muted-foreground">{viewModel.client.email}</p>
                  )}
                  {viewModel.client.addressLines.map((line) => (
                    <p key={line} className="text-xs text-muted-foreground">{line}</p>
                  ))}
                  {viewModel.client.gstin && (
                    <p className="mt-0.5 text-xs text-muted-foreground">GSTIN: {viewModel.client.gstin}</p>
                  )}
                </div>

                {/* Dates */}
                <div className="sm:text-right">
                  <p className="mb-1.5 text-micro font-bold uppercase tracking-wider text-muted-foreground">
                    Details
                  </p>
                  <dl className="space-y-1">
                    <div className="flex justify-between gap-3 text-xs sm:justify-end">
                      <dt className="text-muted-foreground">Issue date</dt>
                      <dd className="font-medium text-muted-foreground">{fmtDate(viewModel.issueDate)}</dd>
                    </div>
                    <div className="flex justify-between gap-3 text-xs sm:justify-end">
                      <dt className="text-muted-foreground">Due date</dt>
                      <dd className={`font-medium ${isOverdue ? "text-destructive-strong" : "text-muted-foreground"}`}>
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
                          {getStateName(viewModel.client.stateCode) ?? viewModel.client.stateCode} ({viewModel.client.stateCode})
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                </div>
              </div>

              {/* Line items */}
              <div className="mb-6 overflow-x-auto">
                <table className="w-full min-w-[400px] text-sm">
                  <thead>
                    <tr className="border-b border-border text-micro font-bold uppercase tracking-wider text-muted-foreground">
                      <th className="pb-2.5 text-left">Description</th>
                      <th className="pb-2.5 w-12 text-right">Qty</th>
                      <th className="pb-2.5 w-32 pr-6 text-right">Rate</th>
                      {viewModel.taxMode !== "non_gst" && (
                        <th className="pb-2.5 w-16 pr-4 text-right">GST</th>
                      )}
                      <th className="pb-2.5 w-32 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewModel.items.map((item, i) => (
                      <tr key={i} className="border-b border-border last:border-0">
                        <td className="py-3 pr-4 text-foreground">{item.description}</td>
                        <td className="py-3 text-right tabular-nums text-muted-foreground">
                          {item.quantity}
                        </td>
                        <td className="py-3 pr-6 text-right tabular-nums text-muted-foreground">
                          {fmt(item.unitPrice, viewModel.currency)}
                        </td>
                        {viewModel.taxMode !== "non_gst" && (
                          <td className="py-3 pr-4 text-right tabular-nums text-muted-foreground">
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
                        Less: TDS{viewModel.tdsSectionLabel ? ` (${viewModel.tdsSectionLabel})` : ""}, deducted by you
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
                    {viewModel.msmeUdyamNumber}). Payment is due by {fmtDate(viewModel.msmeDueDate)};
                    delayed payment attracts compound interest at three times the RBI bank rate
                    (section 16).
                    {msmeInterest > 0
                      ? ` Interest accrued so far (estimate): ${fmt(msmeInterest, shared.invoice.currency)}.`
                      : ""}
                  </p>
                ) : null}
              </div>

              {/* Notes / Terms */}
              {(viewModel.notes || viewModel.terms) && (
                <div className="mt-6 grid gap-4 border-t border-border pt-6 sm:grid-cols-2">
                  {viewModel.notes && (
                    <div>
                      <p className="mb-1 text-micro font-bold uppercase tracking-wider text-muted-foreground">
                        Notes
                      </p>
                      <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                        {viewModel.notes}
                      </p>
                    </div>
                  )}
                  {viewModel.terms && (
                    <div>
                      <p className="mb-1 text-micro font-bold uppercase tracking-wider text-muted-foreground">
                        Terms
                      </p>
                      <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                        {viewModel.terms}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {viewModel.seller.signature && (
                <div className="mt-8 border-t border-border pt-6">
                  <p className="mb-3 text-micro font-bold uppercase tracking-wider text-muted-foreground">
                    Authorised signature
                  </p>
                  <div className="w-full max-w-[280px]">
                    <div className="flex h-20 items-end border-b border-border pb-2">
                      {viewModel.seller.signature.type === "type" &&
                      viewModel.seller.signature.textValue ? (
                        <p
                          className="text-3xl leading-none text-foreground"
                          style={{
                            fontFamily:
                              viewModel.seller.signature.fontFamily ?? "cursive",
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
            </div>
          </div>

          {/* ── SIDEBAR ──────────────────────────────────────────────── */}
          <aside id="pay" className="scroll-mt-4 space-y-4">
            {isCancelled ? (
              <div className="rounded-lg border border-border bg-white p-5 shadow-sm">
                <p className="text-sm font-semibold text-foreground">Invoice cancelled</p>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  This invoice has been cancelled by {senderName} and is no longer
                  payable. If you have questions, reply to the email it came from.
                </p>
              </div>
            ) : isInternationalInvoice ? (
              isPaid ? (
                <div className="rounded-lg border border-success-subtle bg-success-subtle p-5 text-center shadow-sm">
                  <Check className="mx-auto mb-2 h-7 w-7 text-success-strong" />
                  <p className="text-sm font-semibold text-success-strong">
                    This invoice has been paid.
                  </p>
                  <p className="mt-1 text-xs text-success-strong">
                    Thank you. No further action is needed.
                  </p>
                </div>
              ) : payConnections.length > 0 ? (
                <PublicPayOptions connections={payConnections} compact />
              ) : (
                <div className="rounded-lg border border-border bg-white p-5 shadow-sm">
                  <p className="text-sm font-semibold text-foreground">Pay internationally</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    {senderName} hasn’t connected an international payment method yet.
                    Reply to the invoice email for bank transfer or platform details.
                  </p>
                </div>
              )
            ) : (method?.type === "upi_manual" || method?.type === "upi_smart") &&
              upiPanelProps ? (
              <PublicUpiPanel
                qrSvg={upiPanelProps.qrSvg}
                vpa={upiPanelProps.vpa}
                upiUri={upiPanelProps.upiUri}
                amountFormatted={amountFormatted}
                invoiceNumber={viewModel.invoiceNumber}
                alreadyPaid={isPaid}
                payeeName={senderName}
              />
            ) : (
              <div className="rounded-lg border border-border bg-white p-5 shadow-sm">
                <p className="text-sm font-semibold text-foreground">{whiteLabel ? "How to pay" : "Pay outside Stackivo"}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {senderName} hasn’t set up UPI payments yet. Reply to the invoice
                  email for their UPI or bank details before paying.
                </p>
              </div>
            )}

            {!isPaid && !isCancelled && (
              <ReportPaymentForm
                token={token}
                senderName={senderName}
                defaultAmount={payableNow}
                today={istDateOf()}
                pendingReport={
                  pendingClaim
                    ? { amountFormatted: fmt(Number(pendingClaim.amount), shared.invoice.currency), paidOn: pendingClaim.paid_on }
                    : null
                }
                defaultMethod={method?.type === "upi_manual" || method?.type === "upi_smart" ? "upi" : "bank_transfer"}
              />
            )}

            <div className="rounded-lg border border-border bg-white p-4 shadow-sm">
              <p className="text-sm font-semibold text-muted-foreground">Need help?</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {viewModel.seller.email ? (
                  <>
                    Questions about this invoice? Email{" "}
                    <a href={`mailto:${viewModel.seller.email}`} className="font-medium text-primary hover:underline">
                      {senderName}
                    </a>
                    .
                  </>
                ) : (
                  <>
                    Contact <span className="font-medium text-muted-foreground">{senderName}</span> directly.
                  </>
                )}
              </p>
            </div>
          </aside>
        </div>

        {!isInvoiceBranded ? <StackivoGrowthCta kind="invoice" /> : null}

        {/* Footer */}
        <footer className="mt-8 flex items-center justify-between text-xs text-muted-foreground">
          <p>
            Sent by{" "}
            <span className="font-medium text-muted-foreground">{senderName}</span>
          </p>
          {whiteLabel ? null : (
            <p>
              Powered by{" "}
              <Link href="/" className="font-medium text-muted-foreground hover:underline underline-offset-2">
                Stackivo
              </Link>
            </p>
          )}
        </footer>
      </div>

      {/* Phones: the pay panel sits below the whole invoice (~2 screens
          down), so keep the one action the client came for in reach. */}
      {!isPaid && !isCancelled && payableNow > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-white/95 px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur lg:hidden">
          <a
            href="#pay"
            className="flex h-11 w-full items-center justify-center rounded-lg text-sm font-semibold"
            style={{ backgroundColor: accent, color: readableOn(accent) }}
          >
            Pay {amountFormatted}
          </a>
        </div>
      ) : null}
    </div>
  );
}

function fmt(value: number, currency: string): string {
  return formatCurrencyAmount(value, currency);
}

/** White or near-black text, whichever reads on the brand colour (WCAG luminance). */
function readableOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return DOCUMENT_ON_DARK;
  const n = parseInt(m[1], 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  // Contrast vs white is 1.05/(L+0.05); vs #111 is (L+0.05)/0.0559.
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.0559 ? DOCUMENT_ON_DARK : DOCUMENT_ON_LIGHT;
}
