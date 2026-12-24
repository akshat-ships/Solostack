"use client";

import * as React from "react";
import { useActionState } from "react";
import { CheckCircle2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CLAIM_METHODS } from "../validate";
import { submitPaymentClaimAction, type ClaimSubmitResult } from "../public-actions";

/**
 * Public invoice page: "Already paid? Let {sender} know" (Track 2.1).
 * Shows a waiting state while a report is pending.
 */
export function ReportPaymentForm({
  token,
  senderName,
  defaultAmount,
  today,
  pendingReport,
  defaultMethod = "upi",
}: {
  token: string;
  senderName: string;
  defaultAmount: number;
  today: string;
  pendingReport: { amountFormatted: string; paidOn: string } | null;
  defaultMethod?: "upi" | "bank_transfer";
}) {
  const action = React.useMemo(() => submitPaymentClaimAction.bind(null, token), [token]);
  const [state, submit, pending] = useActionState<ClaimSubmitResult | undefined, FormData>(action, undefined);
  const [open, setOpen] = React.useState(false);
  const [method, setMethod] = React.useState<string>(defaultMethod);

  if (state?.ok) {
    return (
      <div className="rounded-2xl border border-success-subtle bg-success-subtle p-4 text-sm">
        <p className="flex items-center gap-2 font-semibold text-success-strong">
          <CheckCircle2 className="h-4 w-4" /> Thanks. {senderName} has been told.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">You&apos;ll get a receipt by email once they confirm the payment.</p>
      </div>
    );
  }

  if (pendingReport && !open) {
    return (
      <div className="rounded-2xl border bg-card p-4 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <Clock className="h-4 w-4 text-muted-foreground" /> Payment of {pendingReport.amountFormatted} reported on {pendingReport.paidOn}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Waiting for {senderName} to confirm it.{" "}
          <button type="button" className="underline" onClick={() => setOpen(true)}>
            Report another payment
          </button>
        </p>
      </div>
    );
  }

  if (!open) {
    return (
      <div className="space-y-2">
        <Button type="button" size="lg" className="w-full" onClick={() => setOpen(true)}>
          I’ve paid this
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          This tells {senderName}. You get a receipt once they confirm it.
        </p>
      </div>
    );
  }

  return (
    <form action={submit} className="space-y-3 rounded-2xl border bg-card p-4">
      <p className="text-sm font-semibold">Tell {senderName} you&apos;ve paid</p>
      {/* Honeypot */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="rp-amount">Amount paid</Label>
          <Input id="rp-amount" name="amount" type="number" min="1" step="0.01" required defaultValue={defaultAmount || undefined} inputMode="decimal" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rp-date">Paid on</Label>
          <Input id="rp-date" name="paidOn" type="date" required max={today} defaultValue={today} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="rp-method">How</Label>
        <select
          id="rp-method"
          name="method"
          value={method}
          onChange={(e) => setMethod(e.target.value)}
          className="block h-9 w-full rounded-lg border bg-background px-3 text-sm"
        >
          {CLAIM_METHODS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      </div>
      {method !== "cash" && (
        <div className="space-y-1.5">
          <Label htmlFor="rp-ref">{method === "upi" ? "UPI transaction ID / UTR" : method === "cheque" ? "Cheque number" : "UTR / reference number"}</Label>
          <Input id="rp-ref" name="reference" maxLength={60} autoComplete="off" placeholder={method === "upi" ? "12-digit UTR from your UPI app" : undefined} />
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="rp-name">Paid from (name on the account, optional)</Label>
        <Input id="rp-name" name="payerName" maxLength={120} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="rp-note">Note (optional)</Label>
        <Input id="rp-note" name="note" maxLength={500} placeholder="e.g. TDS of ₹10,000 deducted" />
      </div>
      {state && !state.ok && <p className="text-xs text-destructive">{state.error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
