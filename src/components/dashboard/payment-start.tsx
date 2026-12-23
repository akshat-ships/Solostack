import Link from "next/link";
import { ArrowRight, ChevronRight, LayoutGrid } from "lucide-react";
import { Button } from "@/components/ui/button";
import { lookup } from "@/features/products/catalog";
import { ProductMark } from "@/features/products/mark";

export function PaymentStart() {
  const collectant = lookup("collectant")!;
  const invoices = lookup("invoices")!;
  return (
    <section
      className="grid divide-y overflow-hidden rounded-lg border bg-card shadow-sm md:grid-cols-2 md:divide-x md:divide-y-0"
      aria-label="Payment options"
    >
      <div className="grid content-start gap-4 p-5 sm:p-7">
        <div className="flex items-center gap-3 font-medium">
          <ProductMark product={collectant} small /> Collectant
        </div>
        <div className="space-y-2">
          <h2 className="font-display text-xl font-semibold tracking-tight">Already owed money?</h2>
          <p className="max-w-md text-muted-foreground">
            Start with a client chat, an agency email or an invoice you made elsewhere. You can add a
            due date later.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="lg">
            <Link href={collectant.href + "#add"}>
              Track a payment <ArrowRight />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="lg">
            <Link href={collectant.href}>View cases</Link>
          </Button>
        </div>
      </div>
      <div className="divide-y px-5 sm:px-7">
        <Link href={invoices.href + "/new"} className="group flex items-center gap-3 py-6">
          <ProductMark product={invoices} small />
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold group-hover:text-primary">Create an invoice</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Bill a client and track the invoice in Collections.
            </p>
          </div>
          <ChevronRight className="size-4" />
        </Link>
        <Link href="/dashboard/products" className="group flex items-center gap-3 py-6">
          <span className="grid size-9 place-items-center rounded-lg bg-muted">
            <LayoutGrid className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold group-hover:text-primary">Choose your products</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Pin the workspaces you use most to your menu.
            </p>
          </div>
          <ChevronRight className="size-4" />
        </Link>
      </div>
    </section>
  );
}
