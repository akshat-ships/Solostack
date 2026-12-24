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
  const hasGst = viewModel.taxMode !== "non_gst";
  const money = (amount: number) => fmt(amount, viewModel.currency);
  const taxed = viewModel.cgstAmount + viewModel.sgstAmount + viewModel.igstAmount > 0;
  const rows = (
    [
      ["Subtotal", viewModel.discount > 0 || taxed ? viewModel.subtotal : 0, ""],
      ["Discount", viewModel.discount, "-"],
      ["CGST", viewModel.cgstAmount, ""],
      ["SGST", viewModel.sgstAmount, ""],
      ["IGST", viewModel.igstAmount, ""],
      [
        "Invoice total",
        showRunningBalance && (viewModel.items.length > 1 || viewModel.discount > 0 || taxed)
          ? viewModel.totalAmount
          : 0,
        "",
      ],
      ["Less: credit notes", creditedSoFar, "-"],
      ["Received", cashSoFar, "-"],
      ["TDS deducted", tdsSoFar, "-"],
      [
        `Less: TDS${viewModel.tdsSectionLabel ? ` (${viewModel.tdsSectionLabel})` : ""}, deducted by you`,
        tdsToDeduct,
        "-",
      ],
    ] as [string, number, string][]
  )
    .filter(([, amount]) => amount > 0)
    .map(([label, amount, sign]) => [label, sign + money(amount)] as const);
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
          "grid items-start gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]",
          canPay && "pb-16 lg:pb-0",
        )}
      >
        <ClientCard className="min-w-0">
          <div className="mb-6">
            <h1 className="figure text-4xl sm:text-5xl">
              {isCancelled
                ? "This invoice was cancelled"
                : isPaid
                  ? `${fmt(invoiceTotal, currency)} paid`
                  : `${amountFormatted} ${showRunningBalance ? "left to pay" : "to pay"}`}
            </h1>
            <p className="mt-2 text-muted-foreground">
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

          {/* Who, when and where. A GST invoice has to state all of this. */}
          <dl className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-4">
            <Fact label="From">{senderName}</Fact>
            <Fact label="Bill to">{viewModel.client.name}</Fact>
            <Fact label="Invoice date">{fmtDate(viewModel.issueDate)}</Fact>
            <Fact label="Due">
              <span className={isOverdue ? "text-destructive-strong" : undefined}>
                {fmtDate(viewModel.dueDate)}
              </span>
            </Fact>
            {hasGst && !viewModel.isExport && viewModel.client.stateCode ? (
              <Fact label="Place of supply" className="col-span-2">
                {getStateName(viewModel.client.stateCode) ?? viewModel.client.stateCode} (
                {viewModel.client.stateCode})
              </Fact>
            ) : null}
          </dl>
          <div className="mt-5 grid gap-4 text-sm leading-relaxed text-muted-foreground sm:grid-cols-2">
            <PartyDetails
              lines={[
                viewModel.seller.legalName !== senderName ? viewModel.seller.legalName : null,
                ...viewModel.seller.addressLines,
                viewModel.seller.email,
                viewModel.seller.gstin ? `GSTIN ${viewModel.seller.gstin}` : null,
              ]}
            />
            <PartyDetails
              lines={[
                viewModel.client.companyName,
                ...viewModel.client.addressLines,
                viewModel.client.email,
                viewModel.client.gstin ? `GSTIN ${viewModel.client.gstin}` : null,
              ]}
            />
          </div>

          {/* The work, then what changes the total, then what is left */}
          <ul className="mt-6 border-t">
            {viewModel.items.map((item, i) => (
              <li key={i} className="flex justify-between gap-5 border-b py-3.5">
                <span className="min-w-0">
                  <span className="block whitespace-pre-line break-words">{item.description}</span>
                  <span className="block text-sm text-muted-foreground">
                    {item.quantity} at {money(item.unitPrice)}
                    {hasGst ? `, ${item.gstRate}% GST` : ""}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">{money(item.amount)}</span>
              </li>
            ))}
          </ul>
          <dl>
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-5 border-b py-3">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="shrink-0 tabular-nums">{value}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-5 py-4 text-lg font-bold">
              <dt>{isPaid ? "Total paid" : showRunningBalance ? "Left to pay" : "Amount due"}</dt>
              <dd className="shrink-0 tabular-nums">
                {money(isPaid ? viewModel.totalAmount : balanceDue)}
              </dd>
            </div>
          </dl>

          {/* Legal: amount in words, HSN/SAC, reverse charge */}
          <div className="mt-2 space-y-1.5 text-sm leading-relaxed text-muted-foreground">
            <p>{invoiceAmountInWords(viewModel.totalAmount, viewModel.currency)}</p>
            {hasGst ? (
              <p>
                {viewModel.hsnSac ? `HSN/SAC: ${viewModel.hsnSac}  ·  ` : ""}
                Tax payable on reverse charge: No
              </p>
            ) : null}
            {isBillOfSupply ? (
              <p>This is a Bill of Supply. No GST is charged on this document.</p>
            ) : !hasGst ? (
              <p>GST not applicable. Supplier not registered under GST.</p>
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

          {(viewModel.notes || viewModel.terms) && (
            <div className="mt-6 grid gap-5 border-t pt-5 sm:grid-cols-2">
              {(
                [
                  ["Notes", viewModel.notes],
                  ["Terms", viewModel.terms],
                ] as const
              ).map(([label, text]) =>
                text ? (
                  <div key={label}>
                    <h2 className="font-semibold">{label}</h2>
                    <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                      {text}
                    </p>
                  </div>
                ) : null,
              )}
            </div>
          )}

          {viewModel.seller.signature && (
            <div className="mt-8 flex justify-end text-right">
              <div className="max-w-[280px]">
                {viewModel.seller.signature.type === "type" && viewModel.seller.signature.textValue ? (
                  <p
                    className="text-3xl leading-none"
                    style={{ fontFamily: viewModel.seller.signature.fontFamily ?? "cursive" }}
                  >
                    {viewModel.seller.signature.textValue}
                  </p>
                ) : viewModel.seller.signature.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={viewModel.seller.signature.imageUrl}
                    alt="Authorised signature"
                    className="ml-auto max-h-16 max-w-full object-contain"
                  />
                ) : null}
                <p className="mt-2 text-sm font-semibold">
                  {viewModel.seller.signature.legalName ?? senderName}
                </p>
                <p className="text-sm text-muted-foreground">
                  Authorised signature
                  {viewModel.seller.signature.signedAt
                    ? `, ${fmtDate(viewModel.seller.signature.signedAt)}`
                    : ""}
                </p>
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
        </aside>
      </div>

      <p className="mt-6 text-muted-foreground">
        Something wrong with this invoice?{" "}
        {viewModel.seller.email ? (
          <>
            <a
              href={`mailto:${viewModel.seller.email}`}
              className="font-semibold text-primary underline underline-offset-2"
            >
              Tell {senderName}
            </a>{" "}
            {canPay ? "before you pay." : null}
          </>
        ) : (
          <>Tell {senderName}{canPay ? " before you pay" : ""}.</>
        )}
      </p>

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

function Fact({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="break-words font-semibold">{children}</dd>
    </div>
  );
}

function PartyDetails({ lines }: { lines: (string | null | undefined)[] }) {
  return (
    <p className="min-w-0 break-words">
      {lines.filter(Boolean).map((line, i) => (
        <span key={i} className="block">
          {line}
        </span>
      ))}
    </p>
  );
}
