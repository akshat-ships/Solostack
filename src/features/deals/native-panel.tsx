import { ArrowRight } from "lucide-react";
import { money, payerKey, type Deal } from "./model";
import type { InvoiceIndex } from "./invoice-index";
export type InvoiceList = InvoiceIndex | null;
export function NativePanel({ invoices, records }: { invoices: InvoiceList; records: Deal[] }) {
  const names = new Set(records.filter((d) => d.recovery).map((d) => payerKey(d.name)));
  return (
    <section
      aria-label="Stackivo invoice overview"
      className="rounded-lg border bg-card px-4 py-3 sm:px-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 className="font-semibold">Invoices you sent</h2>
        <a
          className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-info-strong"
          href="/dashboard/collectant/invoices"
        >
          See them all <ArrowRight className="size-4" />
        </a>
      </div>
      <p className="mb-2 text-sm text-muted-foreground">
        {!invoices
          ? "Invoice preview unavailable. Check your invoices before recording an external balance."
          : invoices.preview.length
            ? "Up to five open INR invoices, earliest due first. Excluded from external totals."
            : "No outstanding INR invoices in this preview."}
      </p>
      {invoices?.preview.map((i) => (
        <a
          href={"/dashboard/invoices/" + i.id}
          key={i.id}
          className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-t py-3 text-sm hover:bg-muted"
        >
          <span className="font-medium">
            {i.reference} <span className="text-muted-foreground">{i.due ? " · Due " + i.due : ""}</span>
            {names.has(payerKey(i.reference)) && (
              <span className="block text-warning-strong">
                Same reference in Deals. Check for a duplicate before following up.
              </span>
            )}
          </span>
          <span className="font-semibold tabular-nums">{money(i.minor)}</span>
        </a>
      ))}
    </section>
  );
}
