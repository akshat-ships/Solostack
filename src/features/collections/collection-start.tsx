import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { lookup } from "@/features/products/catalog";
import { ProductMark } from "@/features/products/mark";

export function CollectionStart({ readOnly, hasHistory }: { readOnly: boolean; hasHistory: boolean }) {
  const collectant = lookup("collectant")!;
  const invoices = lookup("invoices")!;
  return (
    <section className="overflow-hidden rounded-2xl border bg-card" aria-labelledby="balances-heading">
      <div className="space-y-2 p-5 sm:p-7">
        <h2 id="balances-heading" className="font-display text-xl font-semibold tracking-tight">
          {hasHistory || readOnly ? "No open Stackivo invoices" : "What do you need to do?"}
        </h2>
        <p className="max-w-xl text-sm leading-6 text-muted-foreground">
          {readOnly || hasHistory
            ? "Outstanding balances on invoices sent through this workspace will appear here."
            : "If you agreed on a fee by chat or sent an invoice elsewhere, you can follow up without issuing a second invoice."}
        </p>
      </div>
      {!readOnly && (
        <div className="grid divide-y border-t bg-muted/20 md:grid-cols-2 md:divide-x md:divide-y-0">
          <div className="flex min-w-0 flex-col items-start gap-3 p-5 sm:p-7">
            <ProductMark product={collectant} small />
            <h3 className="font-display text-lg font-semibold">I’m waiting for payment</h3>
            <p className="mb-2 flex-1 text-sm leading-6 text-muted-foreground">
              Add the client and unpaid amount in Collectant. Review a follow-up before you share it.
            </p>
            <Button asChild className="min-h-11">
              <Link href={collectant.href + "#add"}>
                Track a balance <ArrowRight />
              </Link>
            </Button>
          </div>
          <div className="flex min-w-0 flex-col items-start gap-3 p-5 sm:p-7">
            <ProductMark product={invoices} small />
            <h3 className="font-display text-lg font-semibold">I need to bill a client</h3>
            <p className="mb-2 flex-1 text-sm leading-6 text-muted-foreground">
              Prepare an invoice with a due date. Collections tracks the balance once you send it.
            </p>
            <Button asChild variant="outline" className="min-h-11">
              <Link href={invoices.href + "/new"}>
                Create an invoice <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
