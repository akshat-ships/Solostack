"use client";

import * as React from "react";
import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarCheck, Loader2, Plus, Receipt, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { formatMoney } from "@/lib/format";
import { computeSchedule, MAX_MILESTONES, SCHEDULE_PRESETS, validateSchedule, type ScheduleRowInput } from "../schedule";
import { raiseMilestoneInvoiceAction, saveScheduleAction } from "../actions";
import type { MilestoneView } from "../server";

interface Props {
  proposalId: string;
  proposalTitle?: string;
  /** Draft/sent/viewed and nothing invoiced: the schedule can be edited. */
  editable: boolean;
  /** Accepted/converted: milestones can be invoiced. */
  billable: boolean;
  hasClient: boolean;
  readOnly: boolean;
  subtotal: number;
  currency: string;
  plusGst: boolean;
  milestones: MilestoneView[];
}

const toInput = (m: MilestoneView): ScheduleRowInput => ({ label: m.label, kind: m.kind, value: m.value, onAcceptance: m.onAcceptance });

export function PaymentScheduleCard(props: Props) {
  const { milestones, editable, billable, readOnly } = props;
  const [editing, setEditing] = React.useState(false);
  if (milestones.length === 0 && !(editable && !readOnly)) return null;
  const showEditor = editable && !readOnly && (editing || milestones.length === 0);

  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-semibold">
              <CalendarCheck className="size-4 text-muted-foreground" />
              Payment schedule{props.proposalTitle ? ` · ${props.proposalTitle}` : ""}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {billable
                ? "The client agreed to this schedule. Raise each invoice when that stage is done."
                : "Split the fee into a deposit and milestones. The client sees this on the proposal, and the deposit is invoiced the moment they accept."}
            </p>
          </div>
          {editable && !readOnly && milestones.length > 0 && !editing ? (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              Edit
            </Button>
          ) : null}
        </div>
        {showEditor ? (
          <ScheduleEditor {...props} onDone={() => setEditing(false)} />
        ) : (
          <ScheduleStatus {...props} />
        )}
      </CardContent>
    </Card>
  );
}

