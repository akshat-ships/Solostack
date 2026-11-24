"use client";

import * as React from "react";
import { toast } from "sonner";
import { Copy, Download, ExternalLink, Mail, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { ResponsiveModal } from "@/components/ui/responsive-modal";
import { formatMoney } from "@/lib/format";
import type { MsmeClaim } from "../claim";
import type { DemandNotice } from "../notice";
import { logDemandNoticeAction } from "../actions";

const SAMADHAAN_URL = "https://samadhaan.msme.gov.in/";

interface Props {
  invoiceId: string;
  invoiceNumber: string;
  currency: string;
  udyamNumber: string;
  claim: MsmeClaim;
  notice: DemandNotice | null;
  clientEmail: string | null;
}

/** MSMED Act status, interest so far and the demand-notice draft (Track 1.3). */
export function MsmeClaimCard(props: Props) {
  const { claim } = props;
  const [open, setOpen] = React.useState(false);
  const [body, setBody] = React.useState(props.notice?.body ?? "");
  const fmt = (n: number) => formatMoney(n, props.currency);
  const overdue = claim.daysOverdue > 0 && claim.interest > 0;

  const log = (how: "copied" | "email_opened" | "downloaded") =>
    void logDemandNoticeAction({ invoiceId: props.invoiceId, how, interest: claim.interest });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(body);
      toast.success("Notice copied");
      log("copied");
    } catch {
      toast.error("Couldn't copy — select the text and copy it manually.");
    }
  };

  const download = () => {
    const blob = new Blob([body], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `MSMED-notice-${props.invoiceNumber}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    log("downloaded");
  };

  const mailto =
    props.notice && props.clientEmail
      ? `mailto:${encodeURIComponent(props.clientEmail)}?subject=${encodeURIComponent(props.notice.subject)}&body=${encodeURIComponent(body)}`
      : null;

  return (
    <Card>
      <CardContent className="space-y-4 p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">
              MSMED Act protection
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Udyam {props.udyamNumber} · legally due {claim.dueDate}
            </p>
          </div>
          <Scale className="h-5 w-5 text-muted-foreground" />
        </div>

        {overdue ? (
          <>
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-muted-foreground">Days past legal due date</dt>
              <dd className="text-right tabular-nums">{claim.daysOverdue}</dd>
              <dt className="text-muted-foreground">Interest rate</dt>
              <dd className="text-right tabular-nums">
                {claim.annualRatePct}% p.a. (3× RBI bank rate {claim.bankRatePct}%), compounded monthly
              </dd>
              <dt className="text-muted-foreground">Interest so far (est.)</dt>
              <dd className="text-right font-semibold tabular-nums">{fmt(claim.interest)}</dd>
              <dt className="text-muted-foreground">Total you can claim</dt>
              <dd className="text-right font-semibold tabular-nums">{fmt(claim.totalClaim)}</dd>
            </dl>
            <div className="flex flex-wrap gap-2">
              {props.notice && (
                <Button size="sm" onClick={() => setOpen(true)}>
                  Draft demand notice
                </Button>
              )}
              <Button asChild size="sm" variant="outline">
                <a href={SAMADHAAN_URL} target="_blank" rel="noreferrer">
                  MSME Samadhaan <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Interest is your legal claim, not part of the invoice total. Usual order: send the
              notice, wait for the pay-by date, then file on Samadhaan with this invoice, proof of
              delivery and your Udyam certificate. Figures are a guide — confirm with a CA or lawyer
              before filing.
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            If the client pays after {claim.dueDate}, interest at 3× the RBI bank rate applies under
            section 16. Nothing to claim yet.
          </p>
        )}
      </CardContent>

      <ResponsiveModal
        open={open}
        onOpenChange={setOpen}
        className="sm:max-w-[680px]"
        title={`Demand notice — ${props.invoiceNumber}`}
        description="A draft for you to review and send yourself. Stackivo doesn't send it. Edit anything before sending."
      >
        <div className="space-y-3 pb-2">
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={18}
            className="font-mono text-xs leading-relaxed"
          />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={copy}>
              <Copy className="h-4 w-4" /> Copy
            </Button>
            {mailto ? (
              <Button asChild size="sm" variant="outline">
                <a href={mailto} onClick={() => log("email_opened")}>
                  <Mail className="h-4 w-4" /> Open in email
                </a>
              </Button>
            ) : null}
            <Button size="sm" variant="outline" onClick={download}>
              <Download className="h-4 w-4" /> Download .txt
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Send it from your own email (or as a registered letter) so you have proof of delivery.
            This draft is not legal advice.
          </p>
        </div>
      </ResponsiveModal>
    </Card>
  );
}
