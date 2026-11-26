"use client";

import * as React from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { sendInvoiceAction } from "../delivery";
import { usePaymentSetupGate } from "@/features/billing/components/payment-setup-gate";

interface SendInvoiceButtonProps {
  invoiceId: string;
  invoiceNumber: string;
  /** Rendered as compact icon-only on xs screens when true */
  compact?: boolean;
  /** GST compliance errors found on this invoice (Track 1.6); asks before sending. */
  complianceErrors?: string[];
  /** False when no UPI/bank is set — asks for a UPI ID before sending. */
  paymentReady?: boolean;
}

export function SendInvoiceButton({
  invoiceId,
  invoiceNumber,
  compact,
  complianceErrors = [],
  paymentReady = true,
}: SendInvoiceButtonProps) {
  const paymentGate = usePaymentSetupGate(paymentReady);
  const confirm = useConfirm();
  const [pending, setPending] = React.useState(false);

  async function handleSend() {
    if (complianceErrors.length > 0) {
      const ok = await confirm({
        title: `Send with ${complianceErrors.length} GST problem${complianceErrors.length === 1 ? "" : "s"}?`,
        description: `${complianceErrors.join(" ")} Once sent, the invoice can't be edited — fix these first if you can.`,
        confirmLabel: "Send anyway",
        variant: "destructive",
      });
      if (!ok) return;
    }
    if (!(await paymentGate.ensure())) return;
    setPending(true);
    try {
      const result = await sendInvoiceAction({ invoiceId });
      if (!result.ok) {
        toast.error(result.error ?? "Failed to send invoice");
      } else {
        // The action revalidates this page; a second router.refresh() only
        // re-rendered it again.
        toast.success(result.message ?? `Invoice ${invoiceNumber} sent`);
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <>
    {paymentGate.dialog}
    <Button
      size="sm"
      onClick={handleSend}
      disabled={pending}
      className={compact ? "flex-1 sm:flex-none" : undefined}
    >
      <Send className="h-4 w-4" />
      {compact ? (
        <>
          <span className="sm:hidden">Send</span>
          <span className="hidden sm:inline">Send invoice</span>
        </>
      ) : (
        "Send invoice"
      )}
    </Button>
    </>
  );
}
