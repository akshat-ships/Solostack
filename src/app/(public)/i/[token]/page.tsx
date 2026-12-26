import { notFound } from "next/navigation";
import { after } from "next/server";
import { getSharedInvoice, recordInvoiceView } from "@/features/share/server";
import { ownerHasCustomBranding } from "@/features/billing/branding-check";
import { resolveWhiteLabel } from "@/features/white-label/server";
import { getActiveConnectionsForOwner } from "@/features/payments/connections";
import { buildInvoicePdfDataByToken } from "@/features/documents/builders";
import { getInvoicePdfShareUrl } from "@/features/documents/urls";
import { getUserPaymentMethod } from "@/features/billing/payment-methods";
import { PLATFORM_RAILS_ON } from "@/features/billing/platform-rails";
import { renderUpiQrSvg } from "@/features/invoices/upi";
import { getOrCreateInvoiceVirtualAccount } from "@/features/billing/razorpay/smart-collect";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { loadSettlement } from "@/features/invoices/record-payment";
import { computeMsmeClaim, istDateOf } from "@/features/compliance/msme/claim";
import { PublicInvoiceView } from "@/features/share/components/public-invoice-view";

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
  const settlement = settlementLoaded?.settlement ?? null;
  const invoiceTotal = Number(shared.invoice.total_amount);
  const payableNow = settlement ? settlement.payableNow : invoiceTotal;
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
  } else if (PLATFORM_RAILS_ON && method?.type === "upi_smart" && isInrInvoice && !isPaid && payableNow > 0) {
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

  const cashSoFar = isPaid ? 0 : (settlement?.cashReceived ?? 0);
  const tdsSoFar = isPaid ? 0 : (settlement?.tdsRecorded ?? 0);
  const tdsToDeduct = isPaid ? 0 : (settlement?.tdsOutstanding ?? 0);
  const creditedSoFar = isPaid ? 0 : (settlement?.credited ?? 0);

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

  return (
    <PublicInvoiceView
      token={token}
      viewModel={viewModel}
      status={status}
      currency={shared.invoice.currency}
      invoiceTotal={invoiceTotal}
      payableNow={payableNow}
      cashSoFar={cashSoFar}
      tdsSoFar={tdsSoFar}
      tdsToDeduct={tdsToDeduct}
      creditedSoFar={creditedSoFar}
      msmeInterest={msmeInterest}
      isInternationalInvoice={isInternationalInvoice}
      payConnections={payConnections}
      upiPanelProps={upiPanelProps}
      paysDirectly={method?.type === "upi_manual"}
      pendingClaim={pendingClaim}
      defaultClaimMethod={method?.type === "upi_manual" || method?.type === "upi_smart" ? "upi" : "bank_transfer"}
      today={istDateOf()}
      pdfUrl={getInvoicePdfShareUrl(token)}
      showGrowthCta={!isInvoiceBranded}
      whiteLabel={Boolean(whiteLabel)}
    />
  );
}
