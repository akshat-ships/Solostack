"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Initials } from "@/components/shared/initials";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { setInvoiceRemindersPausedAction } from "@/features/invoices/reminders/actions";
import { formatMoney } from "@/lib/format";
import type { OpenInvoice } from "./ageing";
import { lateColumns } from "./late-columns";

const lines = [
  "border-crew-collectant-tint",
  "border-crew-collectant-solid/50",
  "border-crew-collectant-solid",
];

export function LateBoard({
  invoices,
  today,
  readOnly,
}: {
  invoices: OpenInvoice[];
  today: string;
  readOnly: boolean;
}) {
  const [all, setAll] = React.useState(false);
  const columns = lateColumns(invoices, today);
  const more = columns.some((column) => column.items.length > 4);
  return (
    <section aria-label="Late invoices" className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        {columns.map((column, index) => {
          const rupees = column.items.filter((x) => x.invoice.currency === "INR");
          const others = column.items.length - rupees.length;
          return (
            <div key={column.title} className="min-w-0 space-y-3">
              <h2
                className={`flex justify-between gap-3 border-t-2 px-1 pt-3 font-semibold ${lines[index]}`}
              >
                {column.title}
                <span className="figure">
                  {formatMoney(
                    rupees.reduce((sum, x) => sum + x.invoice.outstanding, 0),
                    "INR",
                  )}
                  {others > 0 && ` + ${others} foreign`}
                </span>
              </h2>
              {column.items.length === 0 && <p className="px-1 text-sm text-muted-foreground">None.</p>}
              {column.items.slice(0, all ? undefined : 4).map(({ invoice, days }) => (
                <LateCard key={invoice.id} invoice={invoice} days={days} readOnly={readOnly} />
              ))}
            </div>
          );
        })}
      </div>
      {more && (
        <Button variant="outline" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : "Show all late invoices"}
        </Button>
      )}
    </section>
  );
}

function LateCard({
  invoice,
  days,
  readOnly,
}: {
  invoice: OpenInvoice;
  days: number;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [paused, setPaused] = React.useState(invoice.remindersPaused);
  const [pending, startTransition] = React.useTransition();
  const byClient = invoice.clientRemindersPaused;
  const id = "reminders-" + invoice.id;

  function change(on: boolean) {
    setPaused(!on);
    startTransition(async () => {
      const result = await setInvoiceRemindersPausedAction(invoice.id, !on);
      if (!result.ok) {
        setPaused(on);
        toast.error(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <article className="space-y-3 rounded-2xl border bg-card p-4">
      <div className="flex items-center gap-3">
        <Initials name={invoice.clientName} />
        <div className="min-w-0">
          <Link
            href={`/dashboard/invoices/${invoice.id}`}
            className="block truncate font-semibold hover:underline"
          >
            {invoice.clientName}
          </Link>
          <p className="text-sm text-muted-foreground">{invoice.invoiceNumber}</p>
        </div>
      </div>
      <div>
        <p className="figure text-2xl font-bold">{formatMoney(invoice.outstanding, invoice.currency)}</p>
        <p className="text-sm text-muted-foreground">
          {days} day{days === 1 ? "" : "s"} late
        </p>
      </div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <label htmlFor={id} className="text-sm font-semibold">
            Reminders
          </label>
          <p className="text-sm text-muted-foreground">
            {byClient ? "Paused for this client" : paused ? "Paused for this invoice" : "Not paused"}
          </p>
        </div>
        <Switch
          id={id}
          checked={!paused && !byClient}
          disabled={readOnly || byClient || pending}
          onCheckedChange={change}
        />
      </div>
    </article>
  );
}
