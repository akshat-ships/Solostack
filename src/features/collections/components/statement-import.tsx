"use client";

import * as React from "react";
import { useActionState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { CheckCircle2, FileUp, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { formatMoney } from "@/lib/format";
import {
  previewStatementAction,
  recordStatementPaymentsAction,
  type InvoiceOption,
  type PreviewResult,
  type PreviewRow,
  type RecordResult,
} from "../bank/actions";

const AUTO = "__auto";
const NONE = "__none";

interface RowState {
  selected: boolean;
  /** AUTO = the suggested allocation; NONE = no invoice; else an invoice id. */
  choice: string;
}

const fmtDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function allocationsFor(row: PreviewRow, state: RowState, options: Map<string, InvoiceOption>) {
  if (state.choice === AUTO) return row.allocations;
  const inv = options.get(state.choice);
  if (!inv) return [];
  return [{ invoiceId: inv.id, amount: Math.round(Math.min(row.amount, inv.balance) * 100) / 100 }];
}

export function StatementImport() {
  const [preview, previewAction, previewing] = useActionState<PreviewResult | undefined, FormData>(previewStatementAction, undefined);
  const [states, setStates] = React.useState<Record<string, RowState>>({});
  const [sendReceipts, setSendReceipts] = React.useState(true);
  const [result, setResult] = React.useState<RecordResult | null>(null);
  const [recording, startRecording] = useTransition();

  const data = preview?.ok ? preview : null;
  const options = React.useMemo(() => new Map((data?.options ?? []).map((o) => [o.id, o])), [data]);

  React.useEffect(() => {
    if (!data) return;
    setResult(null);
    setStates(
      Object.fromEntries(
        data.rows.map((r) => [
          r.key,
          { selected: r.status === "matched" && r.confidence !== "low", choice: r.status === "matched" ? AUTO : NONE },
        ]),
      ),
    );
  }, [data]);

  React.useEffect(() => {
    if (preview && !preview.ok) toast.error(preview.error);
  }, [preview]);

  const chosen = data
    ? data.rows.filter((r) => r.status !== "already_recorded" && states[r.key]?.selected && allocationsFor(r, states[r.key]!, options).length > 0)
    : [];
  const chosenTotal = chosen.reduce((s, r) => s + allocationsFor(r, states[r.key]!, options).reduce((a, x) => a + x.amount, 0), 0);

  const record = () =>
    startRecording(async () => {
      const res = await recordStatementPaymentsAction({
        sendReceipts,
        items: chosen.map((r) => ({
          key: r.key,
          date: r.date,
          amount: r.amount,
          narration: r.narration,
          reference: r.reference,
          utr: r.utr,
          claimId: states[r.key]!.choice === AUTO ? r.claimId : null,
          allocations: allocationsFor(r, states[r.key]!, options),
        })),
      });
      setResult(res);
      if (!res.ok) toast.error(res.error);
      else toast.success(`${res.recorded} payment${res.recorded === 1 ? "" : "s"} recorded`);
    });

  if (result?.ok) {
    return (
      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-5 text-success-strong" />
            <h2 className="font-semibold">
              {result.recorded} payment{result.recorded === 1 ? "" : "s"} recorded · {formatMoney(result.total)}
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">
            {result.invoicesPaid > 0 ? `${result.invoicesPaid} invoice${result.invoicesPaid === 1 ? " is" : "s are"} now fully paid. ` : ""}
            Receipts were issued{sendReceipts ? " and emailed to clients" : ""}.
          </p>
          {result.problems.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm text-warning-strong">
              {result.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <Button asChild>
              <Link href="/dashboard/collectant/invoices">Back to your invoices</Link>
            </Button>
            <Button variant="outline" onClick={() => window.location.reload()}>
              Import another
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="p-6">
          <form action={previewAction} className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-2">
              <Label htmlFor="statement">Bank statement (CSV)</Label>
              <Input id="statement" name="statement" type="file" accept=".csv,text/csv,.txt" required />
              <p className="text-xs text-muted-foreground">
                Download it from net banking as CSV (HDFC, ICICI, SBI, Axis, Kotak and most others work). Got Excel? Open it and save as CSV. Nothing is recorded until you confirm.
              </p>
            </div>
            <Button type="submit" disabled={previewing}>
              {previewing ? <Loader2 className="mr-2 size-4 animate-spin" /> : <FileUp className="mr-2 size-4" />}
              Read statement
            </Button>
          </form>
        </CardContent>
      </Card>

      {data && (
        <>
          <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
            <span>{data.rows.length} credits found</span>
            <span>·</span>
            <span>{data.rows.filter((r) => r.status === "matched").length} matched</span>
            <span>·</span>
            <span>{data.rows.filter((r) => r.status === "already_recorded").length} already recorded</span>
            {data.skippedDebits > 0 && (
              <>
                <span>·</span>
                <span>{data.skippedDebits} debits ignored</span>
              </>
            )}
            {data.unreadableRows > 0 && (
              <>
                <span>·</span>
                <span>{data.unreadableRows} lines couldn&apos;t be read</span>
              </>
            )}
          </div>
          {data.skippedForeign > 0 && (
            <p className="text-xs text-muted-foreground">
              {data.skippedForeign} open invoice{data.skippedForeign === 1 ? " is" : "s are"} in a foreign currency — record those from the invoice page, where you can enter the rupee amount received.
            </p>
          )}

          <Card>
            <CardContent className="divide-y p-0">
              {data.rows.map((r) => {
                const st = states[r.key] ?? { selected: false, choice: NONE };
                const done = r.status === "already_recorded";
                const alloc = allocationsFor(r, st, options);
                const applied = alloc.reduce((s, a) => s + a.amount, 0);
                return (
                  <div key={r.key} className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center ${done ? "opacity-60" : ""}`}>
                    <div className="flex items-start gap-3 sm:w-2/5">
                      <Checkbox
                        className="mt-1"
                        aria-label="Record this payment"
                        checked={!done && st.selected}
                        disabled={done || alloc.length === 0}
                        onCheckedChange={(v) => setStates((s) => ({ ...s, [r.key]: { ...st, selected: v === true } }))}
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium tabular-nums">{formatMoney(r.amount)}</span>
                          <span className="text-xs text-muted-foreground">{fmtDate(r.date)}</span>
                        </div>
                        <p className="truncate text-xs text-muted-foreground" title={r.narration}>
                          {r.narration || r.reference || "—"}
                        </p>
                      </div>
                    </div>

                    <div className="flex-1 space-y-1">
                      {done ? (
                        <Badge variant="secondary">Already recorded</Badge>
                      ) : (
                        <>
                          <Select
                            value={st.choice}
                            onValueChange={(v) =>
                              setStates((s) => ({ ...s, [r.key]: { choice: v, selected: v !== NONE } }))
                            }
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Pick an invoice" />
                            </SelectTrigger>
                            <SelectContent>
                              {r.status === "matched" && (
                                <SelectItem value={AUTO}>
                                  {r.allocations.map((a) => options.get(a.invoiceId)?.label ?? "Invoice").join(" + ")}
                                </SelectItem>
                              )}
                              <SelectItem value={NONE}>Not an invoice payment</SelectItem>
                              {data.options.map((o) => (
                                <SelectItem key={o.id} value={o.id}>
                                  {o.label} — {formatMoney(o.payableNow)} due
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            {st.choice === AUTO && r.confidence && (
                              <Badge variant={r.confidence === "high" ? "success" : r.confidence === "medium" ? "info" : "warning"}>
                                {r.confidence === "high" ? "Strong match" : r.confidence === "medium" ? "Likely match" : "Check this"}
                              </Badge>
                            )}
                            {st.choice === AUTO && r.why && <span className="text-muted-foreground">{r.why}</span>}
                            {alloc.length > 0 && applied < r.amount - 1 && (
                              <span className="text-warning-strong">
                                {formatMoney(r.amount - applied)} is more than the invoice balance and won&apos;t be applied
                              </span>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <div className="sticky bottom-4 flex flex-col gap-3 rounded-2xl border bg-background p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <Switch id="sendReceipts" checked={sendReceipts} onCheckedChange={setSendReceipts} />
              <Label htmlFor="sendReceipts" className="text-sm">
                Email receipts to clients
              </Label>
            </div>
            <Button onClick={record} disabled={recording || chosen.length === 0}>
              {recording && <Loader2 className="mr-2 size-4 animate-spin" />}
              Record {chosen.length} payment{chosen.length === 1 ? "" : "s"} · {formatMoney(chosenTotal)}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
