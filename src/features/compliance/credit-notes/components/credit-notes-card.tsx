"use client";

import * as React from "react";
import { useActionState } from "react";
import { toast } from "sonner";
import { FileMinus2, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveModal } from "@/components/ui/responsive-modal";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { formatMoney } from "@/lib/format";
import {
  CREDIT_NOTE_REASONS,
  computeCreditNote,
  type CreditableInvoice,
} from "../compute";
import {
  cancelCreditNoteAction,
  issueCreditNoteAction,
  type CreditNoteActionResult,
} from "../actions";
import type { CreditNoteRecord } from "../server";

interface Props {
  invoiceId: string;
  invoiceNumber: string;
  currency: string;
  invoice: CreditableInvoice;
  creditNotes: CreditNoteRecord[];
  /** Cash + TDS already received — a credit beyond what's unpaid means a refund. */
  received: number;
  canIssue: boolean;
  /** Viewer/accountant: list and PDFs only. */
  readOnly?: boolean;
  today: string;
}

/** Credit notes against an invoice: list, issue, cancel, PDF (Track 1.4). */
export function CreditNotesCard(props: Props) {
  const [open, setOpen] = React.useState(false);
  const [mode, setMode] = React.useState<"partial" | "full">("partial");
  const [amount, setAmount] = React.useState("");
  const confirm = useConfirm();
  const fmt = (n: number) => formatMoney(n, props.currency);

  const [issueState, issue, issuing] = useActionState<CreditNoteActionResult | undefined, FormData>(
    issueCreditNoteAction,
    undefined,
  );
  const [cancelState, cancel, cancelling] = useActionState<CreditNoteActionResult | undefined, FormData>(
    cancelCreditNoteAction,
    undefined,
  );
  React.useEffect(() => {
    if (!issueState) return;
    if (issueState.ok) {
      toast.success(`Credit note ${issueState.number} issued`);
      setOpen(false);
      setAmount("");
    } else toast.error(issueState.error);
  }, [issueState]);
  React.useEffect(() => {
    if (!cancelState) return;
    if (cancelState.ok) toast.success(cancelState.message ?? "Cancelled");
    else toast.error(cancelState.error);
  }, [cancelState]);

  const preview = React.useMemo(() => {
    const n = Number(amount);
    if (mode === "partial" && !(n > 0)) return null;
    return computeCreditNote(
      props.invoice,
      mode === "full" ? { mode: "full" } : { mode: "partial", taxableAmount: n },
      props.today,
    );
  }, [amount, mode, props.invoice, props.today]);

  const remaining = Math.max(0, props.invoice.total - props.invoice.credited);
  const unpaid = Math.max(0, remaining - props.received);
  const refundAfter =
    preview && !("error" in preview) ? Math.max(0, preview.total - unpaid) : 0;

  if (props.creditNotes.length === 0 && !props.canIssue) return null;

  return (
    <Card id="credit-notes">
      <CardContent className="space-y-4 p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">
              Credit notes
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {props.invoice.credited > 0
                ? `${fmt(props.invoice.credited)} credited · ${fmt(remaining)} left on the invoice`
                : "Reduce this invoice after it's been issued — discount, deficiency or cancellation."}
            </p>
          </div>
          <FileMinus2 className="h-5 w-5 text-muted-foreground" />
        </div>

        {props.creditNotes.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {props.creditNotes.map((cn) => (
              <li key={cn.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className={"font-medium " + (cn.status === "cancelled" ? "line-through text-muted-foreground" : "")}>
                    {cn.number} · {fmt(cn.total)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {cn.issueDate} · {CREDIT_NOTE_REASONS.find((r) => r.value === cn.reason)?.label}
                    {cn.gstAdjusted ? ` · GST ${fmt(cn.tax)} reversed` : " · no GST adjustment"}
                    {cn.status === "cancelled" ? " · cancelled" : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button asChild size="sm" variant="ghost">
                    <a href={`/api/credit-notes/${cn.id}/pdf`} target="_blank" rel="noreferrer">
                      <Download className="h-4 w-4" /> PDF
                    </a>
                  </Button>
                  {cn.status === "issued" && !props.readOnly && (
                    <form
                      action={cancel}
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        const ok = await confirm({
                          title: `Cancel ${cn.number}?`,
                          description:
                            "The credit note stays on record as cancelled and the invoice amount goes back up. If you've already reported it in GSTR-1, ask your CA how to amend it.",
                          confirmLabel: "Cancel credit note",
                          variant: "destructive",
                        });
                        if (ok) React.startTransition(() => cancel(new FormData(form)));
                      }}
                    >
                      <input type="hidden" name="creditNoteId" value={cn.id} />
                      <Button type="submit" size="sm" variant="ghost" disabled={cancelling}>
                        Cancel
                      </Button>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {props.canIssue && remaining > 0 && (
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
            Issue credit note
          </Button>
        )}
      </CardContent>

      <ResponsiveModal
        open={open}
        onOpenChange={setOpen}
        title={`Credit note against ${props.invoiceNumber}`}
        description="Numbered in its own series (CN/financial year/number). Issued credit notes can be cancelled, not edited."
      >
        <form action={issue} className="space-y-4 pb-2">
          <input type="hidden" name="invoiceId" value={props.invoiceId} />
          <input type="hidden" name="mode" value={mode} />

          <div className="grid grid-cols-2 gap-2">
            {(["partial", "full"] as const).map((m) => (
              <Button
                key={m}
                type="button"
                variant={mode === m ? "default" : "outline"}
                size="sm"
                onClick={() => setMode(m)}
              >
                {m === "partial" ? "Part of the invoice" : `Whole remaining (${fmt(remaining)})`}
              </Button>
            ))}
          </div>

          {mode === "partial" && (
            <div className="space-y-1.5">
              <Label htmlFor="cn-amount">Amount to credit, before GST</Label>
              <Input
                id="cn-amount"
                name="taxableAmount"
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="cn-reason">Reason</Label>
            <select
              id="cn-reason"
              name="reason"
              defaultValue="post_sale_discount"
              className="block h-9 w-full rounded-lg border bg-background px-3 text-sm"
            >
              {CREDIT_NOTE_REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cn-note">Note (shown on the credit note)</Label>
            <Input id="cn-note" name="reasonNote" maxLength={300} placeholder="e.g. 10% goodwill discount agreed on 20 Nov" />
          </div>

          {preview && "error" in preview ? (
            <p className="text-xs text-destructive">{preview.error}</p>
          ) : preview ? (
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-lg border p-3 text-sm">
              <dt className="text-muted-foreground">Value</dt>
              <dd className="text-right tabular-nums">{fmt(preview.taxable)}</dd>
              {preview.cgst > 0 && (<><dt className="text-muted-foreground">CGST</dt><dd className="text-right tabular-nums">{fmt(preview.cgst)}</dd></>)}
              {preview.sgst > 0 && (<><dt className="text-muted-foreground">SGST</dt><dd className="text-right tabular-nums">{fmt(preview.sgst)}</dd></>)}
              {preview.igst > 0 && (<><dt className="text-muted-foreground">IGST</dt><dd className="text-right tabular-nums">{fmt(preview.igst)}</dd></>)}
              <dt className="font-medium">Total credit</dt>
              <dd className="text-right font-medium tabular-nums">{fmt(preview.total)}</dd>
              {!preview.gstAdjusted && (
                <p className="col-span-2 mt-1 text-xs text-warning-strong">
                  {preview.financialReason === "deadline_passed"
                    ? `GST can't be reduced: the cut-off for this invoice's year was ${preview.deadline}. This will be a commercial credit note — it lowers what the client owes, not your GST.`
                    : "This invoice had no GST, so this is a plain credit note."}
                </p>
              )}
              {preview.gstAdjusted && (
                <p className="col-span-2 mt-1 text-xs text-muted-foreground">
                  Report it in GSTR-1 by {preview.deadline} (earlier if you file your annual return first).
                </p>
              )}
              {refundAfter > 0 && (
                <p className="col-span-2 mt-1 text-xs text-warning-strong">
                  The client has already paid more than this leaves owing — you&apos;ll owe them a refund of {fmt(refundAfter)}.
                </p>
              )}
            </dl>
          ) : null}

          <Button type="submit" disabled={issuing || !preview || "error" in preview}>
            {issuing ? "Issuing…" : "Issue credit note"}
          </Button>
        </form>
      </ResponsiveModal>
    </Card>
  );
}
