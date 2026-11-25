"use client";

import * as React from "react";
import { useActionState } from "react";
import { toast } from "sonner";
import { HandCoins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/lib/format";
import { CLAIM_METHODS } from "../validate";
import {
  confirmPaymentClaimAction,
  rejectPaymentClaimAction,
  type ClaimDecisionResult,
} from "../actions";

export interface ClaimView {
  id: string;
  amount: number;
  currency: string;
  paidOn: string;
  method: string;
  reference: string | null;
  payerName: string | null;
  note: string | null;
  status: "pending" | "confirmed" | "rejected";
  rejectReason: string | null;
  createdAt: string;
}

/** Client-reported payments on the invoice page: confirm / reject (Track 2.1). */
export function PaymentClaimsCard({
  claims,
  readOnly,
  tdsOutstanding,
}: {
  claims: ClaimView[];
  readOnly: boolean;
  tdsOutstanding: number;
}) {
  if (claims.length === 0) return null;
  const pending = claims.filter((c) => c.status === "pending");
  const decided = claims.filter((c) => c.status !== "pending").slice(0, 5);
  return (
    <Card className={pending.length ? "border-warning-subtle" : undefined}>
      <CardContent className="space-y-4 p-4 sm:p-6">
        <div className="flex items-center justify-between">
          <p className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">
            Reported by client{pending.length ? ` · ${pending.length} to check` : ""}
          </p>
          <HandCoins className="h-5 w-5 text-muted-foreground" />
        </div>
        {pending.map((c) => (
          <PendingClaim key={c.id} claim={c} readOnly={readOnly} tdsOutstanding={tdsOutstanding} />
        ))}
        {decided.length > 0 && (
          <ul className="space-y-1 text-xs text-muted-foreground">
            {decided.map((c) => (
              <li key={c.id}>
                {formatMoney(c.amount, c.currency)} on {c.paidOn}
                {c.reference ? ` · ${c.reference}` : ""} — {c.status === "confirmed" ? "confirmed" : `rejected${c.rejectReason ? `: ${c.rejectReason}` : ""}`}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function PendingClaim({ claim, readOnly, tdsOutstanding }: { claim: ClaimView; readOnly: boolean; tdsOutstanding: number }) {
  const [mode, setMode] = React.useState<"view" | "confirm" | "reject">("view");
  const [confirmState, confirm, confirming] = useActionState<ClaimDecisionResult | undefined, FormData>(confirmPaymentClaimAction, undefined);
  const [rejectState, reject, rejecting] = useActionState<ClaimDecisionResult | undefined, FormData>(rejectPaymentClaimAction, undefined);
  React.useEffect(() => {
    const s = confirmState ?? rejectState;
    if (!s) return;
    if (s.ok) toast.success(s.message);
    else toast.error(s.error);
  }, [confirmState, rejectState]);
  const fmt = (n: number) => formatMoney(n, claim.currency);

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Amount</dt>
        <dd className="font-semibold tabular-nums">{fmt(claim.amount)}</dd>
        <dt className="text-muted-foreground">Paid on</dt>
        <dd>{claim.paidOn} · {CLAIM_METHODS.find((m) => m.value === claim.method)?.label ?? claim.method}</dd>
        {claim.reference && (
          <>
            <dt className="text-muted-foreground">UTR / ref</dt>
            <dd className="font-mono text-xs">{claim.reference}</dd>
          </>
        )}
        {claim.payerName && (
          <>
            <dt className="text-muted-foreground">From</dt>
            <dd>{claim.payerName}</dd>
          </>
        )}
        {claim.note && (
          <>
            <dt className="text-muted-foreground">Note</dt>
            <dd className="text-xs">{claim.note}</dd>
          </>
        )}
      </dl>
      <p className="text-xs text-muted-foreground">Check your bank or UPI app for this credit before confirming. Reminders are paused meanwhile.</p>

      {!readOnly && mode === "view" && (
        <div className="flex gap-2">
          <Button size="sm" onClick={() => setMode("confirm")}>I received it</Button>
          <Button size="sm" variant="outline" onClick={() => setMode("reject")}>Can&apos;t find it</Button>
        </div>
      )}

      {!readOnly && mode === "confirm" && (
        <form action={confirm} className="space-y-2">
          <input type="hidden" name="claimId" value={claim.id} />
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor={`c-amt-${claim.id}`}>Amount received</Label>
              <Input id={`c-amt-${claim.id}`} name="amount" type="number" step="0.01" min="0.01" defaultValue={claim.amount} />
            </div>
            {tdsOutstanding > 0 && (
              <div className="space-y-1">
                <Label htmlFor={`c-tds-${claim.id}`}>TDS deducted</Label>
                <Input id={`c-tds-${claim.id}`} name="tdsAmount" type="number" step="0.01" min="0" defaultValue={tdsOutstanding} />
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <Button size="sm" type="submit" disabled={confirming}>{confirming ? "Recording…" : "Confirm & send receipt"}</Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => setMode("view")}>Back</Button>
          </div>
        </form>
      )}

      {!readOnly && mode === "reject" && (
        <form action={reject} className="space-y-2">
          <input type="hidden" name="claimId" value={claim.id} />
          <div className="space-y-1">
            <Label htmlFor={`c-why-${claim.id}`}>Message to the client (optional)</Label>
            <Input id={`c-why-${claim.id}`} name="reason" maxLength={300} placeholder="e.g. No credit with this UTR in my account yet" />
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" name="notifyClient" value="true" defaultChecked /> Email the client
          </label>
          <input type="hidden" name="notifyClient" value="false" />
          <div className="flex gap-2">
            <Button size="sm" type="submit" variant="outline" disabled={rejecting}>{rejecting ? "Saving…" : "Reject report"}</Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => setMode("view")}>Back</Button>
          </div>
        </form>
      )}
    </div>
  );
}