function ScheduleEditor({ proposalId, subtotal, currency, plusGst, milestones, onDone }: Props & { onDone: () => void }) {
  const router = useRouter();
  const [rows, setRows] = React.useState<ScheduleRowInput[]>(() => milestones.map(toInput));
  const [pending, start] = useTransition();
  const validation = rows.length ? validateSchedule(rows, subtotal) : null;
  const computed = validation?.ok ? computeSchedule(validation.rows, subtotal) : null;

  const set = (i: number, patch: Partial<ScheduleRowInput>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const save = (next: ScheduleRowInput[]) =>
    start(async () => {
      const res = await saveScheduleAction(proposalId, next);
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(res.message);
        onDone();
        router.refresh();
      }
    });

  if (subtotal <= 0) {
    return <p className="text-sm text-muted-foreground">Add line items to the proposal and save it, then set the payment schedule here.</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {SCHEDULE_PRESETS.map((p) => (
          <Button key={p.key} type="button" variant="outline" size="sm" onClick={() => setRows(p.rows.map((r) => ({ ...r })))}>
            {p.label}
          </Button>
        ))}
      </div>

      {rows.length > 0 && (
        <ol className="space-y-2">
          {rows.map((r, i) => {
            const isBalance = r.kind === "balance";
            return (
              <li key={i} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center">
                <span className="hidden w-6 text-sm text-muted-foreground sm:block">{i + 1}</span>
                <Input
                  aria-label="Payment name"
                  className="sm:w-48"
                  value={r.label}
                  maxLength={120}
                  onChange={(e) => set(i, { label: e.target.value })}
                />
                {isBalance ? (
                  <span className="flex-1 text-sm text-muted-foreground">Whatever is left</span>
                ) : (
                  <div className="flex flex-1 items-center gap-2">
                    <Select value={r.kind} onValueChange={(v) => set(i, { kind: v as "percent" | "fixed" })}>
                      <SelectTrigger className="w-28" aria-label="Type">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="percent">%</SelectItem>
                        <SelectItem value="fixed">{currency}</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input
                      aria-label={r.kind === "percent" ? "Percent" : "Amount"}
                      className="w-32"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.01"
                      value={r.value ?? ""}
                      onChange={(e) => set(i, { value: e.target.value === "" ? null : Number(e.target.value) })}
                    />
                  </div>
                )}
                <span className="text-sm font-medium tabular-nums sm:w-32 sm:text-right">
                  {computed ? formatMoney(computed[i]!.amount, currency) : "—"}
                </span>
                {i === 0 && !isBalance ? (
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Switch checked={r.onAcceptance} onCheckedChange={(v) => set(0, { onAcceptance: v })} aria-label="Due on acceptance" />
                    On accept
                  </label>
                ) : (
                  <span className="hidden w-24 sm:block" />
                )}
                {!isBalance ? (
                  <Button type="button" variant="ghost" size="icon" aria-label="Remove" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>
                    <Trash2 className="size-4" />
                  </Button>
                ) : (
                  <span className="hidden w-9 sm:block" />
                )}
              </li>
            );
          })}
        </ol>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={rows.length >= MAX_MILESTONES}
          onClick={() =>
            setRows((rs) => {
              const milestone: ScheduleRowInput = { label: `Milestone ${rs.length || 1}`, kind: "percent", value: 25, onAcceptance: false };
              if (rs.length === 0) return [{ label: "Deposit", kind: "percent", value: 30, onAcceptance: true }, { label: "Balance", kind: "balance", value: null, onAcceptance: false }];
              return [...rs.slice(0, -1), milestone, rs[rs.length - 1]!];
            })
          }
        >
          <Plus className="mr-1 size-4" />
          {rows.length === 0 ? "Add a schedule" : "Add milestone"}
        </Button>
        <span className="text-xs text-muted-foreground">
          Of {formatMoney(subtotal, currency)}
          {plusGst ? " before GST — GST is added on each invoice" : ""}.
        </span>
      </div>

      {validation && !validation.ok ? <p className="text-sm text-destructive-strong">{validation.error}</p> : null}

      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={pending || !(validation?.ok ?? milestones.length > 0)} onClick={() => save(rows)}>
          {pending && <Loader2 className="mr-2 size-4 animate-spin" />}
          {rows.length === 0 ? "Remove schedule" : "Save schedule"}
        </Button>
        {milestones.length > 0 ? (
          <Button type="button" variant="ghost" disabled={pending} onClick={onDone}>
            Cancel
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">Save the proposal first if you changed its line items — amounts follow the saved total.</p>
    </div>
  );
}

function statusOf(m: MilestoneView): { label: string; variant: "secondary" | "info" | "success" | "warning" } {
  if (m.status === "cancelled") return { label: "Cancelled", variant: "secondary" };
  if (!m.invoice) return { label: "Scheduled", variant: "secondary" };
  if (m.invoice.status === "paid") return { label: "Paid", variant: "success" };
  if (m.invoice.status === "cancelled") return { label: "Invoice cancelled", variant: "warning" };
  if (m.invoice.status === "partially_paid") return { label: "Part-paid", variant: "info" };
  if (m.invoice.status === "overdue") return { label: "Overdue", variant: "warning" };
  return { label: "Invoiced", variant: "info" };
}

function ScheduleStatus({ milestones, billable, hasClient, readOnly, currency, plusGst }: Props) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [, start] = useTransition();
  const raise = (id: string) => {
    setBusy(id);
    start(async () => {
      const res = await raiseMilestoneInvoiceAction(id);
      setBusy(null);
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(res.message);
        router.refresh();
      }
    });
  };
  const total = milestones.reduce((s, m) => s + m.amount, 0);
  const paid = milestones.filter((m) => m.invoice?.status === "paid").reduce((s, m) => s + m.amount, 0);

  return (
    <div className="space-y-3">
      <ol className="divide-y rounded-lg border">
        {milestones.map((m) => {
          const st = statusOf(m);
          const canRaise = billable && !readOnly && m.status !== "cancelled" && (!m.invoice || m.invoice.status === "cancelled");
          return (
            <li key={m.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{m.label}</span>
                  <Badge variant={st.variant}>{st.label}</Badge>
                  {m.onAcceptance ? <span className="text-xs text-muted-foreground">Due on acceptance</span> : null}
                </div>
                <p className="text-xs text-muted-foreground">
                  {formatMoney(m.amount, currency)}
                  {plusGst ? " + GST" : ""} · {Number.isInteger(m.share) ? m.share : m.share.toFixed(1)}%
                  {m.invoice && m.invoice.status !== "cancelled" ? ` · ${m.invoice.number}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                {m.invoice && m.invoice.status !== "cancelled" ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/dashboard/invoices/${m.invoice.id}`}>Open invoice</Link>
                  </Button>
                ) : null}
                {canRaise ? (
                  <Button size="sm" disabled={!hasClient || busy !== null} onClick={() => raise(m.id)} title={hasClient ? undefined : "Add a client to the proposal first"}>
                    {busy === m.id ? <Loader2 className="mr-1 size-4 animate-spin" /> : <Receipt className="mr-1 size-4" />}
                    Invoice now
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      {billable ? (
        <p className="text-xs text-muted-foreground">
          {formatMoney(paid, currency)} of {formatMoney(total, currency)} paid{plusGst ? " (before GST)" : ""}. “Invoice now” creates the invoice and emails it to the client.
        </p>
      ) : null}
    </div>
  );
}
