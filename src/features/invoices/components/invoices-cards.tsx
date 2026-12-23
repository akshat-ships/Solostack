"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { FilterPills } from "@/components/shared/filter-pills";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { InvoiceRecord } from "../server";
import { invoiceSettlement, isLate, matchesFilter, type InvoiceFilter } from "../balance";
import { InvoiceStatusBadge } from "./invoice-status-badge";
import { MarkPaidManuallyDialog } from "./mark-paid-manually-dialog";

const day = (iso: string) =>
  new Date(iso.slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

const filters = [
  ["all", "All"],
  ["late", "Late"],
  ["paid", "Paid"],
  ["draft", "Drafts"],
] as const;

export function InvoicesCards({
  invoices,
  clientName,
  today,
  readOnly,
}: {
  invoices: InvoiceRecord[];
  clientName: (id: string | null) => string;
  today: string;
  readOnly: boolean;
}) {
  const [filter, setFilter] = React.useState<InvoiceFilter>("all");
  const [limit, setLimit] = React.useState(8);
  const [picked, setPicked] = React.useState<string>();
  const shown = invoices.filter((invoice) => matchesFilter(invoice, filter, today));
  const current = shown.find((i) => i.id === picked) ?? shown.find((i) => isLate(i, today)) ?? shown[0];

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-3">
        <FilterPills
          label="Show invoices"
          value={filter}
          options={filters}
          onChange={(next) => {
            setFilter(next);
            setLimit(8);
          }}
        />
        {shown.length === 0 && (
          <p className="rounded-2xl border bg-card p-6 text-muted-foreground">Nothing here.</p>
        )}
        <ul className="space-y-2.5">
          {shown.slice(0, limit).map((invoice) => (
            <li key={invoice.id}>
              <Link
                href={`/dashboard/invoices/${invoice.id}`}
                aria-current={invoice === current ? "true" : undefined}
                onClick={(event) => {
                  // Where the preview sits beside the list, the first click shows it there.
                  if (event.metaKey || event.ctrlKey || invoice === current) return;
                  if (!window.matchMedia("(min-width: 1024px)").matches) return;
                  event.preventDefault();
                  setPicked(invoice.id);
                }}
                className={cn(
                  "flex items-center gap-3 rounded-2xl border bg-card px-4 py-3.5 transition-colors hover:border-crew-collectant-solid/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  invoice === current && "lg:border-crew-collectant-solid lg:bg-crew-collectant-panel",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{clientName(invoice.clientId)}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {invoice.invoiceNumber},{" "}
                    {invoice.status === "draft" ? "not sent" : `due ${day(invoice.dueDate)}`}
                  </span>
                </span>
                <InvoiceStatusBadge status={invoice.status} />
                <span className="figure min-w-20 text-right font-semibold">
                  {formatMoney(invoice.totalAmount, invoice.currency)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {shown.length > limit && (
          <Button variant="outline" onClick={() => setLimit(limit + 20)}>
            Show more
          </Button>
        )}
      </div>
      {current && (
        <Preview
          key={current.id}
          invoice={current}
          name={clientName(current.clientId)}
          today={today}
          readOnly={readOnly}
        />
      )}
    </div>
  );
}

function Preview({
  invoice,
  name,
  today,
  readOnly,
}: {
  invoice: InvoiceRecord;
  name: string;
  today: string;
  readOnly: boolean;
}) {
  const s = invoiceSettlement(invoice);
  const money = (amount: number) => formatMoney(amount, invoice.currency);
  const draft = invoice.status === "draft";
  const cancelled = invoice.status === "cancelled";
  const covered = s.total > 0 ? Math.min(100, ((s.total - s.balance) / s.total) * 100) : 0;
  const steps = [
    invoice.sentAt && `Sent ${day(invoice.sentAt)}`,
    invoice.viewedAt && `Opened ${day(invoice.viewedAt)}`,
    s.cashReceived > 0 && !s.settled && `${money(s.cashReceived)} received`,
    s.tdsRecorded > 0 && !s.settled && `${money(s.tdsRecorded)} tax deducted`,
    s.credited > 0 && `${money(s.credited)} credited`,
    invoice.reminderCount > 0 &&
      `${invoice.reminderCount} reminder${invoice.reminderCount === 1 ? "" : "s"} sent`,
    invoice.paidAt && `Paid ${day(invoice.paidAt)}`,
  ].filter(Boolean) as string[];
  return (
    <aside
      aria-label={`Invoice ${invoice.invoiceNumber}`}
      className="sticky top-4 hidden space-y-4 rounded-2xl border bg-crew-collectant-panel p-5 lg:block"
    >
      <div className="space-y-4 rounded-2xl bg-card p-5 shadow-lg">
        <div className="flex justify-between gap-3">
          <p className="font-semibold">{name}</p>
          <p className="text-sm text-muted-foreground">{invoice.invoiceNumber}</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">
            {draft
              ? "Not sent yet"
              : cancelled
                ? "Cancelled"
                : s.settled
                  ? "Paid in full"
                  : "Still to come"}
          </p>
          <p className="figure text-3xl font-bold">
            {money(draft || cancelled || s.settled ? s.total : s.payableNow)}
          </p>
        </div>
        {!draft && !cancelled && (
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-success" style={{ width: `${covered}%` }} />
          </div>
        )}
        <dl className="divide-y text-sm">
          <div className="flex justify-between py-2.5">
            <dt className="text-muted-foreground">Invoice total</dt>
            <dd className="figure font-semibold">{money(invoice.totalAmount)}</dd>
          </div>
          {s.tdsOutstanding > 0 && (
            <div className="flex justify-between py-2.5">
              <dt className="text-muted-foreground">Tax they may deduct</dt>
              <dd className="figure font-semibold">{money(s.tdsOutstanding)}</dd>
            </div>
          )}
          <div className="flex justify-between py-2.5">
            <dt className="text-muted-foreground">When</dt>
            <dd className={cn("font-semibold", isLate(invoice, today) && "text-destructive-strong")}>
              Due {day(invoice.dueDate)}
            </dd>
          </div>
        </dl>
      </div>
      {steps.length > 0 && (
        <ul className="space-y-2 text-sm">
          {steps.map((step) => (
            <li key={step} className="flex items-center gap-3">
              <span aria-hidden className="h-1.5 w-4 rounded-full bg-crew-collectant-solid" />
              {step}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link href={`/dashboard/invoices/${invoice.id}`}>
            Open invoice <ArrowRight />
          </Link>
        </Button>
        {!readOnly && !draft && !cancelled && !s.settled && (
          <MarkPaidManuallyDialog
            invoiceId={invoice.id}
            invoiceNumber={invoice.invoiceNumber}
            amountLabel={money(s.payableNow)}
            defaultAmount={s.payableNow}
            currency={invoice.currency}
            alreadyPaid={false}
            tdsEnabled={invoice.tdsApplicable || invoice.tdsDeductedAmount > 0}
            defaultTds={s.tdsOutstanding}
          />
        )}
      </div>
    </aside>
  );
}
