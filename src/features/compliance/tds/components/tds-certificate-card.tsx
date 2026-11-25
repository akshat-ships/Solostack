"use client";

import * as React from "react";
import { useActionState } from "react";
import { toast } from "sonner";
import { FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/format";
import { setTdsCertificateAction, type TdsCertificateResult } from "../actions";

interface Props {
  invoiceId: string;
  currency: string;
  section: string | null;
  ratePct: number | null;
  expected: number;
  deducted: number;
  status: "not_applicable" | "pending" | "received";
  certificateRef: string | null;
  receivedAt: string | null;
  readOnly?: boolean;
}

/** TDS summary + Form 16A tracking on the invoice detail page. */
export function TdsCertificateCard(props: Props) {
  const [state, action, pending] = useActionState<TdsCertificateResult | undefined, FormData>(
    setTdsCertificateAction,
    undefined,
  );
  React.useEffect(() => {
    if (state && !state.ok) toast.error(state.error);
    if (state?.ok) toast.success("Certificate status updated");
  }, [state]);

  const received = props.status === "received";
  const fmt = (n: number) => formatMoney(n, props.currency);

  return (
    <Card>
      <CardContent className="space-y-4 p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">
              TDS
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {props.section ?? "TDS"}
              {props.ratePct != null ? ` · ${props.ratePct}% (estimate)` : ""}
            </p>
          </div>
          <FileCheck2 className="h-5 w-5 text-muted-foreground" />
        </div>

        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">Expected</dt>
          <dd className="text-right tabular-nums">{fmt(props.expected)}</dd>
          <dt className="text-muted-foreground">Deducted by client</dt>
          <dd className="text-right tabular-nums">{fmt(props.deducted)}</dd>
          <dt className="text-muted-foreground">Form 16A</dt>
          <dd className={"text-right font-medium " + (received ? "text-success" : "text-warning-strong")}>
            {received ? "Received" : props.deducted > 0 ? "Pending" : "Not due yet"}
          </dd>
          {received && props.certificateRef ? (
            <>
              <dt className="text-muted-foreground">Certificate no.</dt>
              <dd className="text-right font-mono text-xs">{props.certificateRef}</dd>
            </>
          ) : null}
        </dl>

        {props.deducted > 0 && !props.readOnly && (
          <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input type="hidden" name="invoiceId" value={props.invoiceId} />
            <input type="hidden" name="received" value={received ? "false" : "true"} />
            {!received && (
              <Input
                name="reference"
                placeholder="Certificate number (optional)"
                maxLength={120}
                className="sm:max-w-xs"
              />
            )}
            <Button type="submit" size="sm" variant={received ? "ghost" : "outline"} disabled={pending}>
              {received ? "Mark as not received" : "Mark Form 16A received"}
            </Button>
          </form>
        )}

        <p className="text-xs leading-relaxed text-muted-foreground">
          Check the deduction appears in your Form 26AS / AIS before you file. Amounts here are
          estimates — confirm with your CA.
        </p>
      </CardContent>
    </Card>
  );
}
